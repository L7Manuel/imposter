import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Mic, MicOff, PhoneOff, Radio, Volume2 } from "lucide-react";
import type { VoiceChatController } from "@/lib/use-voice-chat";

export interface VoiceChatBarProps {
  playerId: string;
  players: Array<{ id: string; name: string }>;
  voiceParticipantIds: string[];
  mutedIds: string[];
  voice: VoiceChatController;
}

/**
 * Barra compacta de voz para la Sala Online. Se muestra en todas las fases y
 * mantiene el micrófono a un toque, con nombres de quién está conectado.
 */
export function VoiceChatBar({
  playerId,
  players,
  voiceParticipantIds,
  mutedIds,
  voice,
}: VoiceChatBarProps) {
  const [needsSoundTap, setNeedsSoundTap] = useState(false);

  useEffect(() => {
    if (!voice.joined) setNeedsSoundTap(false);
  }, [voice.joined]);

  const participantIds = Array.from(
    new Set([...(voice.joined ? [playerId] : []), ...voiceParticipantIds]),
  );

  const nameOf = (id: string) => {
    const found = players.find((player) => player.id === id);
    if (!found) return "Jugador";
    return found.id === playerId ? `${found.name} (tú)` : found.name;
  };

  const unlockSound = () => {
    if (typeof document === "undefined") return;
    document.querySelectorAll<HTMLAudioElement>("audio[data-voice-audio]").forEach((element) => {
      void element.play().catch(() => undefined);
    });
    setNeedsSoundTap(false);
  };

  return (
    <div className="space-y-2">
      {voice.remoteStreams.map(({ playerId: remoteId, stream }) => (
        <audio
          key={remoteId}
          data-voice-audio
          autoPlay
          playsInline
          className="hidden"
          ref={(element) => {
            if (!element) return;
            if (element.srcObject !== stream) {
              element.srcObject = stream;
            }
            void element.play().catch(() => setNeedsSoundTap(true));
          }}
        />
      ))}

      {!voice.joined ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.07] px-3 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-200">
            <Radio size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-emerald-100">Chat de voz</p>
            <p className="text-[11px] leading-snug text-slate-300">
              Habla con el grupo mientras debaten. El audio no se graba.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void voice.join()}
            disabled={voice.status === "connecting"}
            className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 text-[11px] font-extrabold text-emerald-950 transition hover:bg-emerald-300 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {voice.status === "connecting" ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Mic size={13} />
            )}
            {voice.status === "connecting" ? "Conectando" : "Unirme"}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-emerald-100">
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400" />
              <span className="truncate">En voz ({participantIds.length})</span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={voice.toggleMute}
                className={`flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                  voice.muted
                    ? "border-rose-400/50 bg-rose-500/20 text-rose-100"
                    : "border-white/25 bg-white/15 text-white hover:bg-white/25"
                }`}
                aria-pressed={voice.muted}
              >
                {voice.muted ? <MicOff size={13} /> : <Mic size={13} />}
                {voice.muted ? "Activar" : "Silenciar"}
              </button>
              <button
                type="button"
                onClick={() => void voice.leave()}
                className="flex min-h-9 items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/25 active:scale-95 cursor-pointer"
              >
                <PhoneOff size={13} />
                Salir
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {participantIds.map((id) => {
              const isMuted = mutedIds.includes(id) || (id === playerId && voice.muted);
              const isSpeaking = !isMuted && voice.speakingIds.includes(id);
              return (
                <span
                  key={id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                    isSpeaking
                      ? "border-emerald-300 bg-emerald-400/30 text-emerald-50 ring-2 ring-emerald-300/60"
                      : isMuted
                        ? "border-white/15 bg-white/5 text-slate-300"
                        : "border-emerald-400/30 bg-emerald-500/15 text-emerald-100"
                  }`}
                >
                  {isMuted ? (
                    <MicOff size={10} />
                  ) : isSpeaking ? (
                    <Volume2 size={10} />
                  ) : (
                    <Mic size={10} />
                  )}
                  {nameOf(id)}
                </span>
              );
            })}
          </div>

          <p className="mt-1.5 text-[10px] leading-snug text-slate-300">
            El audio viaja directo entre teléfonos y no se guarda. Usa audífonos para evitar eco.
          </p>
        </div>
      )}

      {needsSoundTap && voice.joined ? (
        <button
          type="button"
          onClick={unlockSound}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-100 transition hover:bg-amber-500/25 cursor-pointer"
        >
          <Volume2 size={13} /> Toca para activar el sonido de la voz
        </button>
      ) : null}

      {voice.error ? (
        <p className="flex items-start gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-[11px] font-medium leading-snug text-rose-100">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          {voice.error}
        </p>
      ) : null}
    </div>
  );
}
