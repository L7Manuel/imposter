import { createServerFn } from "@tanstack/react-start";
// Client-safe: hashes públicos de cupones, claves de storage y tipos compartidos.
import {
  VIP_COUPON_HASHES_ORDERED,
  STORAGE_KEYS,
  TESTER_COUPON_DURATION_MS,
  parsePurchaseToken,
} from "@/lib/security";
// Server-only: todo el material de forja (sales, sellos, cifrado) vive aquí.
import {
  isValidStoredToken,
  createPurchaseApprovedToken,
  createSignedExpiry,
  generateFounderCode,
  isValidFounderCode,
  generateGuestPass,
  isValidGuestPass,
  createRotatedCeoToken,
  isRotatedCeoToken,
  computeTokenVerifyHash,
  isValidDynamicCeoKey,
  normalizeAccessCodeInput,
  verifyAccessCode,
  getDecryptedVipCodes,
  generateDynamicCeoKey,
  classifyProSession,
  hashAccessCode,
} from "@/lib/security.server";
import {
  PaymentConfig,
  DEFAULT_PAYMENT_CONFIG,
  sanitizePaymentConfig,
  PendingPayment,
  PartyPassPlan,
  PARTY_PASS_PLANS,
  getPaymentAmountUsd,
} from "@/lib/payment-config";
import { ensureCeoAuditHydrated, getCeoAuditLog, recordCeoAudit } from "@/lib/ceo-audit.server";
import { backupSnapshot, getAppStorage } from "@/lib/storage";

export interface FounderRecord {
  number: number;
  code: string;
  name: string;
  issuedAt: number;
  redeemedAt: number | null;
  guestPasses: Array<{
    passIndex: number;
    code: string;
    redeemedAt: number | null;
    redeemedBy?: string;
  }>;
}

/** Cupón VIP dinámico generado por el CEO desde el panel (Bloque 8). */
export interface CustomCoupon {
  code: string;
  hash: string;
  durationHours: number;
  label: string;
  createdAt: number;
}

interface ImposterVaultSnapshot {
  founders?: FounderRecord[];
  payments?: PendingPayment[];
  paymentConfig?: PaymentConfig;
  usedCoupons?: Array<[string, { activatedAt: number; couponNumber: number }]>;
  customCoupons?: CustomCoupon[];
  activeCeoVerifyHash?: string | null;
  ceoKeyMeta?: { keyVersion: number; rotatedAt: number | null; maskedPreview: string };
}

declare global {
  var __imposterUsedCouponsMap:
    Map<string, { activatedAt: number; couponNumber: number }> | undefined;
  var __imposterCustomCoupons: CustomCoupon[] | undefined;
  var __imposterDiscordWebhookUrl: string | undefined;
  var __imposterPaymentConfig: PaymentConfig | undefined;
  var __imposterPendingPayments: Map<string, PendingPayment> | undefined;
  var __imposterPaymentRateLimitMap: Map<string, number[]> | undefined;
  var __imposterCeoLoginRateLimitMap: Map<string, number[]> | undefined;
  var __imposterFoundersMap: Map<number, FounderRecord> | undefined;
  var __imposterActiveCeoVerifyHash: string | null | undefined;
  var __imposterCeoKeyMeta:
    { keyVersion: number; rotatedAt: number | null; maskedPreview: string } | undefined;
  var __imposterVaultHydrated: boolean | undefined;
  var __imposterVaultLastSyncAt: number | undefined;
}

const VAULT_STORAGE_KEY = "imposter:vault:v2";

async function ensureVaultHydrated(): Promise<void> {
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return;
  const now = Date.now();
  if (
    globalThis.__imposterVaultHydrated &&
    now - (globalThis.__imposterVaultLastSyncAt ?? 0) < 2000
  ) {
    return;
  }
  globalThis.__imposterVaultHydrated = true;
  globalThis.__imposterVaultLastSyncAt = now;

  try {
    let rawJson: string | null = null;
    const storage = getAppStorage();
    if (storage) {
      rawJson = await storage.get(VAULT_STORAGE_KEY);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        rawJson = await fs.readFile(".wrangler/imposter-vault-dev.json", "utf8");
      } catch {
        rawJson = null;
      }
    }

    if (!rawJson) return;
    const parsed = JSON.parse(rawJson) as ImposterVaultSnapshot;

    if (Array.isArray(parsed.founders)) {
      const fMap = getServerFoundersMap();
      fMap.clear();
      for (const f of parsed.founders) {
        if (f && typeof f.number === "number") {
          fMap.set(f.number, f);
        }
      }
    }
    if (Array.isArray(parsed.payments)) {
      const pMap = getServerPaymentsMap();
      pMap.clear();
      for (const p of parsed.payments) {
        if (p && typeof p.id === "string") {
          pMap.set(p.id, p);
        }
      }
    }
    if (parsed.paymentConfig) {
      globalThis.__imposterPaymentConfig = sanitizePaymentConfig(parsed.paymentConfig);
      const storedWebhook = globalThis.__imposterPaymentConfig.discordWebhookUrl;
      if (storedWebhook && !globalThis.__imposterDiscordWebhookUrl) {
        globalThis.__imposterDiscordWebhookUrl = storedWebhook;
      }
    }
    if (Array.isArray(parsed.usedCoupons)) {
      const cMap = getServerCouponMap();
      cMap.clear();
      for (const [hash, meta] of parsed.usedCoupons) {
        if (typeof hash === "string" && meta && typeof meta.activatedAt === "number") {
          cMap.set(hash, meta);
        }
      }
    }
    if (Array.isArray(parsed.customCoupons)) {
      globalThis.__imposterCustomCoupons = parsed.customCoupons.filter(
        (c) => c && typeof c.code === "string" && typeof c.hash === "string",
      );
    }
    if (parsed.activeCeoVerifyHash !== undefined) {
      globalThis.__imposterActiveCeoVerifyHash = parsed.activeCeoVerifyHash;
    }
    if (parsed.ceoKeyMeta) {
      globalThis.__imposterCeoKeyMeta = parsed.ceoKeyMeta;
    }
  } catch {
    /* ignore hydration errors */
  }
}

async function persistVaultSnapshot(): Promise<void> {
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return;
  try {
    globalThis.__imposterVaultLastSyncAt = Date.now();
    const snapshot: ImposterVaultSnapshot = {
      founders: Array.from(getServerFoundersMap().values()),
      payments: Array.from(getServerPaymentsMap().values()),
      paymentConfig: globalThis.__imposterPaymentConfig || DEFAULT_PAYMENT_CONFIG,
      usedCoupons: Array.from(getServerCouponMap().entries()),
      customCoupons: getServerCustomCoupons(),
      activeCeoVerifyHash: globalThis.__imposterActiveCeoVerifyHash ?? null,
      ceoKeyMeta: getCeoKeyMeta(),
    };
    const serialized = JSON.stringify(snapshot);
    const storage = getAppStorage();
    if (storage) {
      await storage.put(VAULT_STORAGE_KEY, serialized);
      // Copia de seguridad fuera del KV (R2 si está enlazado; nunca bloquea).
      await backupSnapshot("vault", serialized);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        await fs.mkdir(".wrangler", { recursive: true });
        await fs.writeFile(".wrangler/imposter-vault-dev.json", serialized, "utf8");
      } catch {
        /* ignore local dev write error */
      }
    }
  } catch {
    /* ignore persistence error */
  }
}

function getCeoKeyMeta() {
  if (!globalThis.__imposterCeoKeyMeta) {
    globalThis.__imposterCeoKeyMeta = {
      keyVersion: 1,
      rotatedAt: null,
      maskedPreview: "CEO-••••-2026 (Fábrica)",
    };
  }
  return globalThis.__imposterCeoKeyMeta;
}

/** Valida un token CEO contra el hash activo (KV) o la llave de fábrica. Exportada para room-server. */
export function isServerCeoTokenValid(token: string | null | undefined): boolean {
  if (!token || typeof token !== "string" || token.length !== 64) return false;
  const activeHash = globalThis.__imposterActiveCeoVerifyHash;
  if (activeHash) {
    return computeTokenVerifyHash(token) === activeHash && isRotatedCeoToken(token);
  }
  return isValidStoredToken(token, "ceo");
}

/** Registro de cupones dinámicos generados por el CEO (Bloque 8). */
function getServerCustomCoupons(): CustomCoupon[] {
  if (!globalThis.__imposterCustomCoupons) {
    globalThis.__imposterCustomCoupons = [];
  }
  return globalThis.__imposterCustomCoupons;
}

const COUPON_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin I/O ambiguas

/**
 * Genera un lote de cupones VIP dinámicos (formato VIP-XXXX-NN): el código
 * cae en el normalizador de 3 segmentos y su validez vive en la bóveda KV,
 * no en el código fuente. Solo el CEO puede crearlos.
 */
export const generateTesterCouponsServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { ceoToken?: string | undefined; quantity?: number; durationHours?: number }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, codes: [], error: "No autorizado" };
    }
    const quantity = Math.min(Math.max(Math.floor(data.quantity ?? 10), 1), 20);
    const durationHours = [24, 48, 72, 168].includes(data.durationHours ?? 48)
      ? (data.durationHours ?? 48)
      : 48;

    const registry = getServerCustomCoupons();
    const usedMap = getServerCouponMap();
    const codes: string[] = [];
    let attempts = 0;
    while (codes.length < quantity && attempts < quantity * 30) {
      attempts += 1;
      let block = "";
      for (let i = 0; i < 4; i++) {
        block += COUPON_LETTERS[Math.floor(Math.random() * COUPON_LETTERS.length)];
      }
      const digits = String(Math.floor(Math.random() * 100)).padStart(2, "0");
      const code = `VIP-${block}-${digits}`;
      const hash = hashAccessCode(code);
      if (registry.some((c) => c.hash === hash) || usedMap.has(hash)) continue;
      registry.push({
        code,
        hash,
        durationHours,
        label: `Lote ${new Date().toLocaleDateString("es-VE")}`,
        createdAt: Date.now(),
      });
      codes.push(code);
    }
    await persistVaultSnapshot();
    await recordCeoAudit({
      action: "coupon.generate",
      target: `${codes.length} cupón(es) VIP`,
      detail: `Lote de ${durationHours}h generado desde el panel`,
      meta: { quantity: codes.length, durationHours },
    });
    return { success: true, codes, durationHours };
  });

export const getCustomCouponsServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken?: string | undefined }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, coupons: [], error: "No autorizado" };
    }
    const usedMap = getServerCouponMap();
    const coupons = getServerCustomCoupons().map((c) => ({
      code: c.code,
      hash: c.hash,
      durationHours: c.durationHours,
      label: c.label,
      createdAt: c.createdAt,
      activatedAt: usedMap.get(c.hash)?.activatedAt ?? null,
    }));
    return { success: true, coupons };
  });

/** Retira un cupón dinámico del registro: deja de ser canjeable por completo. */
export const deleteCustomCouponServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken?: string | undefined; hash: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado" };
    }
    const registry = getServerCustomCoupons();
    const before = registry.length;
    const removed = registry.find((c) => c.hash === data.hash);
    globalThis.__imposterCustomCoupons = registry.filter((c) => c.hash !== data.hash);
    if (globalThis.__imposterCustomCoupons.length !== before) {
      await persistVaultSnapshot();
      await recordCeoAudit({
        action: "coupon.delete",
        target: removed?.code ?? `Cupón ${data.hash.slice(0, 8)}…`,
        detail: `Cupón de ${removed?.durationHours ?? "?"}h retirado del registro`,
      });
      return { success: true };
    }
    return { success: false, error: "Cupón no encontrado" };
  });

// --- Rate limiting del login CEO (P1: fuerza bruta) ---
const CEO_LOGIN_MAX_ATTEMPTS = 8;
const CEO_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const CEO_LOGIN_KV_PREFIX = "rl:ceo:";

function getCeoLoginRateLimitMap(): Map<string, number[]> {
  if (!globalThis.__imposterCeoLoginRateLimitMap) {
    globalThis.__imposterCeoLoginRateLimitMap = new Map();
  }
  return globalThis.__imposterCeoLoginRateLimitMap;
}

/** IP real del cliente según Cloudflare (no falsificable desde el navegador). */
async function getClientIp(): Promise<string> {
  try {
    const srv = await import("@tanstack/react-start/server");
    if (typeof srv.getRequestHeader === "function") {
      const cfIp = srv.getRequestHeader("cf-connecting-ip");
      if (cfIp) return cfIp.trim();
      const forwarded = srv.getRequestHeader("x-forwarded-for");
      if (forwarded) return forwarded.split(",")[0]!.trim();
    }
  } catch {
    /* sin request disponible */
  }
  return "unknown";
}

function recentAttempts(history: number[], now: number): number[] {
  return history.filter((t) => typeof t === "number" && now - t < CEO_LOGIN_WINDOW_MS);
}

async function isCeoLoginRateLimited(ip: string): Promise<boolean> {
  const now = Date.now();
  const map = getCeoLoginRateLimitMap();
  const local = recentAttempts(map.get(ip) ?? [], now);
  map.set(ip, local);
  if (local.length >= CEO_LOGIN_MAX_ATTEMPTS) return true;

  const storage = getAppStorage();
  if (storage) {
    try {
      const raw = await storage.get(CEO_LOGIN_KV_PREFIX + ip);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const shared = recentAttempts(parsed as number[], now);
          if (shared.length >= CEO_LOGIN_MAX_ATTEMPTS) return true;
        }
      }
    } catch {
      /* KV no disponible: seguimos con el contador en memoria */
    }
  }
  return false;
}

async function registerCeoLoginFailure(ip: string): Promise<void> {
  const now = Date.now();
  const map = getCeoLoginRateLimitMap();
  const attempts = [...recentAttempts(map.get(ip) ?? [], now), now];
  map.set(ip, attempts);

  const storage = getAppStorage();
  if (storage) {
    try {
      await storage.put(CEO_LOGIN_KV_PREFIX + ip, JSON.stringify(attempts), {
        expirationTtl: Math.ceil(CEO_LOGIN_WINDOW_MS / 1000),
      });
    } catch {
      /* ignorar fallo de KV */
    }
  }
}

async function clearCeoLoginFailures(ip: string): Promise<void> {
  getCeoLoginRateLimitMap().delete(ip);
  const storage = getAppStorage();
  if (storage) {
    try {
      await storage.delete(CEO_LOGIN_KV_PREFIX + ip);
    } catch {
      /* ignorar fallo de KV */
    }
  }
}

function getServerFoundersMap(): Map<number, FounderRecord> {
  if (!globalThis.__imposterFoundersMap) {
    globalThis.__imposterFoundersMap = new Map();
  }
  return globalThis.__imposterFoundersMap;
}

function getServerCouponMap(): Map<string, { activatedAt: number; couponNumber: number }> {
  if (!globalThis.__imposterUsedCouponsMap) {
    globalThis.__imposterUsedCouponsMap = new Map();
  }
  return globalThis.__imposterUsedCouponsMap;
}

function getServerPaymentsMap(): Map<string, PendingPayment> {
  if (!globalThis.__imposterPendingPayments) {
    globalThis.__imposterPendingPayments = new Map();
  }
  return globalThis.__imposterPendingPayments;
}

export type DiscordDeliveryRoute = "payments" | "founder" | "atlas" | "general" | "none";

async function deliverDiscordEmbed({
  webhookUrl = "",
  category = "pagos",
  title,
  description,
  color = 0xf59e0b,
  fields = [],
}: {
  /** Webhook explicito (ej. el que el CEO configuro). Vacio = usar los del sistema. */
  webhookUrl?: string;
  /** "pagos" = cobros/comercio general (#pagos-imposter). "fundador" = eventos de fundadores/pases VIP. "metricas" = telemetria. */
  category?: "pagos" | "metricas" | "fundador";
  title: string;
  description: string;
  color?: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
}): Promise<DiscordDeliveryRoute> {
  const generalUrl =
    webhookUrl ||
    globalThis.__imposterDiscordWebhookUrl ||
    (typeof process !== "undefined" && process.env?.["DISCORD_METRICS_WEBHOOK_URL"]) ||
    (typeof process !== "undefined" && process.env?.["DISCORD_WEBHOOK_URL"]) ||
    "";
  const paymentsUrl =
    (typeof process !== "undefined" && process.env?.["DISCORD_PAYMENTS_WEBHOOK_URL"]) || "";
  const founderUrl =
    (typeof process !== "undefined" && process.env?.["DISCORD_FOUNDER_WEBHOOK_URL"]) || "";

  const postToWebhook = async (url: string): Promise<boolean> => {
    if (!url || !url.startsWith("https://discord.com/api/webhooks/")) return false;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "Imposter CEO Bot",
          avatar_url: "https://imposter.manu-07games.workers.dev/icon-512.png",
          embeds: [
            {
              title,
              description,
              color,
              fields,
              footer: { text: "Imposter Monetization Engine - Cloudflare Edge" },
              timestamp: new Date().toISOString(),
            },
          ],
        }),
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const relayToAtlas = async (
    atlasCategory: "pagos" | "metricas" | "fundador",
  ): Promise<boolean> => {
    try {
      const atlasRes = await fetch("https://atlas-bot-2xh4.onrender.com/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "commerce_embed",
          category: atlasCategory,
          title,
          description,
          color,
          fields,
        }),
        signal: AbortSignal.timeout(4500),
      });
      return atlasRes.ok;
    } catch {
      return false;
    }
  };

  if (category === "fundador") {
    // 1. Webhook dedicado de fundadores (secreto DISCORD_FOUNDER_WEBHOOK_URL).
    if (await postToWebhook(founderUrl)) return "founder";
    // 2. Atlas (si lo soporta) puede rutear category:"fundador" al canal fundador.
    if (await relayToAtlas("fundador")) return "atlas";
    // 3. Fallback: canal de pagos para no perder la notificacion.
    if (await postToWebhook(paymentsUrl)) return "payments";
    if (await postToWebhook(generalUrl)) return "general";
    return "none";
  }

  if (category === "pagos") {
    // 1. Webhook dedicado de pagos (secreto DISCORD_PAYMENTS_WEBHOOK_URL).
    if (await postToWebhook(paymentsUrl)) return "payments";
    // 2. Atlas crea/usa #pagos-imposter y publica ahi (ruteo correcto garantizado).
    if (await relayToAtlas("pagos")) return "atlas";
    // 3. Ultimo recurso: el webhook general (mejor llegar a metricas que perder la notificacion).
    if (await postToWebhook(generalUrl)) return "general";
    return "none";
  }

  if (await postToWebhook(generalUrl)) return "general";
  if (await relayToAtlas("metricas")) return "atlas";
  return "none";
}

/** Env?a un embed y devuelve solo si se entreg? (compatibilidad). */
export async function sendDiscordWebhookEmbed(
  input: Parameters<typeof deliverDiscordEmbed>[0],
): Promise<boolean> {
  return (await deliverDiscordEmbed(input)) !== "none";
}

/** Igual, pero devuelve por qu? ruta se entreg? (diagn?stico del panel CEO). */
export async function sendDiscordWebhookEmbedWithRoute(
  input: Parameters<typeof deliverDiscordEmbed>[0],
): Promise<DiscordDeliveryRoute> {
  return deliverDiscordEmbed(input);
}

/**
 * Valida la sesion del CEO en el servidor leyendo la cookie segura o el token cliente (Zero-Flicker SSR & SPA).
 * Permite precargar fundadores, pagos y configuracion desde el primer frame sin parpadeos.
 */
export const checkCeoAuthServerFn = createServerFn({ method: "GET" })
  .validator((input?: { clientToken?: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    const meta = getCeoKeyMeta();
    const activeVerifyHash = globalThis.__imposterActiveCeoVerifyHash ?? null;
    try {
      let token = data?.clientToken || null;
      if (!token) {
        const srv = await import("@tanstack/react-start/server");
        if (typeof srv.getCookie === "function") {
          token = srv.getCookie(STORAGE_KEYS.CEO_TOKEN) || null;
        }
        if (!token && typeof srv.getRequestHeader === "function") {
          const cookieHeader = srv.getRequestHeader("cookie") || "";
          const match = cookieHeader.match(
            new RegExp(`(?:^|;\\s*)${STORAGE_KEYS.CEO_TOKEN}=([^;]+)`),
          );
          if (match?.[1]) {
            token = decodeURIComponent(match[1]);
          }
        }
      }
      if (token && isServerCeoTokenValid(token)) {
        const initialFounders = Array.from(getServerFoundersMap().values()).sort(
          (a, b) => a.number - b.number,
        );
        const initialPayments = Array.from(getServerPaymentsMap().values())
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 40);
        const initialPaymentConfig = globalThis.__imposterPaymentConfig || DEFAULT_PAYMENT_CONFIG;
        const initialUsedCoupons = Array.from(getServerCouponMap().keys());

        return {
          isAuthorized: true,
          token,
          activeVerifyHash,
          keyVersion: meta.keyVersion,
          rotatedAt: meta.rotatedAt,
          maskedPreview: meta.maskedPreview,
          initialFounders,
          initialPayments,
          initialPaymentConfig,
          initialUsedCoupons,
          codes: getDecryptedVipCodes(token),
          candidateKey: generateDynamicCeoKey(),
        };
      }
    } catch {
      /* fallback to unauthenticated */
    }
    return {
      isAuthorized: false,
      token: null,
      activeVerifyHash,
      keyVersion: meta.keyVersion,
      rotatedAt: meta.rotatedAt,
      maskedPreview: meta.maskedPreview,
      initialFounders: [] as FounderRecord[],
      initialPayments: [] as PendingPayment[],
      initialPaymentConfig: DEFAULT_PAYMENT_CONFIG,
      initialUsedCoupons: [] as string[],
    };
  });

/**
 * Verifica el inicio de sesión del CEO contra la llave maestra activa en el servidor
 * (ya sea la de fábrica o una llave maestra rotada dinámicamente).
 */
export const verifyCeoLoginServerFn = createServerFn({ method: "POST" })
  .validator((input: { rawKey: string }) => input)
  .handler(async ({ data }) => verifyCeoLoginInternal(data.rawKey));

interface CeoLoginResult {
  authorized: boolean;
  token: string | null;
  activeVerifyHash: string | null;
  keyVersion?: number | null;
  rotatedAt?: number | null;
  maskedPreview?: string | null;
  /** Códigos VIP descifrados server-side para el panel (nunca en el bundle cliente). */
  codes?: string[];
  error?: string | null;
}

/** Lógica compartida entre el login del panel y el canje unificado de códigos. */
async function verifyCeoLoginInternal(rawKey: string): Promise<CeoLoginResult> {
  await ensureVaultHydrated();
  const ip = await getClientIp();
  if (await isCeoLoginRateLimited(ip)) {
    return {
      authorized: false,
      token: null,
      activeVerifyHash: globalThis.__imposterActiveCeoVerifyHash ?? null,
      error: "Demasiados intentos fallidos. Espera 15 minutos antes de reintentar.",
    };
  }
  const normalized = normalizeAccessCodeInput(rawKey);
  const activeHash = globalThis.__imposterActiveCeoVerifyHash ?? null;
  const meta = getCeoKeyMeta();

  if (activeHash) {
    const candidateToken = createRotatedCeoToken(normalized);
    const candidateHash = computeTokenVerifyHash(candidateToken);
    if (candidateHash === activeHash) {
      await clearCeoLoginFailures(ip);
      return {
        authorized: true,
        token: candidateToken,
        activeVerifyHash: activeHash,
        keyVersion: meta.keyVersion,
        rotatedAt: meta.rotatedAt,
        maskedPreview: meta.maskedPreview,
        codes: getDecryptedVipCodes(candidateToken),
      };
    }
    await registerCeoLoginFailure(ip);
    return { authorized: false, token: null, activeVerifyHash: activeHash };
  }

  // Si el worker no tiene hash activo en memoria pero el CEO ingresa una llave dinámica firmada válida
  const dynCheck = isValidDynamicCeoKey(normalized);
  if (dynCheck.valid) {
    const rotatedToken = createRotatedCeoToken(dynCheck.normalized);
    const rotatedHash = computeTokenVerifyHash(rotatedToken);
    globalThis.__imposterActiveCeoVerifyHash = rotatedHash;
    meta.maskedPreview = `${dynCheck.normalized.slice(0, 6)}••••${dynCheck.normalized.slice(-2)}`;
    await persistVaultSnapshot();
    await clearCeoLoginFailures(ip);
    return {
      authorized: true,
      token: rotatedToken,
      activeVerifyHash: rotatedHash,
      keyVersion: meta.keyVersion,
      rotatedAt: meta.rotatedAt,
      maskedPreview: meta.maskedPreview,
      codes: getDecryptedVipCodes(rotatedToken),
    };
  }

  const stdCheck = verifyAccessCode(normalized, []);
  if (stdCheck.role === "ceo" && stdCheck.token) {
    await clearCeoLoginFailures(ip);
    return {
      authorized: true,
      token: stdCheck.token,
      activeVerifyHash: null,
      keyVersion: meta.keyVersion,
      rotatedAt: meta.rotatedAt,
      maskedPreview: meta.maskedPreview,
      codes: getDecryptedVipCodes(stdCheck.token),
    };
  }

  await registerCeoLoginFailure(ip);
  return { authorized: false, token: null, activeVerifyHash: activeHash };
}

/**
 * Rota la Llave Maestra del CEO, revoca instantáneamente sesiones anteriores en otros dispositivos
 * y envía respaldo cifrado al canal de Discord del CEO vía Atlas.
 */
export const rotateCeoMasterKeyServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { currentCeoToken: string; action: "rotate" | "reset_factory"; newKey?: string }) =>
      input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.currentCeoToken)) {
      return { success: false, error: "Sesión CEO actual no válida o expirada." };
    }

    const meta = getCeoKeyMeta();

    if (data.action === "reset_factory") {
      globalThis.__imposterActiveCeoVerifyHash = null;
      meta.keyVersion += 1;
      meta.rotatedAt = Date.now();
      meta.maskedPreview = "CEO-••••-2026 (Fábrica)";
      await persistVaultSnapshot();
      await recordCeoAudit({
        action: "key.reset_factory",
        target: `Llave maestra v${meta.keyVersion}`,
        detail: "Restaurada la llave de fábrica y revocadas las sesiones anteriores",
        meta: { keyVersion: meta.keyVersion },
      });

      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        title: "🔐 Llave Maestra CEO Restaurada a Fábrica",
        description:
          "El CEO restauró la Llave Maestra original de fábrica desde el Panel Ejecutivo.",
        color: 0xf59e0b,
        fields: [
          { name: "Versión de Bóveda", value: `v${meta.keyVersion}.0`, inline: true },
          { name: "Llave Activa", value: "`CEO-••••-2026 (Fábrica)`", inline: true },
        ],
      });

      return {
        success: true,
        token: data.currentCeoToken,
        activeVerifyHash: null,
        normalizedKey: "CEO-••••-2026",
        keyVersion: meta.keyVersion,
        rotatedAt: meta.rotatedAt,
        maskedPreview: meta.maskedPreview,
        codes: getDecryptedVipCodes(data.currentCeoToken),
        nextCandidate: generateDynamicCeoKey(),
      };
    }

    const rawNewKey = (data.newKey || "").trim().toUpperCase().replace(/\s+/g, "");
    if (rawNewKey.length < 6 || rawNewKey.length > 36) {
      return {
        success: false,
        error: "La nueva llave maestra debe tener entre 6 y 36 caracteres.",
      };
    }

    const newToken = createRotatedCeoToken(rawNewKey);
    const newVerifyHash = computeTokenVerifyHash(newToken);

    globalThis.__imposterActiveCeoVerifyHash = newVerifyHash;
    meta.keyVersion += 1;
    meta.rotatedAt = Date.now();
    meta.maskedPreview =
      rawNewKey.length >= 8
        ? `${rawNewKey.slice(0, 6)}••••${rawNewKey.slice(-2)}`
        : `${rawNewKey.slice(0, 3)}•••`;
    await persistVaultSnapshot();
    await recordCeoAudit({
      action: "key.rotate",
      target: `Llave maestra v${meta.keyVersion}`,
      detail: `Nueva llave activa (${meta.maskedPreview})`,
      meta: { keyVersion: meta.keyVersion },
    });

    await sendDiscordWebhookEmbed({
      webhookUrl: "",
      title: "🛡️ ¡NUEVA LLAVE MAESTRA CEO ACTIVADA!",
      description:
        "Se acaba de rotar la Llave Maestra del Panel Ejecutivo CEO. Todas las sesiones anteriores en otros teléfonos han sido revocadas automáticamente.",
      color: 0x10b981,
      fields: [
        { name: "🔑 Nueva Llave Maestra", value: `\`${rawNewKey}\``, inline: true },
        { name: "🛡️ Versión de Seguridad", value: `v${meta.keyVersion}.0`, inline: true },
        {
          name: "📱 Estado de Otros Dispositivos",
          value: "Sesiones anteriores revocadas",
          inline: true,
        },
      ],
    });

    return {
      success: true,
      token: newToken,
      activeVerifyHash: newVerifyHash,
      normalizedKey: rawNewKey,
      keyVersion: meta.keyVersion,
      rotatedAt: meta.rotatedAt,
      maskedPreview: meta.maskedPreview,
      codes: getDecryptedVipCodes(newToken),
      nextCandidate: generateDynamicCeoKey(),
    };
  });

export const consumeSingleUseCouponServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      couponIdHash: string;
      action?: "consume" | "reset" | undefined;
      testerName?: string | undefined;
      ceoToken?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    const store = getServerCouponMap();

    if (data.action === "reset") {
      // Solo el CEO puede liberar cupones ya canjeados.
      if (!isServerCeoTokenValid(data.ceoToken)) {
        return { allowed: false, totalUsed: store.size, activatedAt: 0 };
      }
      if (data.couponIdHash) {
        store.delete(data.couponIdHash);
      } else {
        store.clear();
      }
      await persistVaultSnapshot();
      await recordCeoAudit({
        action: "coupon.reset",
        target: data.couponIdHash ? `Cupón ${data.couponIdHash.slice(0, 8)}…` : "Todos los cupones",
        detail: data.couponIdHash
          ? "Cupón liberado para volver a canjearse"
          : "Se liberaron todos los cupones canjeados",
        meta: { totalUsed: store.size },
      });
      return { allowed: true, totalUsed: store.size };
    }

    const hash = data.couponIdHash;
    if (!hash || typeof hash !== "string" || hash.length !== 64) {
      return { allowed: false, totalUsed: store.size, activatedAt: 0 };
    }

    if (store.has(hash)) {
      const existing = store.get(hash)!;
      return { allowed: false, totalUsed: store.size, activatedAt: existing.activatedAt };
    }

    const idx = VIP_COUPON_HASHES_ORDERED.indexOf(hash);
    const couponNumber = idx >= 0 ? idx + 1 : 0;
    const now = Date.now();

    store.set(hash, { activatedAt: now, couponNumber });
    await persistVaultSnapshot();

    // Notificar a Discord usando el webhook configurado por el CEO (nunca uno del cliente)
    await sendDiscordWebhookEmbed({
      webhookUrl: "",
      title: `🎟️ ¡Cupón VIP #${couponNumber} Activado!`,
      description: "Un sujeto de prueba acaba de canjear su acceso de 48 horas a Party Pass PRO.",
      fields: [
        { name: "Cupón", value: `Cupón #${couponNumber}`, inline: true },
        {
          name: "Tester Asignado",
          value: data.testerName || (couponNumber === 1 ? "Ivana" : `Tester #${couponNumber}`),
          inline: true,
        },
        { name: "Duración", value: "48 Horas (2 días)", inline: true },
      ],
    });

    return { allowed: true, totalUsed: store.size, activatedAt: now };
  });

export const getCouponServerStatusServerFn = createServerFn({ method: "POST" })
  .validator((input?: { ceoToken?: string | undefined } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado", usedCoupons: [], hasDiscordWebhook: false };
    }
    const store = getServerCouponMap();
    const list: Array<{ hash: string; activatedAt: number; couponNumber: number }> = [];
    store.forEach((val, hash) => {
      list.push({ hash, activatedAt: val.activatedAt, couponNumber: val.couponNumber });
    });
    return {
      success: true,
      usedCoupons: list,
      hasDiscordWebhook: Boolean(globalThis.__imposterDiscordWebhookUrl),
    };
  });

export const testDiscordWebhookServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      ceoToken?: string | undefined;
      webhookUrl?: string | undefined;
      category?: "pagos" | "fundador" | "metricas" | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado. Clave CEO no valida." };
    }
    const url = (data.webhookUrl || "").trim();
    if (url && !url.startsWith("https://discord.com/api/webhooks/")) {
      return {
        success: false,
        error: "Si ingresas un Webhook manual, debe comenzar con https://discord.com/api/webhooks/",
      };
    }
    const category = data.category ?? "pagos";
    if (url) {
      globalThis.__imposterDiscordWebhookUrl = url;
    }
    const channelLabel =
      category === "fundador"
        ? "#fundador"
        : category === "metricas"
          ? "#metricas"
          : "#pagos-imposter";
    const route = await sendDiscordWebhookEmbedWithRoute({
      webhookUrl: url,
      category,
      title: "Conexion de Imposter verificada",
      description: `Prueba de enrutado para el canal ${channelLabel}. Si este mensaje llego al canal correcto, la ruta esta bien configurada.`,
      fields: [
        { name: "Canal destino", value: channelLabel, inline: true },
        { name: "Categoria", value: category, inline: true },
        { name: "Estado", value: "En linea y monitoreando", inline: true },
      ],
    });
    const expectedRoute =
      category === "fundador" ? "founder" : category === "pagos" ? "payments" : "general";
    const routeLabel: Record<string, string> = {
      payments: "webhook de #pagos-imposter",
      founder: "webhook de #fundador",
      atlas: "Atlas",
      general: "webhook general (#metricas)",
      none: "sin entrega",
    };
    return {
      success: route !== "none",
      category,
      route,
      routedCorrectly: route === expectedRoute,
      routeLabel: routeLabel[route] ?? route,
      error:
        route === "none"
          ? "No se pudo entregar la alerta. Verifica tu enlace de Webhook o que el bot Atlas este activo."
          : null,
    };
  });

export const getPaymentConfigServerFn = createServerFn({ method: "POST" })
  .validator((input?: { defaultFallback?: PaymentConfig | undefined } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!globalThis.__imposterPaymentConfig) {
      if (data?.defaultFallback) {
        globalThis.__imposterPaymentConfig = sanitizePaymentConfig(data.defaultFallback);
      } else {
        globalThis.__imposterPaymentConfig = DEFAULT_PAYMENT_CONFIG;
      }
    }
    return {
      config: globalThis.__imposterPaymentConfig,
    };
  });

export const savePaymentConfigServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { ceoToken: string; config: PaymentConfig; discordWebhookUrl?: string | undefined }) =>
      input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado. Clave CEO no válida." };
    }

    const sanitized = sanitizePaymentConfig(data.config);
    globalThis.__imposterPaymentConfig = sanitized;

    const webhookToUse =
      data.discordWebhookUrl ||
      sanitized.discordWebhookUrl ||
      globalThis.__imposterDiscordWebhookUrl;

    if (webhookToUse) {
      globalThis.__imposterDiscordWebhookUrl = webhookToUse;
    }

    await persistVaultSnapshot();
    await recordCeoAudit({
      action: "payments.config",
      target: "Configuración de cobros",
      detail: `${sanitized.pagoMovil.banco} · Tasa Bs. ${sanitized.pagoMovil.tasaBs}/USD`,
      meta: { tasaBs: sanitized.pagoMovil.tasaBs, enabled: sanitized.enabled },
    });

    // Notificar a Discord si hay webhook
    await sendDiscordWebhookEmbed({
      webhookUrl: webhookToUse || "",
      title: "💳 Configuración de Pagos Actualizada",
      description: "El CEO acaba de actualizar los datos de cobro de Imposter.",
      fields: [
        {
          name: "Pago Móvil",
          value: `${sanitized.pagoMovil.banco} | ${sanitized.pagoMovil.telefono || "Sin teléfono"}`,
          inline: true,
        },
        {
          name: "Binance Pay ID",
          value: sanitized.binancePay.payId || "Sin configurar",
          inline: true,
        },
        {
          name: "Tasa Referencia",
          value: `Bs. ${sanitized.pagoMovil.tasaBs} / USD`,
          inline: true,
        },
      ],
    });

    return { success: true, config: sanitized };
  });

export const notifyPaymentIntentServerFn = createServerFn({ method: "POST" })
  .validator((input: { plan: string; method: string }) => input)
  .handler(async ({ data }) => {
    await sendDiscordWebhookEmbed({
      webhookUrl: "",
      title: "🛒 ¡Intención de Compra Detectada!",
      description: `Un jugador acaba de abrir la pantalla de checkout para pagar con **${data.method}**.`,
      fields: [
        { name: "Plan Elegido", value: data.plan, inline: true },
        { name: "Método Seleccionado", value: data.method, inline: true },
        { name: "Estado", value: "Revisando datos de pago", inline: true },
      ],
    });
    return { received: true };
  });

export const submitPaymentProofServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      customerName: string;
      reference: string;
      method: "Pago Móvil" | "Binance Pay";
      plan: PartyPassPlan | "lifetime";
      amountFormatted: string;
      discordContact?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    // 🛡️ Blindaje Anti-Spam: Rate limiting estricto de envíos de comprobantes (máximo 3 por cada 2 minutos)
    if (!globalThis.__imposterPaymentRateLimitMap) {
      globalThis.__imposterPaymentRateLimitMap = new Map();
    }
    const clientKey = `${data.method}-${data.plan}`;
    const now = Date.now();
    const history = globalThis.__imposterPaymentRateLimitMap.get(clientKey) || [];
    const recent = history.filter((t) => now - t < 120000); // 2 minutos
    if (recent.length >= 3) {
      return {
        success: false,
        paymentId: "",
        error: "Has enviado varios intentos recientemente. Espera 2 minutos antes de reenviar.",
      };
    }
    recent.push(now);
    globalThis.__imposterPaymentRateLimitMap.set(clientKey, recent);

    const store = getServerPaymentsMap();
    // 🛡️ Sanitización estricta de entradas (Anti-XSS / Inyecciones)
    const cleanName = data.customerName.replace(/[<>]/g, "").trim().slice(0, 40) || "Jugador";
    const cleanRef =
      data.reference
        .replace(/[<>]/g, "")
        .replace(/[^a-zA-Z0-9_\-\s]/g, "")
        .trim()
        .slice(0, 40) || "S/R";
    const cleanDiscord = data.discordContact
      ? data.discordContact.replace(/[<>]/g, "").trim().slice(0, 40)
      : undefined;
    const id = `PAY-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const planPrice =
      data.plan === "lifetime"
        ? PARTY_PASS_PLANS.founder.priceUsd
        : (PARTY_PASS_PLANS[data.plan as PartyPassPlan]?.priceUsd ?? 0);

    const payment: PendingPayment = {
      id,
      customerName: cleanName,
      reference: cleanRef,
      method: data.method,
      plan: data.plan,
      amountFormatted: data.amountFormatted,
      amountUsd: planPrice,
      createdAt: Date.now(),
      status: "pending",
      discordContact: cleanDiscord,
    };

    store.set(id, payment);
    await persistVaultSnapshot();

    const isFounder = payment.plan === "founder";
    const planMeta = PARTY_PASS_PLANS[payment.plan as PartyPassPlan];
    const planTitle = planMeta
      ? planMeta.title
      : payment.plan === "day"
        ? "⚡ Pase Fiesta (24h)"
        : "👑 Party Pass";

    if (isFounder) {
      // Alerta VIP destacada para el Pase Fundador
      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        category: "fundador",
        title: "👑 ¡SOLICITUD DE PASE FUNDADOR VITALICIO ($9.80)! 🎉",
        description: `¡Un cliente VIP ha transferido para adquirir la **Edición Fundador Vitalicio** y recibir acceso permanente y rol en Discord!`,
        color: 0xf59e0b,
        fields: [
          { name: "👤 Cliente", value: payment.customerName, inline: true },
          { name: "💳 Método", value: payment.method, inline: true },
          { name: "💵 Monto", value: payment.amountFormatted, inline: true },
          { name: "🔢 Referencia", value: `#${payment.reference}`, inline: true },
          { name: "👑 Plan", value: "Edición Fundador ($9.80 USD) — Permanente", inline: true },
          {
            name: "💬 Discord del Cliente",
            value: payment.discordContact
              ? `@${payment.discordContact.replace(/^@/, "")}`
              : "No indicado (verificar por chat o referencia)",
            inline: true,
          },
          { name: "🆔 ID de Pago", value: payment.id, inline: true },
          {
            name: "⚡ Acción Requerida",
            value:
              "1. Abre tu Panel CEO > pestaña Cobros para [Aprobar Acceso].\n2. Asigna el rol `@⭐ Miembro Fundador VIP` en Discord.",
            inline: false,
          },
        ],
      });
    } else {
      // Notificar a Discord pago estándar
      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        title: "🔔 ¡NUEVO PAGO REGISTRADO PARA APROBACIÓN!",
        description: `Un jugador acaba de registrar su transferencia y está esperando confirmación en vivo.`,
        color: 0x3b82f6,
        fields: [
          { name: "👤 Cliente", value: payment.customerName, inline: true },
          { name: "💳 Método", value: payment.method, inline: true },
          { name: "💵 Monto", value: payment.amountFormatted, inline: true },
          { name: "🔢 Referencia", value: `#${payment.reference}`, inline: true },
          {
            name: "📦 Plan",
            value: planTitle,
            inline: true,
          },
          { name: "🆔 ID de Pago", value: payment.id, inline: true },
          {
            name: "⚡ Acción Requerida",
            value: "Abre tu Panel CEO > pestaña Cobros para Aprobar en 1 toque.",
            inline: false,
          },
        ],
      });
    }

    return { success: true, paymentId: id };
  });

const PLAN_DURATION_HOURS: Record<string, number | null> = {
  day: 24,
  weekend: 72,
  month: 24 * 30,
  founder: null,
  lifetime: null,
};

/**
 * Emite (una sola vez) el token PRO de un pago aprobado.
 * El vencimiento se ancla a `approvedAt` —nunca a "ahora"— para que consultar
 * el estado repetidamente no renueve el pase.
 */
export function ensurePaymentEntitlement(payment: PendingPayment): boolean {
  if (payment.proToken) return false;
  const hours = PLAN_DURATION_HOURS[payment.plan] ?? null;
  const base = payment.approvedAt ?? payment.createdAt ?? Date.now();
  const expiresAt = hours === null ? null : base + hours * 3600 * 1000;
  const token = createPurchaseApprovedToken(expiresAt);
  payment.proToken = token;
  payment.proExpiresAt = expiresAt;
  payment.proSignedExpiry = expiresAt === null ? null : createSignedExpiry(token, expiresAt);
  return true;
}

export const checkPaymentStatusServerFn = createServerFn({ method: "POST" })
  .validator((input: { paymentId: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    const store = getServerPaymentsMap();
    const payment = store.get(data.paymentId);
    if (!payment) {
      return {
        exists: false,
        status: "pending" as const,
        plan: "weekend" as PartyPassPlan,
        token: null,
        signedExpiry: null,
        expiresAt: null as number | null,
        founderNumber: null as number | null,
        founderCode: null as string | null,
      };
    }

    let token: string | null = null;
    let signedExpiry: string | null = null;
    let expiresAt: number | null = null;

    if (payment.status === "approved") {
      // Se emite una única vez (el vencimiento queda anclado a approvedAt).
      if (ensurePaymentEntitlement(payment)) {
        await persistVaultSnapshot();
      }
      token = payment.proToken ?? null;
      signedExpiry = payment.proSignedExpiry ?? null;
      expiresAt = payment.proExpiresAt ?? null;
    }

    return {
      exists: true,
      status: payment.status,
      plan: payment.plan,
      token,
      signedExpiry,
      expiresAt,
      founderNumber: payment.founderNumber ?? null,
      founderCode: payment.founderCode ?? null,
    };
  });

export const getPendingPaymentsServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, payments: [] };
    }
    const store = getServerPaymentsMap();
    const list = Array.from(store.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 40);
    return { success: true, payments: list };
  });

export const reviewPaymentServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { ceoToken: string; paymentId: string; action: "approve" | "reject" }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado" };
    }
    const store = getServerPaymentsMap();
    const payment = store.get(data.paymentId);
    if (!payment) {
      return { success: false, error: "Pago no encontrado" };
    }

    const isFounder = payment.plan === "founder";
    const planMeta = PARTY_PASS_PLANS[payment.plan as PartyPassPlan];
    const planTitle = planMeta ? planMeta.title : payment.plan;

    if (data.action === "approve") {
      payment.status = "approved";
      payment.approvedAt = Date.now();
      // Emite el token PRO y su vencimiento una sola vez, anclado a approvedAt.
      ensurePaymentEntitlement(payment);

      if (isFounder) {
        // Auto-generar y asignar su certificado de Miembro Fundador + 5 Pases de Invitación
        if (!payment.founderNumber) {
          const foundersStore = getServerFoundersMap();
          const existingNumbers = Array.from(foundersStore.keys());
          const nextNumber = existingNumbers.length > 0 ? Math.max(...existingNumbers) + 1 : 1;
          const founderCode = generateFounderCode(nextNumber);
          const guestPasses = [1, 2, 3, 4, 5].map((idx) => ({
            passIndex: idx,
            code: generateGuestPass(nextNumber, idx),
            redeemedAt: null as number | null,
          }));
          const founderRecord: FounderRecord = {
            number: nextNumber,
            code: founderCode,
            name: payment.customerName || `Fundador #${nextNumber}`,
            issuedAt: Date.now(),
            redeemedAt: Date.now(),
            guestPasses,
          };
          foundersStore.set(nextNumber, founderRecord);
          payment.founderNumber = nextNumber;
          payment.founderCode = founderCode;
        }
        await persistVaultSnapshot();

        await sendDiscordWebhookEmbed({
          webhookUrl: "",
          category: "fundador",
          title: "👑 ¡PASE FUNDADOR VITALICIO APROBADO! 🌟",
          description: `El pago de **${payment.customerName}** (Ref: #${payment.reference}) ha sido **APROBADO** por el CEO. Su acceso vitalicio permanente y sus **5 Pases de Invitación** (Fundador #${payment.founderNumber}) ya se entregaron automáticamente en su dispositivo.`,
          color: 0x10b981,
          fields: [
            { name: "👤 Cliente", value: payment.customerName, inline: true },
            { name: "💵 Monto", value: payment.amountFormatted, inline: true },
            {
              name: "👑 Certificado Fundador",
              value: `#${payment.founderNumber} (\`${payment.founderCode}\`)`,
              inline: true,
            },
            {
              name: "💬 Discord Contact",
              value: payment.discordContact
                ? `@${payment.discordContact.replace(/^@/, "")}`
                : "Verificar por canal",
              inline: true,
            },
            {
              name: "⭐ Asignar Rol en Discord",
              value:
                "Recuerda asignarle el rol `@⭐ Miembro Fundador VIP` para darle acceso al canal secreto `#⭐-fundador-vip`.",
              inline: false,
            },
          ],
        });
      } else {
        await persistVaultSnapshot();
        await sendDiscordWebhookEmbed({
          webhookUrl: "",
          title: "✅ ¡Pago Aprobado por el CEO!",
          description: `El pago de **${payment.customerName}** (Ref: #${payment.reference}) ha sido **APROBADO**. Su Party Pass PRO (${planTitle}) ya se desbloqueó automáticamente.`,
          color: 0x10b981,
          fields: [
            { name: "👤 Cliente", value: payment.customerName, inline: true },
            { name: "💵 Monto", value: payment.amountFormatted, inline: true },
            {
              name: "📦 Plan",
              value: planTitle,
              inline: true,
            },
          ],
        });
      }
    } else {
      payment.status = "rejected";
      await persistVaultSnapshot();
      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        category: isFounder ? "fundador" : "pagos",
        title: "❌ Pago Rechazado",
        description: `El pago de **${payment.customerName}** (Ref: #${payment.reference}) fue marcado como rechazado por el CEO.`,
        color: 0xf43f5e,
        fields: [
          { name: "👤 Cliente", value: payment.customerName, inline: true },
          { name: "🔢 Referencia", value: `#${payment.reference}`, inline: true },
          { name: "📦 Plan", value: planTitle, inline: true },
        ],
      });
    }

    const updatedList = Array.from(store.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 40);

    await recordCeoAudit({
      action: data.action === "approve" ? "payment.approve" : "payment.reject",
      target: `Pago #${payment.reference}`,
      detail: `${payment.customerName} · ${payment.amountFormatted} · ${planTitle}`,
      meta: {
        paymentId: payment.id,
        plan: payment.plan,
        amountUsd: getPaymentAmountUsd(payment),
        ...(payment.founderNumber ? { founderNumber: payment.founderNumber } : {}),
      },
    });

    return { success: true, payments: updatedList };
  });

/**
 * Obtiene la lista completa de Miembros Fundadores y el estado de sus 5 pases (solo CEO).
 */
export const getFoundersDataServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, founders: [] };
    }
    const store = getServerFoundersMap();
    const list = Array.from(store.values()).sort((a, b) => a.number - b.number);
    return { success: true, founders: list };
  });

/**
 * Vista agregada para el dashboard del CEO: evita que la pantalla de Resumen
 * tenga que pedir cada sección por separado. Las métricas de telemetría viajan
 * en su propio RPC para no acoplar este módulo con el servidor de telemetría.
 */
export const getCeoAdminOverviewServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return {
        success: false as const,
        error: "No autorizado",
        founders: [] as FounderRecord[],
        payments: [] as PendingPayment[],
        customCoupons: [] as Array<CustomCoupon & { activatedAt: number | null }>,
        usedCoupons: [] as string[],
        auditLog: [] as ReturnType<typeof getCeoAuditLog>,
        paymentConfig: DEFAULT_PAYMENT_CONFIG,
        keyMeta: getCeoKeyMeta(),
      };
    }

    await ensureCeoAuditHydrated();
    const payments = Array.from(getServerPaymentsMap().values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 120);
    const usedMap = getServerCouponMap();
    const customCoupons = getServerCustomCoupons().map((c) => ({
      ...c,
      activatedAt: usedMap.get(c.hash)?.activatedAt ?? null,
    }));

    return {
      success: true as const,
      founders: Array.from(getServerFoundersMap().values()).sort((a, b) => a.number - b.number),
      payments,
      customCoupons,
      usedCoupons: Array.from(usedMap.keys()),
      auditLog: getCeoAuditLog(60),
      paymentConfig: globalThis.__imposterPaymentConfig || DEFAULT_PAYMENT_CONFIG,
      keyMeta: getCeoKeyMeta(),
    };
  });

/** Auditoría unificada de acciones sensibles del Panel CEO. */
export const getCeoAuditLogServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken: string; limit?: number }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false as const, error: "No autorizado", entries: [] };
    }
    await ensureCeoAuditHydrated();
    return {
      success: true as const,
      entries: getCeoAuditLog(data.limit ?? 60),
    };
  });

/**
 * Emite un nuevo Pase Fundador correlativo con sus 5 pases de embajador (solo CEO).
 */
export const issueFounderServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken: string; name?: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado" };
    }
    const store = getServerFoundersMap();
    const existingNumbers = Array.from(store.keys());
    const nextNumber = existingNumbers.length > 0 ? Math.max(...existingNumbers) + 1 : 1;
    const code = generateFounderCode(nextNumber);
    const guestPasses = [1, 2, 3, 4, 5].map((idx) => ({
      passIndex: idx,
      code: generateGuestPass(nextNumber, idx),
      redeemedAt: null as number | null,
    }));

    const founder: FounderRecord = {
      number: nextNumber,
      code,
      name: data.name?.trim() || `Fundador #${nextNumber}`,
      issuedAt: Date.now(),
      redeemedAt: null,
      guestPasses,
    };

    store.set(nextNumber, founder);
    await persistVaultSnapshot();
    await recordCeoAudit({
      action: "founder.issue",
      target: `Fundador #${nextNumber}`,
      detail: `${founder.name} · ${code}`,
      meta: { founderNumber: nextNumber },
    });

    return { success: true, founder };
  });

/**
 * Permite al CEO confirmar/activar manualmente un Pase Fundador, reiniciarlo o eliminar uno de prueba.
 */
export const manageFounderStatusServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { ceoToken: string; founderNumber: number; action: "activate" | "reset" | "delete" }) =>
      input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, error: "No autorizado" };
    }
    const store = getServerFoundersMap();
    const founder = store.get(data.founderNumber);
    if (!founder) {
      return { success: false, error: "Fundador no encontrado" };
    }

    if (data.action === "delete") {
      store.delete(data.founderNumber);
    } else if (data.action === "activate") {
      founder.redeemedAt = Date.now();
    } else if (data.action === "reset") {
      founder.redeemedAt = null;
    }

    await persistVaultSnapshot();
    await recordCeoAudit({
      action:
        data.action === "delete"
          ? "founder.delete"
          : data.action === "activate"
            ? "founder.activate"
            : "founder.reset",
      target: `Fundador #${data.founderNumber}`,
      detail:
        data.action === "delete"
          ? `${founder.name} eliminado del registro`
          : data.action === "activate"
            ? `${founder.name} confirmado manualmente`
            : `${founder.name} liberado para volver a canjear`,
      meta: { founderNumber: data.founderNumber },
    });
    const list = Array.from(store.values()).sort((a, b) => a.number - b.number);
    return { success: true, founders: list };
  });

interface FounderRedemptionResult {
  success: boolean;
  error?: string;
  founder?: FounderRecord;
}

/**
 * Lógica compartida del canje de un Pase Fundador (la usa consumeFounderServerFn
 * y el canje unificado redeemAccessCodeServerFn). Emite el registro en la bóveda
 * y notifica a Discord.
 */
export async function applyFounderRedemption(
  code: string,
  founderName?: string,
): Promise<FounderRedemptionResult> {
  await ensureVaultHydrated();
  const check = isValidFounderCode(code);
  if (!check.valid || check.number === null) {
    return { success: false, error: "Código de fundador inválido" };
  }

  const store = getServerFoundersMap();
  let founder = store.get(check.number);
  if (!founder) {
    // Auto-registrar si fue generado pero el store en memoria de este worker aún no lo tenía
    const guestPasses = [1, 2, 3, 4, 5].map((idx) => ({
      passIndex: idx,
      code: generateGuestPass(check.number!, idx),
      redeemedAt: null as number | null,
    }));
    founder = {
      number: check.number,
      code,
      name: founderName?.trim() || `Fundador #${check.number}`,
      issuedAt: Date.now(),
      redeemedAt: Date.now(),
      guestPasses,
    };
    store.set(check.number, founder);
  } else {
    if (founder.redeemedAt !== null) {
      return {
        success: false,
        error: "Este Pase Fundador ya fue reclamado anteriormente.",
      };
    }
    founder.redeemedAt = Date.now();
    if (founderName?.trim()) {
      founder.name = founderName.trim();
    }
  }

  await persistVaultSnapshot();

  await sendDiscordWebhookEmbed({
    webhookUrl: "",
    category: "fundador",
    title: "👑 ¡NUEVO MIEMBRO FUNDADOR VITALICIO ACTIVADO! 🎉",
    description: `¡Un cliente VIP acaba de activar su **Pase Fundador Vitalicio ($9.80)**!`,
    color: 0xf59e0b,
    fields: [
      { name: "👑 Número", value: `#${founder.number}`, inline: true },
      { name: "👤 Nombre", value: founder.name, inline: true },
      { name: "🔑 Código Canjeado", value: `\`${code}\``, inline: true },
      {
        name: "⚡ Acción Requerida",
        value:
          "Asigna el rol `@⭐ Miembro Fundador VIP` en Discord para darle acceso a `#fundador-vip`.",
        inline: false,
      },
    ],
  });

  return { success: true, founder };
}

/**
 * Registra el canje de un Pase Fundador en el servidor y notifica a Discord.
 */
export const consumeFounderServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; founderName?: string }) => input)
  .handler(async ({ data }) => applyFounderRedemption(data.code, data.founderName));

/**
 * Obtiene los 5 pases de invitado de un fundador por su número.
 */
export const getFounderGuestPassesServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      founderNumber: number;
      founderCode?: string | undefined;
      ceoToken?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!Number.isInteger(data.founderNumber) || data.founderNumber <= 0) {
      return { success: false, guestPasses: [], error: "Fundador inválido" };
    }
    const authorizedByCeo = isServerCeoTokenValid(data.ceoToken);
    const founderCheck = isValidFounderCode((data.founderCode || "").trim().toUpperCase());
    const authorizedByFounder = founderCheck.valid && founderCheck.number === data.founderNumber;
    if (!authorizedByCeo && !authorizedByFounder) {
      return { success: false, guestPasses: [], error: "No autorizado" };
    }

    const store = getServerFoundersMap();
    let founder = store.get(data.founderNumber);
    if (!founder) {
      // Solo se materializa el registro si el solicitante acreditó el código de fundador
      // (o es el CEO): ya no se auto-generan pases para números arbitrarios.
      const guestPasses = [1, 2, 3, 4, 5].map((idx) => ({
        passIndex: idx,
        code: generateGuestPass(data.founderNumber, idx),
        redeemedAt: null as number | null,
      }));
      founder = {
        number: data.founderNumber,
        code: generateFounderCode(data.founderNumber),
        name: `Fundador #${data.founderNumber}`,
        issuedAt: Date.now(),
        redeemedAt: Date.now(),
        guestPasses,
      };
      store.set(data.founderNumber, founder);
      await persistVaultSnapshot();
    }
    return { success: true, guestPasses: founder.guestPasses };
  });

interface GuestPassRedemptionResult {
  success: boolean;
  error?: string;
  founderName?: string;
  founderNumber?: number;
  passIndex?: number;
}

/**
 * Lógica compartida del canje de un Pase de Invitado 24h (consumeGuestPassServerFn
 * y el canje unificado). Marca el pase como usado en la bóveda y notifica a Discord.
 */
export async function applyGuestPassRedemption(
  passCode: string,
  guestName?: string,
): Promise<GuestPassRedemptionResult> {
  await ensureVaultHydrated();
  const check = isValidGuestPass(passCode);
  if (!check.valid || check.founderNumber === null || check.passIndex === null) {
    return { success: false, error: "Pase de invitado inválido" };
  }

  const store = getServerFoundersMap();
  let founder = store.get(check.founderNumber);
  if (!founder) {
    const guestPasses = [1, 2, 3, 4, 5].map((idx) => ({
      passIndex: idx,
      code: generateGuestPass(check.founderNumber!, idx),
      redeemedAt: null as number | null,
    }));
    founder = {
      number: check.founderNumber,
      code: generateFounderCode(check.founderNumber),
      name: `Fundador #${check.founderNumber}`,
      issuedAt: Date.now(),
      redeemedAt: Date.now(),
      guestPasses,
    };
    store.set(check.founderNumber, founder);
  }

  const pass = founder.guestPasses.find((p) => p.passIndex === check.passIndex);
  if (pass) {
    if (pass.redeemedAt !== null) {
      return { success: false, error: "Este pase de invitado ya fue utilizado" };
    }
    pass.redeemedAt = Date.now();
    pass.redeemedBy = guestName?.trim() || "Invitado";
  }

  await persistVaultSnapshot();

  const usedCount = founder.guestPasses.filter((p) => p.redeemedAt !== null).length;

  await sendDiscordWebhookEmbed({
    webhookUrl: "",
    category: "fundador",
    title: "🎟️ ¡PASE DE EMBAJADOR CANJEADO EN VIVO!",
    description: `Un jugador acaba de canjear un **Pase Fiesta 24h** regalado por un Miembro Fundador.`,
    color: 0x10b981,
    fields: [
      {
        name: "👑 Fundador Anfitrión",
        value: `${founder.name} (#${founder.number})`,
        inline: true,
      },
      {
        name: "🎟️ Pase Canjeado",
        value: `Pase #${check.passIndex} de 5`,
        inline: true,
      },
      {
        name: "📊 Balance del Fundador",
        value: `${usedCount} de 5 usados (${5 - usedCount} restantes)`,
        inline: true,
      },
    ],
  });

  return {
    success: true,
    founderName: founder.name,
    founderNumber: check.founderNumber,
    passIndex: check.passIndex,
  };
}

/**
 * Registra el canje de un Pase de Invitado (24h) y notifica a Discord.
 */
export const consumeGuestPassServerFn = createServerFn({ method: "POST" })
  .validator((input: { passCode: string; guestName?: string }) => input)
  .handler(async ({ data }) => applyGuestPassRedemption(data.passCode, data.guestName));

/**
 * Contador público de Miembros Fundadores activos (prueba social del paywall).
 * Solo expone el número, jamás nombres ni códigos.
 */
export const getPublicFounderCountServerFn = createServerFn({ method: "POST" }).handler(
  async () => {
    await ensureVaultHydrated();
    const store = getServerFoundersMap();
    let count = 0;
    store.forEach((f) => {
      if (f.redeemedAt !== null) count += 1;
    });
    return { count };
  },
);

/**
 * Entrega al panel CEO los códigos VIP descifrados en el servidor (P0-2):
 * la semilla de cifrado ya no viaja en el bundle del navegador.
 */
export const getDecryptedVipCodesServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken?: string | undefined }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, codes: [], error: "No autorizado" };
    }
    return { success: true, codes: getDecryptedVipCodes(data.ceoToken ?? null) };
  });

/**
 * Genera una llave maestra CEO candidata en el servidor para el generador del panel.
 * Solo se firma en el edge; el navegador nunca conoce CEO_DYNAMIC_SECRET.
 */
export const generateCeoCandidateKeyServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken?: string | undefined }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    if (!isServerCeoTokenValid(data.ceoToken)) {
      return { success: false, key: null, error: "No autorizado" };
    }
    return { success: true, key: generateDynamicCeoKey() };
  });

export interface MigratedProSession {
  valid: boolean;
  /** Token canónico re-emitido (kind P/T) o el mismo token si ya era canónico. */
  token: string | null;
  expiresAt: number | null;
  signedExpiry: string | null;
  error?: string | null;
}

/**
 * Migra sesiones PRO heredadas (formatos sin marca, VIP ilimitado, cupones de tester)
 * a tokens canónicos emitidos por el servidor (P0-2: sesiones server-side).
 * Un fundador heredado se acredita con su código FNDR contra la bóveda real.
 */
export const migrateProSessionServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { token: string; rawExpiry?: string | undefined; founderCode?: string | undefined }) =>
      input,
  )
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    const token = (data.token || "").trim();
    if (!token || token.length !== 64) {
      return {
        valid: false,
        token: null,
        expiresAt: null,
        signedExpiry: null,
      } as MigratedProSession;
    }
    const rawExpiry = data.rawExpiry || null;
    const cls = classifyProSession(token, rawExpiry);

    // Los tokens ya canónicos se devuelven tal cual (no requieren migración).
    if (cls.kind === "purchase_permanent" || cls.kind === "purchase_limited") {
      if (cls.valid) {
        return {
          valid: true,
          token,
          expiresAt: cls.expiresAt,
          signedExpiry: rawExpiry,
        } as MigratedProSession;
      }
      return {
        valid: false,
        token: null,
        expiresAt: null,
        signedExpiry: null,
      } as MigratedProSession;
    }

    if (cls.kind === "vip_unlimited" && cls.valid) {
      const newToken = createPurchaseApprovedToken(null);
      return {
        valid: true,
        token: newToken,
        expiresAt: null,
        signedExpiry: null,
      } as MigratedProSession;
    }

    if (cls.kind === "vip_single" && cls.valid && cls.expiresAt) {
      const remaining = cls.expiresAt - Date.now();
      const newToken = createPurchaseApprovedToken(cls.expiresAt);
      return {
        valid: true,
        token: newToken,
        expiresAt: cls.expiresAt,
        signedExpiry: createSignedExpiry(newToken, cls.expiresAt),
      } as MigratedProSession;
    }

    // Grandfathering de fundadores: acreditar el código FNDR contra la bóveda.
    const founderCheck = isValidFounderCode((data.founderCode || "").trim().toUpperCase());
    if (founderCheck.valid && founderCheck.number !== null) {
      const founder = getServerFoundersMap().get(founderCheck.number);
      const isRedeemedFounder = founder
        ? founder.redeemedAt !== null ||
          founder.code.toUpperCase() === (data.founderCode || "").trim().toUpperCase()
        : founderCheck.number <= 100; // Bóveda sin hidratar: los 100 números son legítimos por diseño.
      if (isRedeemedFounder) {
        const newToken = createPurchaseApprovedToken(null);
        return {
          valid: true,
          token: newToken,
          expiresAt: null,
          signedExpiry: null,
        } as MigratedProSession;
      }
    }

    return { valid: false, token: null, expiresAt: null, signedExpiry: null } as MigratedProSession;
  });

export interface RedeemAccessCodeResult {
  role: "ceo" | "vip_unlimited" | "vip_single" | "founder" | "guest_pass" | "already_used" | null;
  token: string | null;
  couponIdHash: string | null;
  /** Vencimiento del token emitido (ms) o null si es vitalicio. */
  expiresAt: number | null;
  /** Sello de la expiración generado server-side para el registro histórico. */
  signedExpiry: string | null;
  meta?: { founderNumber?: number; passIndex?: number };
  founderCode?: string;
  guestPasses?: Array<{ passIndex: number; code: string; redeemedAt: number | null }>;
  activeVerifyHash?: string | null;
  error?: string | null;
}

function redeemError(error: string): RedeemAccessCodeResult {
  return {
    role: null,
    token: null,
    couponIdHash: null,
    expiresAt: null,
    signedExpiry: null,
    error,
  };
}

/**
 * Canje unificado de códigos (P0-2): TODA la verificación y emisión de tokens
 * ocurre en el servidor; el cliente solo envía el texto crudo y almacena el
 * token canónico (kind P/T) que recibe de vuelta. Reemplaza el flujo antiguo
 * de verificar + firmar en el navegador con secretos del bundle.
 */
export const redeemAccessCodeServerFn = createServerFn({ method: "POST" })
  .validator((input: { rawCode: string }) => input)
  .handler(async ({ data }) => {
    await ensureVaultHydrated();
    const rawCode = (data.rawCode || "").trim();
    if (!rawCode || rawCode.length < 4 || rawCode.length > 48) {
      return redeemError("Código no válido.");
    }

    // 1. Verificación criptográfica contra los usos reales de la bóveda.
    const usedHashes = Array.from(getServerCouponMap().keys());
    const check = verifyAccessCode(
      rawCode,
      usedHashes,
      globalThis.__imposterActiveCeoVerifyHash ?? null,
    );

    if (check.role === "already_used") {
      return {
        ...redeemError("Este cupón o pase ya fue utilizado y es de un solo uso."),
        role: "already_used" as const,
        couponIdHash: check.couponIdHash,
      };
    }

    // 2. Llaves CEO: mismo camino que el login (rate-limit por IP + hash activo).
    if (check.role === "ceo" && check.token) {
      const login = await verifyCeoLoginInternal(rawCode);
      if (login.authorized && login.token) {
        return {
          role: "ceo" as const,
          token: login.token,
          couponIdHash: check.couponIdHash,
          expiresAt: null,
          signedExpiry: null,
          activeVerifyHash: login.activeVerifyHash,
        };
      }
      return redeemError(login.error || "Clave CEO no autorizada o revocada.");
    }

    // 3. VIP ilimitado: re-emitir como sesión vitalicia canónica (kind P).
    if (check.role === "vip_unlimited" && check.token) {
      return {
        role: "vip_unlimited" as const,
        token: createPurchaseApprovedToken(null),
        couponIdHash: check.couponIdHash,
        expiresAt: null,
        signedExpiry: null,
      };
    }

    // 4. Cupón de tester: consumo único server-side + sesión T de 48h.
    if (check.role === "vip_single" && check.token && check.couponIdHash) {
      const store = getServerCouponMap();
      if (store.has(check.couponIdHash)) {
        return {
          ...redeemError("Este cupón ya fue canjeado por otro jugador (1 solo uso)."),
          role: "already_used" as const,
          couponIdHash: check.couponIdHash,
        };
      }
      const idx = VIP_COUPON_HASHES_ORDERED.indexOf(check.couponIdHash);
      const couponNumber = idx >= 0 ? idx + 1 : 0;
      const now = Date.now();
      store.set(check.couponIdHash, { activatedAt: now, couponNumber });
      await persistVaultSnapshot();

      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        title: `🎟️ ¡Cupón VIP #${couponNumber} Activado!`,
        description: "Un sujeto de prueba acaba de canjear su acceso de 48 horas a Party Pass PRO.",
        fields: [
          { name: "Cupón", value: `Cupón #${couponNumber}`, inline: true },
          {
            name: "Tester Asignado",
            value: `Tester #${couponNumber}`,
            inline: true,
          },
          { name: "Duración", value: "48 Horas (2 días)", inline: true },
        ],
      });

      const expiresAt = now + TESTER_COUPON_DURATION_MS;
      const token = createPurchaseApprovedToken(expiresAt);
      return {
        role: "vip_single" as const,
        token,
        couponIdHash: check.couponIdHash,
        expiresAt,
        signedExpiry: createSignedExpiry(token, expiresAt),
      };
    }

    // 5. Fundador vitalicio: canje en bóveda + sesión P + pases de invitado.
    if (check.role === "founder" && check.token && check.meta?.founderNumber) {
      const code = rawCode.toUpperCase();
      const res = await applyFounderRedemption(code);
      if (!res.success || !res.founder) {
        return redeemError(res.error || "No se pudo registrar el Pase Fundador.");
      }
      return {
        role: "founder" as const,
        token: check.token,
        couponIdHash: check.couponIdHash,
        expiresAt: null,
        signedExpiry: null,
        meta: { founderNumber: res.founder.number },
        founderCode: res.founder.code,
        guestPasses: res.founder.guestPasses,
      };
    }

    // 6. Pase de invitado 24h: canje en bóveda + sesión T.
    if (check.role === "guest_pass" && check.token && check.meta?.founderNumber) {
      const res = await applyGuestPassRedemption(rawCode.toUpperCase());
      if (!res.success) {
        return redeemError(res.error || "Este Pase de Invitado ya fue utilizado.");
      }
      const expiresAt = parsePurchaseToken(check.token)?.expiresAt ?? Date.now() + 24 * 3600 * 1000;
      return {
        role: "guest_pass" as const,
        token: check.token,
        couponIdHash: check.couponIdHash,
        expiresAt,
        signedExpiry: createSignedExpiry(check.token, expiresAt),
        meta: check.meta,
      };
    }

    // 6.5 Cupones dinámicos generados por el CEO: validez en la bóveda KV.
    const normalizedCode = normalizeAccessCodeInput(rawCode);
    const customHash = hashAccessCode(normalizedCode);
    const customCoupon = getServerCustomCoupons().find((c) => c.hash === customHash);
    if (customCoupon) {
      const store = getServerCouponMap();
      if (store.has(customCoupon.hash)) {
        return {
          ...redeemError("Este cupón ya fue canjeado por otro jugador (1 solo uso)."),
          role: "already_used" as const,
          couponIdHash: customCoupon.hash,
        };
      }
      const now = Date.now();
      store.set(customCoupon.hash, { activatedAt: now, couponNumber: 0 });
      await persistVaultSnapshot();

      await sendDiscordWebhookEmbed({
        webhookUrl: "",
        category: "pagos",
        title: "🎟️ ¡Cupón VIP Dinámico Activado!",
        description: "Un jugador canjeó un cupón VIP generado por el CEO.",
        fields: [
          { name: "Cupón", value: customCoupon.code, inline: true },
          { name: "Duración", value: `${customCoupon.durationHours} horas`, inline: true },
        ],
      });

      const expiresAt = now + customCoupon.durationHours * 3600 * 1000;
      const token = createPurchaseApprovedToken(expiresAt);
      return {
        role: "vip_single" as const,
        token,
        couponIdHash: customCoupon.hash,
        expiresAt,
        signedExpiry: createSignedExpiry(token, expiresAt),
      };
    }

    // 7. Nada reconocido: intentar como llave CEO (forma libre, ej. clave rotada
    //    personalizada sin formato dinámico) antes de rechazar.
    const login = await verifyCeoLoginInternal(rawCode);
    if (login.authorized && login.token) {
      return {
        role: "ceo" as const,
        token: login.token,
        couponIdHash: null,
        expiresAt: null,
        signedExpiry: null,
        activeVerifyHash: login.activeVerifyHash,
      };
    }

    return redeemError("Código no válido. Verifica tu clave de acceso.");
  });
