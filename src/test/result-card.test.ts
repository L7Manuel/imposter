// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { shareResultCard } from "@/lib/result-card";

const sample = {
  roundWinner: "innocents" as const,
  outcomeText: "Los inocentes ganaron la ronda.",
  word: "Pizza",
  impostorWord: "Hamburguesa",
  undercoverMode: true,
  playedCategory: "Comida",
  playerCount: 6,
  scores: { innocents: 2, impostors: 1 },
};

describe("result-card: compartir/descargar/copiar", () => {
  const originalNavigator = globalThis.navigator;
  const originalDocument = globalThis.document;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
    Object.defineProperty(globalThis, "document", { value: originalDocument, configurable: true });
  });

  it("comparte archivo cuando el navegador soporta share de archivos", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    const toBlob = vi.fn((cb: (b: Blob | null) => void) =>
      cb(new Blob(["img"], { type: "image/png" })),
    );
    const ctx = {
      fillRect: vi.fn(),
      fillText: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      font: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      textAlign: "",
    };

    Object.defineProperty(globalThis, "document", {
      value: {
        fonts: { load: vi.fn().mockResolvedValue([]) },
        createElement: vi.fn(() => ({ width: 0, height: 0, getContext: () => ctx, toBlob })),
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { canShare, share },
      configurable: true,
    });

    const res = await shareResultCard(sample);
    expect(res).toBe("shared");
    expect(share).toHaveBeenCalledOnce();
  });

  it("cae a texto+portapapeles cuando no hay canvas/share de archivos", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, "document", {
      value: { createElement: vi.fn(() => ({ getContext: () => null })) },
      configurable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { clipboard: { writeText } },
      configurable: true,
    });

    const res = await shareResultCard(sample);
    expect(res).toBe("copied");
    expect(writeText).toHaveBeenCalledOnce();
    const text = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(text).toContain("Pizza");
    expect(text).toContain("Comida");
  });
});
