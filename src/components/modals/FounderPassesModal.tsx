import React from "react";
import { Crown, X, Copy, Send, Share2, Download } from "lucide-react";

export interface FounderPassesModalProps {
  isOpen: boolean;
  onClose: () => void;
  founderNumber: number | null;
  /** Los códigos completos los emite el servidor (getFounderGuestPassesServerFn). */
  founderGuestPasses: { passIndex: number; code?: string; redeemedAt: number | null }[];
  /** Nombre del fundador para la carta de membresía. */
  playerName?: string | undefined;
}

/**
 * Renderiza la Carta de Membresía Dorada del Fundador en un canvas
 * (1000×580) lista para compartir como imagen por WhatsApp o redes.
 */
async function drawMembershipCard(
  canvas: HTMLCanvasElement,
  opts: { founderNumber: number; founderCode: string; playerName?: string | undefined },
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = 1000;
  const H = 580;
  canvas.width = W;
  canvas.height = H;

  // Cargar las fuentes de marca antes de dibujar (fallback elegante si falla).
  try {
    await Promise.all([
      document.fonts.load("64px Bungee"),
      document.fonts.load("600 30px 'Space Grotesk'"),
    ]);
  } catch {
    /* seguimos con fuentes del sistema */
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

  // Fondo oscuro con degradado profundo.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1020");
  bg.addColorStop(0.55, "#111a2e");
  bg.addColorStop(1, "#0b1020");
  ctx.fillStyle = bg;
  roundRect(0, 0, W, H, 44);
  ctx.fill();

  // Resplandor radial ámbar superior.
  const glow = ctx.createRadialGradient(W / 2, -80, 40, W / 2, -80, 520);
  glow.addColorStop(0, "rgba(234, 179, 8, 0.30)");
  glow.addColorStop(1, "rgba(234, 179, 8, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Marco dorado degradado (doble trazo).
  const gold = ctx.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, "#fbbf24");
  gold.addColorStop(0.5, "#fde68a");
  gold.addColorStop(1, "#f59e0b");
  ctx.strokeStyle = gold;
  ctx.lineWidth = 6;
  roundRect(14, 14, W - 28, H - 28, 34);
  ctx.stroke();
  ctx.strokeStyle = "rgba(253, 230, 138, 0.35)";
  ctx.lineWidth = 2;
  roundRect(26, 26, W - 52, H - 52, 28);
  ctx.stroke();

  // Brillo diagonal sutil.
  ctx.save();
  roundRect(26, 26, W - 52, H - 52, 28);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, 0, W, H);
  shine.addColorStop(0.25, "rgba(255,255,255,0)");
  shine.addColorStop(0.45, "rgba(255,240,180,0.10)");
  shine.addColorStop(0.55, "rgba(255,255,255,0.05)");
  shine.addColorStop(0.75, "rgba(255,255,255,0)");
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Marca: 👑 IMPOSTER
  ctx.textAlign = "center";
  ctx.fillStyle = "#fde68a";
  ctx.font = "600 26px 'Space Grotesk', sans-serif";
  ctx.fillText("👑", W / 2, 92);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "64px Bungee, sans-serif";
  ctx.fillText("IMPOSTER", W / 2, 158);

  // Título del membresía.
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "600 26px 'Space Grotesk', sans-serif";
  const memberTitle = "MIEMBRO FUNDADOR VITALICIO";
  ctx.fillText(memberTitle, W / 2, 212);

  // Número grande del fundador.
  const numStr = String(opts.founderNumber).padStart(4, "0");
  const numText = `FUNDADOR #${numStr}`;
  ctx.fillStyle = "#fde68a";
  ctx.font = "52px Bungee, sans-serif";
  ctx.fillText(numText, W / 2, 292);

  // Código oficial firmado.
  ctx.fillStyle = "#fcd34d";
  ctx.font = "600 34px 'Space Grotesk', sans-serif";
  ctx.fillText(opts.founderCode, W / 2, 348);

  // Nombre del fundador (si se conoce).
  if (opts.playerName && opts.playerName.trim()) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 24px 'Space Grotesk', sans-serif";
    ctx.fillText(`A nombre de: ${opts.playerName.trim().slice(0, 24)}`, W / 2, 392);
  }

  // Divisor con rombos.
  ctx.strokeStyle = "rgba(253, 230, 138, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(120, 424);
  ctx.lineTo(W - 120, 424);
  ctx.stroke();

  // Beneficios + URL.
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 24px 'Space Grotesk', sans-serif";
  ctx.fillText("Acceso de por vida · 5 Pases de Invitado incluidos", W / 2, 464);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "600 26px 'Space Grotesk', sans-serif";
  ctx.fillText("imposter.manu-07games.workers.dev", W / 2, 516);
  ctx.fillStyle = "#64748b";
  ctx.font = "400 18px 'Space Grotesk', sans-serif";
  ctx.fillText(
    "El juego de fiesta de engaño social — pasa el teléfono y caza al mentiroso",
    W / 2,
    550,
  );
}

export function FounderPassesModal({
  isOpen,
  onClose,
  founderNumber,
  founderGuestPasses,
  playerName,
}: FounderPassesModalProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [cardReady, setCardReady] = React.useState(false);
  const [cardFeedback, setCardFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen || founderNumber === null) return;
    setCardReady(false);
    const code =
      typeof window !== "undefined" ? localStorage.getItem("impostor-founder-code") || "" : "";
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      drawMembershipCard(canvas, { founderNumber, founderCode: code, playerName })
        .then(() => setCardReady(true))
        .catch(() => setCardReady(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [isOpen, founderNumber, playerName]);

  const shareCard = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !cardReady) return;
    const numStr = String(founderNumber ?? 0).padStart(4, "0");
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("canvas vacío");
      const file = new File([blob], `imposter-fundador-${numStr}.png`, {
        type: "image/png",
      });
      const shareText =
        `👑 Soy Miembro Fundador #${numStr} de Imposter, el juego de fiesta de engaño social. ` +
        `Acceso de por vida y 5 pases para regalar: https://imposter.manu-07games.workers.dev`;
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      if (nav && nav.canShare?.({ files: [file] })) {
        await nav.share({
          files: [file],
          title: "Mi Membresía Fundador — Imposter",
          text: shareText,
        });
        setCardFeedback("¡Carta compartida!");
      } else {
        // Fallback: descargar la imagen.
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
        setCardFeedback("¡Carta descargada! Compártela donde quieras.");
      }
    } catch {
      setCardFeedback("No se pudo generar la imagen. Intenta de nuevo.");
    }
    setTimeout(() => setCardFeedback(null), 3200);
  };

  if (!isOpen || founderNumber === null) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 sm:backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="flex max-h-[92vh] w-full max-w-sm flex-col rounded-3xl glass-panel glass-noise border border-amber-500/40 p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Crown size={20} className="text-amber-400" />
            <h3 className="font-display text-base text-amber-300">TUS 5 PASES DE INVITACIÓN</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg bg-white/10 text-muted-foreground hover:text-white transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Carta de Membresía Dorada (compartible como imagen) */}
        <div className="mt-3 rounded-2xl border border-amber-400/40 overflow-hidden bg-black/30">
          <canvas
            ref={canvasRef}
            className="block w-full h-auto"
            aria-label="Carta de Membresía Fundador"
          />
          <div className="p-2.5 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Tu Carta de Membresía
            </span>
            <button
              type="button"
              onClick={() => {
                void shareCard();
              }}
              disabled={!cardReady}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:brightness-110 active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <Share2 size={13} />
              Compartir
              <Download size={12} />
            </button>
          </div>
          {cardFeedback && (
            <p className="px-2.5 pb-2 text-[10px] font-bold text-emerald-400 text-center animate-in fade-in">
              {cardFeedback}
            </p>
          )}
        </div>

        <p className="text-xs text-muted-foreground my-3">
          Como Miembro Fundador Vitalicio, tienes 5 Pases Fiesta de 24h para regalar o revender a
          tus amigos:
        </p>

        <div className="flex flex-col gap-2 my-2 overflow-y-auto max-h-[38vh]">
          {[1, 2, 3, 4, 5].map((idx) => {
            const passData = founderGuestPasses.find((p) => p.passIndex === idx);
            const passCode = passData?.code ?? "••••••••";
            const isUsed = passData ? passData.redeemedAt !== null : false;

            const shareText =
              "¡Hola! 🎁 Te regalo este Pase Fiesta Oficial de 24 Horas para Imposter.\n\n🔑 Código: " +
              passCode +
              "\n📲 Entra a jugar: https://imposter.manu-07games.workers.dev\n\nPasos: Abre el enlace, pulsa la corona y canjea tu código para jugar gratis todo el día.";
            const whatsappUrl = "https://wa.me/?text=" + encodeURIComponent(shareText);

            return (
              <div
                key={idx}
                className="ticket-pass flex items-stretch rounded-xl bg-white/5 border border-white/10 text-xs"
              >
                <div className="flex flex-col justify-center pl-3 pr-2 py-2.5 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-muted-foreground">Pase #{idx}:</span>
                    <span className="font-mono font-bold text-foreground">{passCode}</span>
                  </div>
                  <span
                    className={
                      "block text-[10px] font-medium mt-0.5 " +
                      (isUsed ? "text-emerald-400" : "text-amber-400")
                    }
                  >
                    {isUsed ? "Canjeado" : "Disponible"}
                  </span>
                </div>
                <div className="ticket-divider flex items-center gap-1 px-2.5">
                  <button
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        navigator.clipboard.writeText(passCode);
                      }
                    }}
                    title="Copiar Código"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-white transition cursor-pointer"
                  >
                    <Copy size={13} />
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Compartir por WhatsApp"
                    className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 border border-emerald-500/30 transition"
                  >
                    <Send size={13} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="w-full mt-3 rounded-xl bg-white/10 hover:bg-white/15 py-2.5 text-xs font-semibold text-foreground transition cursor-pointer"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
