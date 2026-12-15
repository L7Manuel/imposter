import { createServerFn } from "@tanstack/react-start";
import { isServerCeoTokenValid } from "@/lib/coupon-server";
import { recordCeoAudit } from "@/lib/ceo-audit.server";

export interface TelemetryEventPayload {
  eventId?: string;
  type:
    | "round_start"
    | "round_finish"
    | "pwa_install"
    | "paywall_view"
    | "upsell_shown"
    | "upsell_clicked"
    | "upsell_dismissed";
  category?: string;
  playerCount?: number;
  impostorCount?: number;
  isJester?: boolean;
  winner?: "innocents" | "impostors" | "jester";
  planId?: string;
  device?: string;
}

export interface TelemetryAuditEntry {
  at: number;
  action: "reset" | "read";
  by: "ceo";
  device: string;
  before?: {
    roundsStarted: number;
    roundsCompleted: number;
    paywallViews: number;
    pwaInstalls: number;
  };
}

export interface TelemetryDaySnapshot {
  /** Fecha ISO corta: YYYY-MM-DD. */
  date: string;
  roundsStarted: number;
  roundsCompleted: number;
  paywallViews: number;
  pwaInstalls: number;
}

export interface GlobalMetrics {
  totalRoundsStarted: number;
  totalRoundsCompleted: number;
  totalPaywallViews: number;
  totalPwaInstalls: number;
  categoryCounts: Record<string, number>;
  deviceCounts: {
    android: number;
    ios: number;
    desktop: number;
  };
  recentEvents: Array<{
    id: string;
    type: string;
    timestamp: number;
    summary: string;
    device: string;
  }>;
  lastUpdated: number;
  auditLog: TelemetryAuditEntry[];
  /** Snapshots diarios acumulados para tendencia (máx. 30 días). */
  history: TelemetryDaySnapshot[];
}

declare global {
  var __imposterGlobalMetrics: GlobalMetrics | undefined;
  var __imposterTelemetryRateLimitMap: Map<string, number[]> | undefined;
  var __imposterProcessedTelemetryIds: Set<string> | undefined;
  var __imposterTelemetryHydrated: boolean | undefined;
  var __imposterTelemetryLastSyncAt: number | undefined;
}

const TELEMETRY_STORAGE_KEY = "imposter:telemetry:v2";
const MAX_RECENT_EVENTS = 30;
const MAX_AUDIT_ENTRIES = 40;

async function ensureTelemetryHydrated(): Promise<void> {
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return;
  const now = Date.now();
  if (
    globalThis.__imposterTelemetryHydrated &&
    now - (globalThis.__imposterTelemetryLastSyncAt ?? 0) < 2000
  ) {
    return;
  }
  globalThis.__imposterTelemetryHydrated = true;
  globalThis.__imposterTelemetryLastSyncAt = now;
  try {
    let rawJson: string | null = null;
    const kv = (
      globalThis as unknown as {
        __env__?: { IMPOSTER_KV?: { get(k: string): Promise<string | null> } };
      }
    ).__env__?.IMPOSTER_KV;
    if (kv) {
      rawJson = await kv.get(TELEMETRY_STORAGE_KEY);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        rawJson = await fs.readFile(".wrangler/imposter-telemetry-dev.json", "utf8");
      } catch {
        rawJson = null;
      }
    }
    if (!rawJson) return;
    const parsed = JSON.parse(rawJson) as Partial<GlobalMetrics>;
    const store = getGlobalMetricsStore();
    if (typeof parsed.totalRoundsStarted === "number")
      store.totalRoundsStarted = parsed.totalRoundsStarted;
    if (typeof parsed.totalRoundsCompleted === "number")
      store.totalRoundsCompleted = parsed.totalRoundsCompleted;
    if (typeof parsed.totalPaywallViews === "number")
      store.totalPaywallViews = parsed.totalPaywallViews;
    if (typeof parsed.totalPwaInstalls === "number")
      store.totalPwaInstalls = parsed.totalPwaInstalls;
    if (parsed.categoryCounts) store.categoryCounts = parsed.categoryCounts;
    if (parsed.deviceCounts) store.deviceCounts = parsed.deviceCounts;
    if (Array.isArray(parsed.recentEvents))
      store.recentEvents = parsed.recentEvents.slice(0, MAX_RECENT_EVENTS);
    if (Array.isArray(parsed.auditLog))
      store.auditLog = parsed.auditLog.slice(0, MAX_AUDIT_ENTRIES);
    if (Array.isArray(parsed.history)) {
      store.history = parsed.history
        .filter(
          (day): day is TelemetryDaySnapshot =>
            Boolean(day) &&
            typeof day === "object" &&
            typeof (day as TelemetryDaySnapshot).date === "string",
        )
        .slice(-30);
    }
    if (typeof parsed.lastUpdated === "number") store.lastUpdated = parsed.lastUpdated;
  } catch {
    /* ignore hydration errors */
  }
}

async function persistTelemetrySnapshot(): Promise<void> {
  try {
    const serialized = JSON.stringify(getGlobalMetricsStore());
    const kv = (
      globalThis as unknown as {
        __env__?: { IMPOSTER_KV?: { put(k: string, v: string): Promise<void> } };
      }
    ).__env__?.IMPOSTER_KV;
    if (kv) {
      await kv.put(TELEMETRY_STORAGE_KEY, serialized);
    } else if (typeof process !== "undefined" && process.versions?.node) {
      try {
        const fs = await import("node:fs/promises");
        await fs.mkdir(".wrangler", { recursive: true });
        await fs.writeFile(".wrangler/imposter-telemetry-dev.json", serialized, "utf8");
      } catch {
        /* ignore local dev write error */
      }
    }
  } catch {
    /* ignore persistence errors */
  }
}

function getGlobalMetricsStore(): GlobalMetrics {
  if (!globalThis.__imposterGlobalMetrics) {
    globalThis.__imposterGlobalMetrics = {
      totalRoundsStarted: 0,
      totalRoundsCompleted: 0,
      totalPaywallViews: 0,
      totalPwaInstalls: 0,
      categoryCounts: {},
      deviceCounts: {
        android: 0,
        ios: 0,
        desktop: 0,
      },
      recentEvents: [],
      lastUpdated: Date.now(),
      auditLog: [],
      history: [],
    };
  }
  if (!Array.isArray(globalThis.__imposterGlobalMetrics.auditLog)) {
    globalThis.__imposterGlobalMetrics.auditLog = [];
  }
  if (!Array.isArray(globalThis.__imposterGlobalMetrics.history)) {
    globalThis.__imposterGlobalMetrics.history = [];
  }
  return globalThis.__imposterGlobalMetrics;
}

/** Guarda/actualiza el snapshot del día. Devuelve true si hubo cambios que persistir. */
function recordDailySnapshot(store: GlobalMetrics): boolean {
  const date = new Date().toISOString().slice(0, 10);
  const snapshot: TelemetryDaySnapshot = {
    date,
    roundsStarted: store.totalRoundsStarted,
    roundsCompleted: store.totalRoundsCompleted,
    paywallViews: store.totalPaywallViews,
    pwaInstalls: store.totalPwaInstalls,
  };
  const last = store.history[store.history.length - 1];
  if (last && last.date === date) {
    const changed =
      last.roundsStarted !== snapshot.roundsStarted ||
      last.roundsCompleted !== snapshot.roundsCompleted ||
      last.paywallViews !== snapshot.paywallViews ||
      last.pwaInstalls !== snapshot.pwaInstalls;
    store.history[store.history.length - 1] = snapshot;
    return changed;
  }
  store.history.push(snapshot);
  if (store.history.length > 30) store.history.splice(0, store.history.length - 30);
  return true;
}

function isDuplicateEvent(eventId?: string): boolean {
  if (!eventId) return false;
  if (!globalThis.__imposterProcessedTelemetryIds) {
    globalThis.__imposterProcessedTelemetryIds = new Set();
  }
  if (globalThis.__imposterProcessedTelemetryIds.has(eventId)) {
    return true;
  }
  globalThis.__imposterProcessedTelemetryIds.add(eventId);
  if (globalThis.__imposterProcessedTelemetryIds.size > 500) {
    const first = globalThis.__imposterProcessedTelemetryIds.values().next().value;
    if (first) globalThis.__imposterProcessedTelemetryIds.delete(first);
  }
  return false;
}

function isTelemetryRateLimited(clientKey: string): boolean {
  if (!globalThis.__imposterTelemetryRateLimitMap) {
    globalThis.__imposterTelemetryRateLimitMap = new Map();
  }
  const now = Date.now();
  const timestamps = globalThis.__imposterTelemetryRateLimitMap.get(clientKey) || [];
  const recent = timestamps.filter((t) => now - t < 60000); // 1 minuto
  if (recent.length >= 60) {
    return true; // Máximo 60 eventos por minuto
  }
  recent.push(now);
  globalThis.__imposterTelemetryRateLimitMap.set(clientKey, recent);
  return false;
}

async function getClientIp(): Promise<string> {
  try {
    const { getRequestHeaders } = await import("@tanstack/react-start/server");
    const headers = getRequestHeaders();
    return (
      headers.get("cf-connecting-ip") ||
      headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      headers.get("x-real-ip") ||
      "unknown"
    );
  } catch {
    return "unknown";
  }
}

async function sendDiscordMetricsEmbed(embed: {
  title: string;
  description: string;
  color: number;
  fields: Array<{ name: string; value: string; inline?: boolean }>;
}): Promise<void> {
  const webhookUrl = process.env["DISCORD_METRICS_WEBHOOK_URL"];

  if (!webhookUrl || !webhookUrl.startsWith("https://discord.com/api/webhooks/")) {
    return;
  }

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Imposter Metrics Radar",
        avatar_url: "https://imposter.manu-07games.workers.dev/icon-512.png",
        embeds: [
          {
            ...embed,
            footer: { text: "Imposter Realtime Telemetry • #metricas-imposter" },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    /* ignore network / timeout errors silently */
  }
}

export const reportTelemetryServerFn = createServerFn({ method: "POST" })
  .validator((input: TelemetryEventPayload) => input)
  .handler(async ({ data }) => {
    await ensureTelemetryHydrated();
    if (isDuplicateEvent(data.eventId)) {
      return { ok: true, deduplicated: true };
    }

    const store = getGlobalMetricsStore();
    const deviceStr = data.device || "Desconocido";

    // Anti-spam de telemetría
    if (isTelemetryRateLimited(deviceStr)) {
      return { ok: false, rateLimited: true };
    }

    const isAndroid = /android/i.test(deviceStr);
    const isIos = /iphone|ipad|ios/i.test(deviceStr);

    if (isAndroid) store.deviceCounts.android++;
    else if (isIos) store.deviceCounts.ios++;
    else store.deviceCounts.desktop++;

    store.lastUpdated = Date.now();

    // 1. Reenvío primario único hacia Atlas en Render Cloud (server-to-server)
    let atlasDelivered = false;
    try {
      const atlasRes = await fetch("https://atlas-bot-2xh4.onrender.com/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(4000),
      });
      atlasDelivered = atlasRes.ok;
    } catch {
      atlasDelivered = false;
    }

    if (data.type === "round_start") {
      store.totalRoundsStarted++;
      const cat = data.category || "Aleatoria";
      store.categoryCounts[cat] = (store.categoryCounts[cat] || 0) + 1;

      const summary = `Partida iniciada (${data.playerCount ?? 4} jug.) en ${cat}`;
      store.recentEvents.unshift({
        id: data.eventId || Math.random().toString(36).slice(2, 9),
        type: "round_start",
        timestamp: Date.now(),
        summary,
        device: deviceStr,
      });
      store.recentEvents.length = Math.min(store.recentEvents.length, MAX_RECENT_EVENTS);

      if (!atlasDelivered) {
        const fields = [
          { name: "Categoría", value: `**${cat}**`, inline: true },
          { name: "Jugadores", value: `${data.playerCount ?? 4} personas`, inline: true },
          { name: "Impostores", value: `${data.impostorCount ?? 1}`, inline: true },
          { name: "Dispositivo", value: `**${deviceStr}**`, inline: true },
        ];
        if (data.isJester) {
          fields.push({ name: "El Bufón", value: "En juego", inline: true });
        }

        await sendDiscordMetricsEmbed({
          title: "¡Nueva Partida Iniciada!",
          description: `Se acaba de iniciar una partida presencial en **${deviceStr}**.`,
          color: 0x3b82f6,
          fields,
        });
      }
    } else if (data.type === "round_finish") {
      store.totalRoundsCompleted++;
      const winnerName =
        data.winner === "innocents"
          ? "Inocentes"
          : data.winner === "jester"
            ? "El Bufón"
            : "Impostores";

      const summary = `Partida finalizada: Ganaron ${winnerName}`;
      store.recentEvents.unshift({
        id: data.eventId || Math.random().toString(36).slice(2, 9),
        type: "round_finish",
        timestamp: Date.now(),
        summary,
        device: deviceStr,
      });
      store.recentEvents.length = Math.min(store.recentEvents.length, MAX_RECENT_EVENTS);

      if (!atlasDelivered) {
        await sendDiscordMetricsEmbed({
          title: "Partida Concluida con Éxito",
          description: `La partida terminó. Ganador: **${winnerName}**.`,
          color: 0x10b981,
          fields: [
            { name: "Ganador", value: winnerName, inline: true },
            { name: "Categoría", value: data.category || "Aleatoria", inline: true },
            { name: "Dispositivo", value: deviceStr, inline: true },
          ],
        });
      }
    } else if (data.type === "pwa_install") {
      store.totalPwaInstalls++;
      const summary = `PWA instalada en pantalla de inicio`;
      store.recentEvents.unshift({
        id: data.eventId || Math.random().toString(36).slice(2, 9),
        type: "pwa_install",
        timestamp: Date.now(),
        summary,
        device: deviceStr,
      });
      store.recentEvents.length = Math.min(store.recentEvents.length, MAX_RECENT_EVENTS);

      if (!atlasDelivered) {
        await sendDiscordMetricsEmbed({
          title: "¡Nueva Instalación de PWA!",
          description: `Un jugador añadió **Imposter** a la pantalla de inicio de su teléfono.`,
          color: 0x8b5cf6,
          fields: [
            { name: "Dispositivo", value: `**${deviceStr}**`, inline: true },
            { name: "Estado", value: "Acceso Rápido Nativo", inline: true },
          ],
        });
      }
    } else if (data.type === "paywall_view") {
      store.totalPaywallViews++;
      const summary = `Modal Party Pass abierto (${data.planId || "general"})`;
      store.recentEvents.unshift({
        id: data.eventId || Math.random().toString(36).slice(2, 9),
        type: "paywall_view",
        timestamp: Date.now(),
        summary,
        device: deviceStr,
      });
      store.recentEvents.length = Math.min(store.recentEvents.length, MAX_RECENT_EVENTS);
    } else if (
      data.type === "upsell_shown" ||
      data.type === "upsell_clicked" ||
      data.type === "upsell_dismissed"
    ) {
      const summary =
        data.type === "upsell_shown"
          ? "Upsell post-victoria mostrado"
          : data.type === "upsell_clicked"
            ? "Upsell post-victoria: click en Ver Party Pass"
            : "Upsell post-victoria: cerrado (Ahora no)";
      store.recentEvents.unshift({
        id: data.eventId || Math.random().toString(36).slice(2, 9),
        type: data.type,
        timestamp: Date.now(),
        summary,
        device: deviceStr,
      });
      store.recentEvents.length = Math.min(store.recentEvents.length, MAX_RECENT_EVENTS);
    }

    if (store.recentEvents.length > MAX_RECENT_EVENTS) {
      store.recentEvents = store.recentEvents.slice(0, MAX_RECENT_EVENTS);
    }

    await persistTelemetrySnapshot();
    return { ok: true };
  });

export const getGlobalMetricsServerFn = createServerFn({ method: "POST" })
  .validator((input: { ceoToken?: string; reset?: boolean } | undefined) => input)
  .handler(async ({ data }) => {
    await ensureTelemetryHydrated();
    const store = getGlobalMetricsStore();
    const ceoToken = data?.ceoToken;
    const wantsReset = Boolean(data?.reset);
    const wantsRead = !wantsReset;

    // Lectura y reset requieren sesión CEO válida.
    if ((wantsRead || wantsReset) && !isServerCeoTokenValid(ceoToken)) {
      return { error: "No autorizado. Sesión CEO requerida." as const };
    }

    if (wantsReset) {
      const before = {
        roundsStarted: store.totalRoundsStarted,
        roundsCompleted: store.totalRoundsCompleted,
        paywallViews: store.totalPaywallViews,
        pwaInstalls: store.totalPwaInstalls,
      };
      store.totalRoundsStarted = 0;
      store.totalRoundsCompleted = 0;
      store.totalPaywallViews = 0;
      store.totalPwaInstalls = 0;
      store.categoryCounts = {};
      store.deviceCounts = { android: 0, ios: 0, desktop: 0 };
      store.recentEvents = [];
      store.history = [];
      store.lastUpdated = Date.now();
      store.auditLog.unshift({
        at: Date.now(),
        action: "reset",
        by: "ceo",
        device: await getClientIp(),
        before,
      });
      store.auditLog = store.auditLog.slice(0, MAX_AUDIT_ENTRIES);
      recordDailySnapshot(store);
      await persistTelemetrySnapshot();
      await recordCeoAudit({
        action: "metrics.reset",
        target: "Métricas globales",
        detail: `Contadores reiniciados (antes: ${before.roundsStarted} partidas, ${before.paywallViews} paywalls)`,
        meta: { ...before },
      });

      try {
        await fetch("https://atlas-bot-2xh4.onrender.com/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reset" }),
          signal: AbortSignal.timeout(3000),
        });
      } catch {
        /* ignore */
      }
      return store;
    }

    // Sincronizar con el radar central de Atlas en Render Cloud
    try {
      const res = await fetch("https://atlas-bot-2xh4.onrender.com/", {
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          metrics?: {
            roundsStarted?: number;
            roundsCompleted?: number;
            pwaInstalls?: number;
            paywallViews?: number;
            categoryCounts?: Record<string, number>;
            deviceCounts?: { android?: number; ios?: number; desktop?: number };
          };
        };

        if (payload?.metrics) {
          const m = payload.metrics;
          store.totalRoundsStarted = Math.max(store.totalRoundsStarted, m.roundsStarted || 0);
          store.totalRoundsCompleted = Math.max(store.totalRoundsCompleted, m.roundsCompleted || 0);
          store.totalPaywallViews = Math.max(store.totalPaywallViews, m.paywallViews || 0);
          store.totalPwaInstalls = Math.max(store.totalPwaInstalls, m.pwaInstalls || 0);

          if (m.categoryCounts) {
            for (const [cat, cnt] of Object.entries(m.categoryCounts)) {
              store.categoryCounts[cat] = Math.max(store.categoryCounts[cat] || 0, cnt);
            }
          }
          if (m.deviceCounts) {
            store.deviceCounts.android = Math.max(
              store.deviceCounts.android,
              m.deviceCounts.android || 0,
            );
            store.deviceCounts.ios = Math.max(store.deviceCounts.ios, m.deviceCounts.ios || 0);
            store.deviceCounts.desktop = Math.max(
              store.deviceCounts.desktop,
              m.deviceCounts.desktop || 0,
            );
          }
          store.lastUpdated = Date.now();
        }
      }
    } catch {
      /* fallback to local store if Atlas times out */
    }

    if (recordDailySnapshot(store)) {
      await persistTelemetrySnapshot();
    }

    return store;
  });
