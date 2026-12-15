// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendDiscordWebhookEmbedWithRoute } from "@/lib/coupon-server";

const WEBHOOK_PREFIX = "https://discord.com/api/webhooks/";
const PAYMENTS_URL = `${WEBHOOK_PREFIX}111/aaa`;
const FOUNDER_URL = `${WEBHOOK_PREFIX}222/bbb`;
const METRICS_URL = `${WEBHOOK_PREFIX}333/ccc`;
const ATLAS_URL = "https://atlas-bot-2xh4.onrender.com/api/telemetry";

const ENV_KEYS = [
  "DISCORD_PAYMENTS_WEBHOOK_URL",
  "DISCORD_FOUNDER_WEBHOOK_URL",
  "DISCORD_METRICS_WEBHOOK_URL",
  "DISCORD_WEBHOOK_URL",
] as const;

type EnvKey = (typeof ENV_KEYS)[number];

function saveEnv(): Record<EnvKey, string | undefined> {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Record<
    EnvKey,
    string | undefined
  >;
}

function restoreEnv(saved: Record<EnvKey, string | undefined>) {
  for (const key of ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function calledUrls(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map((call) => String(call[0]));
}

describe("Ruteo de notificaciones Discord", () => {
  let savedEnv: Record<EnvKey, string | undefined>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    savedEnv = saveEnv();
    globalThis.__imposterDiscordWebhookUrl = undefined;
    process.env["DISCORD_PAYMENTS_WEBHOOK_URL"] = PAYMENTS_URL;
    process.env["DISCORD_FOUNDER_WEBHOOK_URL"] = FOUNDER_URL;
    process.env["DISCORD_METRICS_WEBHOOK_URL"] = METRICS_URL;
    delete process.env["DISCORD_WEBHOOK_URL"];

    fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    restoreEnv(savedEnv);
  });

  it("cobros van al webhook de pagos, no al de métricas", async () => {
    const route = await sendDiscordWebhookEmbedWithRoute({
      category: "pagos",
      title: "Pago aprobado",
      description: "Pedido de prueba",
    });

    expect(route).toBe("payments");
    expect(calledUrls(fetchMock)[0]).toBe(PAYMENTS_URL);
    expect(calledUrls(fetchMock)).not.toContain(METRICS_URL);
  });

  it("fundadores van a su webhook dedicado", async () => {
    const route = await sendDiscordWebhookEmbedWithRoute({
      category: "fundador",
      title: "Nuevo fundador",
      description: "Registro de prueba",
    });

    expect(route).toBe("founder");
    expect(calledUrls(fetchMock)[0]).toBe(FOUNDER_URL);
    expect(calledUrls(fetchMock)).not.toContain(METRICS_URL);
  });

  it("si falla el webhook de fundadores y Atlas, cae a pagos antes que a métricas", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url) === FOUNDER_URL || String(url) === ATLAS_URL) {
        return new Response(null, { status: 500 });
      }
      return new Response(null, { status: 204 });
    });

    const route = await sendDiscordWebhookEmbedWithRoute({
      category: "fundador",
      title: "Nuevo fundador",
      description: "Registro de prueba",
    });

    expect(route).toBe("payments");
    expect(calledUrls(fetchMock)).toEqual([FOUNDER_URL, ATLAS_URL, PAYMENTS_URL]);
    expect(calledUrls(fetchMock)).not.toContain(METRICS_URL);
  });

  it("métricas usan el webhook general", async () => {
    const route = await sendDiscordWebhookEmbedWithRoute({
      category: "metricas",
      title: "Telemetría",
      description: "Resumen diario",
    });

    expect(route).toBe("general");
    expect(calledUrls(fetchMock)[0]).toBe(METRICS_URL);
  });
});
