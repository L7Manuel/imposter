import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Trophy,
  ShieldAlert,
  LayoutGrid,
  User,
  RefreshCw,
  Share2,
  Check,
  Flame,
} from "lucide-react";
import { ConfettiCanvas } from "@/lib/confetti";
import { PARTY_PENALTIES } from "@/data/categories";
import { trackGameEvent } from "@/lib/telemetry";

export interface PhaseResultProps {
  roundWinner: "innocents" | "impostors" | "jester" | null;
  winReason: string;
  impostors: number[];
  jesterIndex: number | null;
  word: string;
  impostorWord: string;
  undercoverMode: boolean;
  playedCategory: string;
  scores: { innocents: number; impostors: number };
  category: string;
  getPlayerBadge: (idx: number) => { bg: string; text: string; border: string };
  getPlayerInitial: (idx: number) => string;
  getPlayerName: (idx: number) => string;
  soundEnabled: boolean;
  playPop: (sound: boolean) => void;
  startRound: () => void;
  setSetupStep: (step: 1 | 2 | 3) => void;
  setPhase: (phase: "setup" | "reveal" | "discuss" | "vote" | "result") => void;
  btnPrimary: string;
  btnGhost: string;
  /** Marcador de la Noche (lote viral): victorias por jugador de la sesión. */
  nightStats?:
    | Record<string, { innocents: number; impostors: number; jester: number; rounds: number }>
    | undefined;
  onResetNightStats?: () => void;
  /** Cantidad de jugadores de la mesa (para la tarjeta compartible). */
  playerCount?: number | undefined;
  /** Upsell post-victoria: se muestra solo a jugadores sin PRO. */
  showProUpsell?: boolean;
  onOpenPaywall?: () => void;
  onDismissUpsell?: () => void;
}

export function PhaseResult({
  roundWinner,
  winReason,
  impostors,
  jesterIndex,
  word,
  impostorWord,
  undercoverMode,
  playedCategory,
  scores,
  category,
  getPlayerBadge,
  getPlayerInitial,
  getPlayerName,
  soundEnabled,
  playPop,
  startRound,
  setSetupStep,
  setPhase,
  btnPrimary,
  btnGhost,
  nightStats,
  onResetNightStats,
  playerCount = 0,
  showProUpsell = false,
  onOpenPaywall,
  onDismissUpsell,
}: PhaseResultProps) {
  const [selectedPenalty, setSelectedPenalty] = useState<string | null>(null);
  const [isSpinningPenalty, setIsSpinningPenalty] = useState(false);
  const [copiedStory, setCopiedStory] = useState(false);
  const upsellTrackedRef = useRef(false);

  useEffect(() => {
    if (showProUpsell && !upsellTrackedRef.current) {
      upsellTrackedRef.current = true;
      void trackGameEvent({ type: "upsell_shown" });
    }
  }, [showProUpsell]);

  const handleSpinPenalty = () => {
    playPop(soundEnabled);
    setIsSpinningPenalty(true);
    let ticks = 0;
    const interval = setInterval(() => {
      const randomItem = PARTY_PENALTIES[Math.floor(Math.random() * PARTY_PENALTIES.length)]!;
      setSelectedPenalty(randomItem);
      ticks++;
      if (ticks >= 8) {
        clearInterval(interval);
        setIsSpinningPenalty(false);
      }
    }, 80);
  };

  const handleShareMatchSummary = async () => {
    playPop(soundEnabled);
    const impNames = impostors.map((i) => getPlayerName(i)).join(" y ");
    const outcomeText =
      roundWinner === "innocents"
        ? `¡Atrapamos a ${impNames} mintiendo en El Impostor!`
        : roundWinner === "jester"
          ? `¡${jesterIndex !== null ? getPlayerName(jesterIndex) : "El Bufón"} nos engañó a todos como Bufón!`
          : `¡${impNames} engañó a toda la mesa siendo el Impostor!`;
    const url =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://imposter.manu-07games.workers.dev";

    // Tarjeta de resultado compartible (canvas): cada ronda se vuelve publicidad.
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
          roundWinner === "impostors"
            ? "#ef4444"
            : roundWinner === "jester"
              ? "#a855f7"
              : "#fbbf24";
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
        ctx.fillText(`${playedCategory} · Mesa de ${playerCount} jugadores`, W / 2, 388);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "600 30px 'Space Grotesk', sans-serif";
        ctx.fillText(`Inocentes ${scores.innocents} — ${scores.impostors} Impostores`, W / 2, 446);
        ctx.fillStyle = "#fbbf24";
        ctx.font = "600 26px 'Space Grotesk', sans-serif";
        ctx.fillText("imposter.manu-07games.workers.dev", W / 2, 530);
        ctx.fillStyle = "#64748b";
        ctx.font = "400 18px 'Space Grotesk', sans-serif";
        ctx.fillText(
          "El juego de fiesta de engaño social — pásalo y caza al mentiroso",
          W / 2,
          566,
        );

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"),
        );
        if (blob) {
          const file = new File([blob], "imposter-resultado.png", { type: "image/png" });
          const nav = typeof navigator !== "undefined" ? navigator : undefined;
          if (nav && nav.canShare?.({ files: [file] })) {
            await nav.share({ files: [file], title: "Resultado — Imposter", text: outcomeText });
            setCopiedStory(true);
            setTimeout(() => setCopiedStory(false), 2400);
            return;
          }
          const dl = document.createElement("a");
          dl.href = URL.createObjectURL(blob);
          dl.download = "imposter-resultado.png";
          dl.click();
          URL.revokeObjectURL(dl.href);
          setCopiedStory(true);
          setTimeout(() => setCopiedStory(false), 2400);
          return;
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
        return;
      } catch {
        /* usuario canceló */
      }
    }
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedStory(true);
      setTimeout(() => setCopiedStory(false), 2400);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center animate-in fade-in zoom-in-95 duration-200 pb-6">
      <ConfettiCanvas winner={roundWinner} />

      {/* Winner Banner with Celebration / Siren Effects */}
      {roundWinner ? (
        <div
          className={`relative overflow-hidden rounded-3xl p-5 w-full max-w-xs border shadow-xl ${
            roundWinner === "innocents"
              ? "bg-primary/15 border-primary text-primary glow-primary"
              : roundWinner === "jester"
                ? "bg-purple-500/20 border-purple-400 text-purple-300 shadow-[0_0_30px_rgba(147,51,234,0.5)]"
                : "bg-destructive/20 border-destructive text-destructive glow-danger"
          }`}
        >
          <div className="mb-2 flex items-center justify-center gap-2">
            {roundWinner === "innocents" ? (
              <>
                <Sparkles size={20} className="text-primary animate-bounce" />
                <Trophy
                  size={28}
                  className="text-primary drop-shadow-[0_0_10px_rgba(234,179,8,0.8)]"
                />
                <Sparkles size={20} className="text-primary animate-bounce" />
              </>
            ) : roundWinner === "jester" ? (
              <Sparkles size={32} className="text-purple-300 animate-bounce" />
            ) : (
              <ShieldAlert size={28} className="text-destructive animate-pulse" />
            )}
          </div>
          <h2 className="font-display text-2xl tracking-wide">
            {roundWinner === "innocents"
              ? "¡VICTORIA INOCENTE!"
              : roundWinner === "jester"
                ? "¡VICTORIA DEL BUFÓN!"
                : "¡VICTORIA IMPOSTOR!"}
          </h2>
          <p className="text-xs text-foreground/90 mt-1.5 leading-relaxed">{winReason}</p>
        </div>
      ) : (
        <div>
          <h2 className="font-display text-2xl text-foreground tracking-wide">Fin de la Ronda</h2>
        </div>
      )}

      {/* Impostores Revelados */}
      <div className="w-full max-w-xs rounded-3xl bg-destructive p-5 text-destructive-foreground glow-danger shadow-xl">
        <span className="text-xs uppercase tracking-widest opacity-80 font-bold">
          {undercoverMode
            ? impostors.length > 1
              ? "Los infiltrados engañados eran"
              : "El infiltrado engañado era"
            : impostors.length > 1
              ? "Los impostores eran"
              : "El impostor era"}
        </span>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {impostors.map((i) => {
            const badge = getPlayerBadge(i);
            return (
              <div
                key={i}
                className="flex items-center gap-2 rounded-xl bg-black/30 px-3 py-1.5 border border-white/10"
              >
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded font-bold text-xs ${badge.bg} ${badge.text}`}
                >
                  {getPlayerInitial(i)}
                </div>
                <span className="font-display text-xl">{getPlayerName(i)}</span>
              </div>
            );
          })}
        </div>
        {jesterIndex !== null && (
          <div className="mt-3 pt-2.5 border-t border-white/15 text-xs">
            <span className="opacity-85">El Bufón era: </span>
            <strong className="font-display tracking-wide">{getPlayerName(jesterIndex)}</strong>
          </div>
        )}
      </div>

      {/* Palabra Secreta (y Palabra Gemela si estaba en modo Infiltrado) */}
      <div className="w-full max-w-xs rounded-3xl glass-panel p-4 shadow-xl">
        {undercoverMode && impostorWord ? (
          <>
            <p className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
              Palabras de la ronda
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex min-h-20 min-w-0 flex-col justify-center rounded-2xl border border-primary/25 bg-primary/10 px-2.5 py-3">
                <span className="mb-1 block text-[10px] uppercase tracking-wider text-primary/90 font-bold">
                  Inocentes
                </span>
                <span className="font-display text-xl leading-tight text-primary break-words [overflow-wrap:anywhere]">
                  {word}
                </span>
              </div>
              <div className="flex min-h-20 min-w-0 flex-col justify-center rounded-2xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-3">
                <span className="mb-1 block text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                  Infiltrado
                </span>
                <span className="font-display text-xl leading-tight text-amber-300 break-words [overflow-wrap:anywhere]">
                  {impostorWord}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-primary/20 bg-primary/10 px-3 py-4">
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold">
              La palabra secreta era
            </p>
            <p className="font-display text-2xl text-primary my-1 leading-tight drop-shadow-md break-words [overflow-wrap:anywhere]">
              {word}
            </p>
          </div>
        )}
        <p className="mt-2 border-t border-white/10 pt-2 text-xs text-muted-foreground">
          Categoría: <span className="font-semibold text-foreground">{playedCategory}</span>
        </p>
      </div>

      {/* Ruleta de Penitencia / Reto del Perdedor (Motor Viral) */}
      <div className="w-full max-w-xs rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent p-4 text-left shadow-xl space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-amber-300">
            <Flame size={15} />
            <span className="font-display text-sm tracking-wider">PENITENCIA DE FIESTA</span>
          </div>
          <button
            type="button"
            disabled={isSpinningPenalty}
            onClick={handleSpinPenalty}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 shadow transition hover:brightness-110 active:scale-95 cursor-pointer"
          >
            <RefreshCw size={12} className={isSpinningPenalty ? "animate-spin" : ""} />
            <span>{selectedPenalty ? "Otro Reto" : "Girar Reto"}</span>
          </button>
        </div>
        <p className="text-xs text-foreground/95 leading-relaxed">
          {selectedPenalty ||
            "¿Alguien perdió la ronda? Gira la ruleta para asignarle un reto social o penitencia antes de la siguiente partida."}
        </p>
      </div>

      {/* Marcador Actual + Compartir Crónica */}
      <div className="flex items-center justify-between gap-2 w-full max-w-xs">
        <div className="flex flex-1 items-center justify-around rounded-2xl glass-panel py-2.5 px-3 shadow-xl text-sm">
          <div>
            <span className="text-[10px] text-muted-foreground block font-medium">Inocentes</span>
            <span className="font-display text-xl text-primary">{scores.innocents}</span>
          </div>
          <span className="text-muted-foreground/60 text-sm font-bold">vs</span>
          <div>
            <span className="text-[10px] text-muted-foreground block font-medium">Impostores</span>
            <span className="font-display text-xl text-destructive">{scores.impostors}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShareMatchSummary}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-accent/15 hover:bg-accent/25 border border-accent/40 px-4 py-2.5 text-accent transition active:scale-95 cursor-pointer shrink-0"
        >
          {copiedStory ? <Check size={16} /> : <Share2 size={16} />}
          <span className="text-[10px] font-bold">{copiedStory ? "¡Copiado!" : "Compartir"}</span>
        </button>
      </div>

      {/* MARCADOR DE LA NOCHE (lote viral) */}
      {nightStats && Object.keys(nightStats).length > 0 && (
        <div className="w-full max-w-xs rounded-2xl glass-panel glass-noise border-premium p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="font-display text-sm text-amber-300 flex items-center gap-1.5">
              <Trophy size={15} /> Marcador de la Noche
            </h4>
            {onResetNightStats && (
              <button
                type="button"
                onClick={() => {
                  playPop(soundEnabled);
                  onResetNightStats();
                }}
                title="Empezar una noche nueva (borrar el marcador)"
                className="rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 px-2 py-1 text-[10px] font-bold text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                Nueva noche
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            {Object.entries(nightStats)
              .sort(
                (a, b) =>
                  b[1].impostors +
                  b[1].innocents +
                  b[1].jester -
                  (a[1].impostors + a[1].innocents + a[1].jester),
              )
              .slice(0, 5)
              .map(([name, st], rank) => {
                const wins = st.impostors + st.innocents + st.jester;
                return (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={
                          rank === 0 ? "text-amber-300 font-bold" : "text-muted-foreground"
                        }
                      >
                        {rank === 0 ? "👑" : `#${rank + 1}`}
                      </span>
                      <span className="truncate font-semibold text-foreground">{name}</span>
                      {rank === 0 && (
                        <span className="text-[9px] font-bold text-amber-300">MVP</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-foreground font-medium">
                      {wins} {wins === 1 ? "victoria" : "victorias"} · {st.rounds} ronda
                      {st.rounds === 1 ? "" : "s"}
                    </span>
                  </div>
                );
              })}
          </div>
          <p className="mt-2 text-[10px] text-muted-foreground leading-snug">
            El marcador suma todas las rondas de la noche en este teléfono. Desafía a la mesa:
            ¿quién llega a 5 victorias como Impostor?
          </p>
        </div>
      )}

      {/* Upsell post-victoria (solo no-PRO, discreto) */}
      {showProUpsell && onOpenPaywall && (
        <div className="w-full max-w-xs rounded-3xl border-2 border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-slate-950/40 to-transparent p-4 text-left shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-sm tracking-wide text-amber-200">
                ¿Les gustó la partida?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-100/90">
                Desbloqueá el <span className="font-semibold text-amber-200">Party Pass PRO</span>:
                más categorías, modos y salas grandes para la próxima ronda.
              </p>
            </div>
            {onDismissUpsell && (
              <button
                type="button"
                onClick={() => {
                  playPop(soundEnabled);
                  void trackGameEvent({ type: "upsell_dismissed" });
                  onDismissUpsell();
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200/80 transition hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Cerrar sugerencia"
              >
                Ahora no
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              playPop(soundEnabled);
              void trackGameEvent({ type: "upsell_clicked", planId: "party_pass" });
              onOpenPaywall();
            }}
            className="mt-3 w-full rounded-xl bg-amber-400 px-3 py-2.5 text-xs font-extrabold text-slate-950 shadow transition hover:brightness-110 active:scale-95 cursor-pointer"
          >
            Ver Party Pass
          </button>
        </div>
      )}

      {/* Next Actions */}
      <div className="flex w-full max-w-xs flex-col gap-2.5">
        <button className={`${btnPrimary} w-full py-3.5`} onClick={startRound}>
          Otra ronda ({category === "Aleatoria" ? "Aleatoria" : category})
        </button>
        <div className="flex w-full gap-2">
          <button
            className={`${btnGhost} flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5`}
            onClick={() => {
              playPop(soundEnabled);
              setSetupStep(3);
              setPhase("setup");
            }}
          >
            <LayoutGrid size={14} /> Cambiar Tema
          </button>
          <button
            className={`${btnGhost} flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5`}
            onClick={() => {
              playPop(soundEnabled);
              setSetupStep(1);
              setPhase("setup");
            }}
          >
            <User size={14} /> Jugadores
          </button>
        </div>
      </div>
    </section>
  );
}
