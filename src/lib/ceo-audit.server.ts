/**
 * Auditoría unificada del Panel CEO.
 *
 * Cada acción sensible (cobros, fundadores, cupones, llave maestra y métricas)
 * deja una entrada con fecha, dispositivo y contexto. Se persiste en la misma
 * KV que la bóveda, con un tope de 200 entradas para no crecer sin control.
 */

const AUDIT_STORAGE_KEY = "imposter:ceo:audit:v1";
const MAX_AUDIT_ENTRIES = 200;
const HYDRATE_THROTTLE_MS = 2000;

export type CeoAuditAction =
  | "payment.approve"
  | "payment.reject"
  | "payments.config"
  | "founder.issue"
  | "founder.activate"
  | "founder.reset"
  | "founder.delete"
  | "coupon.generate"
  | "coupon.reset"
  | "coupon.delete"
  | "key.rotate"
  | "key.reset_factory"
  | "metrics.reset";

export interface CeoAuditEntry {
  id: string;
  at: number;
  action: CeoAuditAction;
  target: string;
  detail?: string;
  device: string;
  meta?: Record<string, string | number | boolean | null>;
}

declare global {
  var __imposterCeoAuditLog: CeoAuditEntry[] | undefined;
  var __imposterCeoAuditHydrated: boolean | undefined;
  var __imposterCeoAuditLastSyncAt: number | undefined;
}

interface AuditKvNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

function getAuditKv(): AuditKvNamespace | null {
  return (
    (globalThis as unknown as { __env__?: { IMPOSTER_KV?: AuditKvNamespace } }).__env__
      ?.IMPOSTER_KV ?? null
  );
}

function getAuditLogStore(): CeoAuditEntry[] {
  if (!globalThis.__imposterCeoAuditLog) {
    globalThis.__imposterCeoAuditLog = [];
  }
  return globalThis.__imposterCeoAuditLog;
}

export async function ensureCeoAuditHydrated(): Promise<void> {
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return;
  const now = Date.now();
  if (
    globalThis.__imposterCeoAuditHydrated &&
    now - (globalThis.__imposterCeoAuditLastSyncAt ?? 0) < HYDRATE_THROTTLE_MS
  ) {
    return;
  }
  globalThis.__imposterCeoAuditHydrated = true;
  globalThis.__imposterCeoAuditLastSyncAt = now;

  try {
    let rawJson: string | null = null;
    const kv = getAuditKv();
    if (kv) {
      rawJson = await kv.get(AUDIT_STORAGE_KEY);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        rawJson = await fs.readFile(".wrangler/imposter-ceo-audit-dev.json", "utf8");
      } catch {
        rawJson = null;
      }
    }
    if (!rawJson) return;
    const parsed = JSON.parse(rawJson) as unknown;
    if (Array.isArray(parsed)) {
      globalThis.__imposterCeoAuditLog = parsed
        .filter((entry): entry is CeoAuditEntry => {
          if (!entry || typeof entry !== "object") return false;
          const candidate = entry as Partial<CeoAuditEntry>;
          return (
            typeof candidate.id === "string" &&
            typeof candidate.at === "number" &&
            typeof candidate.action === "string" &&
            typeof candidate.target === "string"
          );
        })
        .slice(0, MAX_AUDIT_ENTRIES);
    }
  } catch {
    /* si la KV falla, seguimos con el log en memoria */
  }
}

async function persistCeoAudit(): Promise<void> {
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return;
  try {
    const serialized = JSON.stringify(getAuditLogStore().slice(0, MAX_AUDIT_ENTRIES));
    const kv = getAuditKv();
    if (kv) {
      await kv.put(AUDIT_STORAGE_KEY, serialized);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        await fs.mkdir(".wrangler", { recursive: true });
        await fs.writeFile(".wrangler/imposter-ceo-audit-dev.json", serialized, "utf8");
      } catch {
        /* ignore local dev write error */
      }
    }
  } catch {
    /* la auditoría nunca debe romper la acción principal */
  }
}

async function getAuditDevice(): Promise<string> {
  try {
    const srv = await import("@tanstack/react-start/server");
    if (typeof srv.getRequestHeader === "function") {
      const cfIp = srv.getRequestHeader("cf-connecting-ip");
      if (cfIp) return `IP ${cfIp.trim()}`;
      const forwarded = srv.getRequestHeader("x-forwarded-for");
      if (forwarded) return `IP ${forwarded.split(",")[0]!.trim()}`;
    }
  } catch {
    /* sin request disponible */
  }
  return "servidor";
}

function buildAuditId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* fallback */
  }
  return `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function recordCeoAudit(
  entry: Omit<CeoAuditEntry, "id" | "at" | "device"> & { device?: string },
): Promise<void> {
  await ensureCeoAuditHydrated();
  const next: CeoAuditEntry = {
    id: buildAuditId(),
    at: Date.now(),
    device: entry.device ?? (await getAuditDevice()),
    action: entry.action,
    target: entry.target,
    ...(entry.detail ? { detail: entry.detail } : {}),
    ...(entry.meta ? { meta: entry.meta } : {}),
  };
  globalThis.__imposterCeoAuditLog = [next, ...getAuditLogStore()].slice(0, MAX_AUDIT_ENTRIES);
  await persistCeoAudit();
}

/** Devuelve una copia ordenada (más reciente primero), sin exponer el array interno. */
export function getCeoAuditLog(limit = 50): CeoAuditEntry[] {
  return getAuditLogStore()
    .slice(0, Math.min(Math.max(limit, 1), MAX_AUDIT_ENTRIES))
    .map((entry) => ({ ...entry }));
}
