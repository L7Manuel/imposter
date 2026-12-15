/**
 * Tarjeta de resultado compartible (canvas) reutilizable por el modo
 * presencial y la Sala Online: cada ronda se vuelve publicidad.
 *
 * Estrategia de entrega: imagen PNG por el share nativo → descarga →
 * texto por share nativo → portapapeles.
 */

export interface ResultCardData {
  roundWinner: "innocents" | "impostors" | "jester" | null;
  /** Frase ya redactada del resultado (con nombres reales). */
  outcomeText: string;
  word: string;
  impostorWord?: string;
  undercoverMode?: boolean;
  playedCategory: string;
  playerCount: number;
  scores: { innocents: number; impostors: number };
}

export type ResultShareStatus = "shared" | "downloaded" | "copied" | "cancelled";

export async function shareResultCard(data: ResultCardData): Promise<ResultShareStatus> {
  const { roundWinner, outcomeText, word, impostorWord, undercoverMode, playedCategory } = data;
  const url =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://imposter.manu-07games.workers.dev";

  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const W = 1000;
      const H = 620;
      canvas.width = W;
      canvas.height = H;
      try {
        await Promise.all([
          document.fonts.load("64px Bungee"),
          document.fonts.load("600 30px 'Space Grotesk'"),
        ]);
      } catch {
        /* fuentes del sistema */
      }
      const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#0b1020");
      bg.addColorStop(0.6, "#131d33");
      bg.addColorStop(1, "#0b1020");
      ctx.fillStyle = bg;
      roundRect(0, 0, W, H, 44);
      ctx.fill();
      const accent =
        roundWinner === "impostors" ? "#ef4444" : roundWinner === "jester" ? "#a855f7" : "#fbbf24";
      const glow = ctx.createRadialGradient(W / 2, -60, 40, W / 2, -60, 500);
      glow.addColorStop(0, accent + "55");
      glow.addColorStop(1, accent + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      roundRect(14, 14, W - 28, H - 28, 34);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = accent;
      ctx.font = "48px Bungee, sans-serif";
      const banner =
        roundWinner === "innocents"
          ? "GANAN LOS INOCENTES"
          : roundWinner === "impostors"
            ? "GANAN LOS IMPOSTORES"
            : "¡EL BUFÓN GANA!";
      ctx.fillText(banner, W / 2, 120);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 26px 'Space Grotesk', sans-serif";
      const outcomeWrapped = [];
      let line = "";
      for (const wordX of outcomeText.split(" ")) {
        if ((line + " " + wordX).length > 44) {
          outcomeWrapped.push(line.trim());
          line = wordX;
        } else line += " " + wordX;
      }
      if (line.trim()) outcomeWrapped.push(line.trim());
      outcomeWrapped.slice(0, 3).forEach((l, i) => ctx.fillText(l, W / 2, 180 + i * 38));
      ctx.fillStyle = "#fbbf24";
      ctx.font = "34px Bungee, sans-serif";
      const wordShown = undercoverMode && impostorWord ? `${word} / ${impostorWord}` : word;
      ctx.fillText(wordShown.slice(0, 34), W / 2, 340);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 24px 'Space Grotesk', sans-serif";
      ctx.fillText(`${playedCategory} · Mesa de ${data.playerCount} jugadores`, W / 2, 388);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 30px 'Space Grotesk', sans-serif";
      ctx.fillText(
        `Inocentes ${data.scores.innocents} — ${data.scores.impostors} Impostores`,
        W / 2,
        446,
      );
      ctx.fillStyle = "#fbbf24";
      ctx.font = "600 26px 'Space Grotesk', sans-serif";
      ctx.fillText("imposter.manu-07games.workers.dev", W / 2, 530);
      ctx.fillStyle = "#64748b";
      ctx.font = "400 18px 'Space Grotesk', sans-serif";
      ctx.fillText("El juego de fiesta de engaño social — pásalo y caza al mentiroso", W / 2, 566);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        const file = new File([blob], "imposter-resultado.png", { type: "image/png" });
        const nav = typeof navigator !== "undefined" ? navigator : undefined;
        if (nav && nav.canShare?.({ files: [file] })) {
          await nav.share({ files: [file], title: "Resultado — Imposter", text: outcomeText });
          return "shared";
        }
        const dl = document.createElement("a");
        dl.href = URL.createObjectURL(blob);
        dl.download = "imposter-resultado.png";
        dl.click();
        URL.revokeObjectURL(dl.href);
        return "downloaded";
      }
    }
  } catch {
    /* fallback: compartir como texto */
  }

  const wordSummary =
    undercoverMode && impostorWord
      ? `Palabra Inocente: "${word}" vs Infiltrado: "${impostorWord}" (${playedCategory}).`
      : `La palabra secreta era "${word}" (${playedCategory}).`;
  const fullText = `${outcomeText} ${wordSummary} Juega gratis con tus amigos en: ${url}`;

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: "Resultado de nuestra partida en El Impostor",
        text: fullText,
        url,
      });
      return "shared";
    } catch {
      /* usuario canceló */
    }
  }
  try {
    await navigator.clipboard.writeText(fullText);
    return "copied";
  } catch {
    return "cancelled";
  }
}
