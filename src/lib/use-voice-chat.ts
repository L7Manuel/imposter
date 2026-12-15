import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Peer from "peerjs";
import type { MediaConnection } from "peerjs";

/**
 * Chat de voz P2P para la Sala Online.
 *
 * - El audio viaja directo entre teléfonos con WebRTC (DTLS-SRTP); el servidor
 *   solo sincroniza quién tiene el micrófono abierto.
 * - PeerJS se usa únicamente para el intercambio de señales (offer/answer/ICE).
 * - La malla se inicia desde el jugador con el id lexicográficamente menor para
 *   evitar llamadas duplicadas; el resto contesta.
 */

const PEER_CONFIG = {
  debug: 0 as const,
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      {
        urls: "turn:openrelay.metered.ca:80",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
      {
        urls: "turn:openrelay.metered.ca:443",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
      {
        urls: "turns:openrelay.metered.ca:443",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
    ],
  },
};

export type VoiceStatus = "idle" | "connecting" | "connected" | "error";

/** Máximo de reintentos de reconexión antes de rendirse y pedir re-unirse. */
const MAX_RECONNECT_ATTEMPTS = 4;

export interface UseVoiceChatOptions {
  roomCode: string | null;
  playerId: string;
  participants: string[];
  onPresenceChange: (joined: boolean, muted: boolean) => Promise<unknown> | void;
}

export interface VoiceChatController {
  status: VoiceStatus;
  joined: boolean;
  muted: boolean;
  error: string;
  /** Ids de jugadores hablando ahora mismo (nivel de micrófono sobre el umbral). */
  speakingIds: string[];
  remoteStreams: Array<{ playerId: string; stream: MediaStream }>;
  join: () => Promise<void>;
  leave: () => Promise<void>;
  toggleMute: () => void;
}

function peerIdFor(roomCode: string, playerId: string): string {
  const safeRoom = roomCode.toLowerCase().replace(/[^a-z0-9]/g, "");
  const safePlayer = playerId.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `imp-${safeRoom}-${safePlayer}`.slice(0, 60);
}

function friendlyMicError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Permiso de micrófono denegado. Actívalo en los ajustes del navegador.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No se encontró un micrófono en este dispositivo.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "El micrófono está ocupado por otra aplicación.";
  }
  return "No se pudo activar el micrófono. Revisa los permisos e intenta de nuevo.";
}

export function useVoiceChat({
  roomCode,
  playerId,
  participants,
  onPresenceChange,
}: UseVoiceChatOptions): VoiceChatController {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [speakingIds, setSpeakingIds] = useState<string[]>([]);

  const peerRef = useRef<Peer | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callsRef = useRef<Map<string, MediaConnection>>(new Map());
  const joinedRef = useRef(false);
  const joiningRef = useRef(false);
  const mutedRef = useRef(false);
  const participantsRef = useRef(participants);
  const presenceCbRef = useRef(onPresenceChange);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  /**
   * Reconexión con backoff exponencial (1s, 2s, 4s, 8s) reutilizando el Peer y
   * el MediaStream existentes: nunca se vuelve a pedir permiso de micrófono.
   */
  const scheduleReconnect = useCallback((peer: Peer) => {
    if (peerRef.current !== peer || peer.destroyed) return;
    if (reconnectTimerRef.current !== null) return;
    if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
      setError(
        "No se pudo reconectar la voz tras varios intentos. Revisa tu internet y vuelve a unirte.",
      );
      setStatus("error");
      // Se libera el micrófono para no dejar el indicador de grabación encendido.
      try {
        peer.destroy();
      } catch {
        /* ya destruido */
      }
      if (peerRef.current === peer) peerRef.current = null;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      if (joinedRef.current) {
        joinedRef.current = false;
        try {
          void presenceCbRef.current(false, false);
        } catch {
          /* sin conexión */
        }
      }
      return;
    }
    const attempt = reconnectAttemptsRef.current;
    reconnectAttemptsRef.current = attempt + 1;
    const delay = Math.min(15000, 1000 * 2 ** attempt);
    setStatus("connecting");
    setError(
      attempt === 0
        ? "Se perdió la conexión de voz. Reconectando…"
        : `Reconectando la voz (intento ${attempt + 1} de ${MAX_RECONNECT_ATTEMPTS})…`,
    );
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      if (peerRef.current !== peer || peer.destroyed) return;
      try {
        if (peer.disconnected) {
          peer.reconnect();
        } else if (!peer.open) {
          scheduleReconnect(peer);
        }
      } catch {
        scheduleReconnect(peer);
      }
    }, delay);
  }, []);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  // ---------------------------------------------------------------------------
  // Indicador de "quién habla": analiza el nivel del micrófono local y de cada
  // stream remoto (Web Audio), sin subir audio a ningún sitio.
  // ---------------------------------------------------------------------------
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analysersRef = useRef<
    Map<
      string,
      { source: MediaStreamAudioSourceNode; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }
    >
  >(new Map());
  const speakingTimerRef = useRef<number | null>(null);
  const lastLoudAtRef = useRef<Map<string, number>>(new Map());

  const attachAnalyser = useCallback((id: string, stream: MediaStream) => {
    if (analysersRef.current.has(id)) return;
    if (typeof window === "undefined") return;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") void ctx.resume();
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analysersRef.current.set(id, {
        source,
        analyser,
        data: new Uint8Array(analyser.frequencyBinCount),
      });
    } catch {
      /* el stream no tiene pista de audio */
    }
  }, []);

  const detachAnalyser = useCallback((id: string) => {
    const entry = analysersRef.current.get(id);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {
        /* ya desconectado */
      }
      analysersRef.current.delete(id);
    }
    lastLoudAtRef.current.delete(id);
  }, []);

  const startSpeakingLoop = useCallback(() => {
    if (speakingTimerRef.current !== null || typeof window === "undefined") return;
    speakingTimerRef.current = window.setInterval(() => {
      const now = Date.now();
      for (const [id, entry] of analysersRef.current) {
        if (id === playerId && mutedRef.current) continue;
        entry.analyser.getByteTimeDomainData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i += 1) {
          const v = (entry.data[i] ?? 128) - 128;
          sum += v * v;
        }
        if (Math.sqrt(sum / entry.data.length) > 7) lastLoudAtRef.current.set(id, now);
      }
      const speaking = [...analysersRef.current.keys()]
        .filter((id) => now - (lastLoudAtRef.current.get(id) ?? 0) < 700)
        .sort();
      setSpeakingIds((prev) =>
        prev.length === speaking.length && prev.every((id, i) => id === speaking[i])
          ? prev
          : speaking,
      );
    }, 350);
  }, [playerId]);

  const stopSpeakingLoop = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearInterval(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    lastLoudAtRef.current.clear();
    setSpeakingIds([]);
  }, []);

  useEffect(() => {
    presenceCbRef.current = onPresenceChange;
  }, [onPresenceChange]);

  const dropRemote = useCallback(
    (remoteId: string) => {
      const call = callsRef.current.get(remoteId);
      callsRef.current.delete(remoteId);
      detachAnalyser(remoteId);
      if (call) {
        try {
          call.close();
        } catch {
          /* ya cerrada */
        }
      }
      setRemoteStreams((previous) => {
        if (!(remoteId in previous)) return previous;
        const next = { ...previous };
        delete next[remoteId];
        return next;
      });
    },
    [detachAnalyser],
  );

  const bindCall = useCallback(
    (call: MediaConnection, remotePlayerId: string) => {
      if (!remotePlayerId) {
        try {
          call.close();
        } catch {
          /* ya cerrada */
        }
        return;
      }
      const existing = callsRef.current.get(remotePlayerId);
      if (existing && existing !== call) {
        try {
          call.close();
        } catch {
          /* ya cerrada */
        }
        return;
      }
      callsRef.current.set(remotePlayerId, call);
      call.on("stream", (stream) => {
        attachAnalyser(remotePlayerId, stream);
        setRemoteStreams((previous) => ({ ...previous, [remotePlayerId]: stream }));
      });
      call.on("close", () => dropRemote(remotePlayerId));
      call.on("error", () => dropRemote(remotePlayerId));
    },
    [attachAnalyser, dropRemote],
  );

  const cleanup = useCallback(() => {
    clearReconnectTimer();
    reconnectAttemptsRef.current = 0;
    stopSpeakingLoop();
    for (const id of [...analysersRef.current.keys()]) detachAnalyser(id);
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    for (const call of callsRef.current.values()) {
      try {
        call.close();
      } catch {
        /* ya cerrada */
      }
    }
    callsRef.current.clear();
    setRemoteStreams({});

    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;

    const peer = peerRef.current;
    peerRef.current = null;
    if (peer) {
      try {
        peer.destroy();
      } catch {
        /* ya destruido */
      }
    }
  }, [clearReconnectTimer, detachAnalyser, stopSpeakingLoop]);

  const leave = useCallback(async () => {
    joiningRef.current = false;
    cleanup();
    setStatus("idle");
    setMuted(false);
    mutedRef.current = false;
    if (joinedRef.current) {
      joinedRef.current = false;
      try {
        await presenceCbRef.current(false, false);
      } catch {
        /* la sala pudo expirar */
      }
    }
  }, [cleanup]);

  const join = useCallback(async () => {
    if (!roomCode || joinedRef.current || joiningRef.current) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setError("Este navegador no permite usar el micrófono. Prueba con Chrome o Safari.");
      return;
    }

    joiningRef.current = true;
    setStatus("connecting");
    setError("");

    try {
      // Reutiliza el micrófono si ya está abierto (reintentos tras cortes de red):
      // nunca se vuelve a pedir permiso mientras el track siga vivo.
      let stream = localStreamRef.current;
      const hasLiveMic = stream?.getAudioTracks().some((track) => track.readyState === "live");
      if (!stream || !hasLiveMic) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        localStreamRef.current = stream;
      }
      // Respeta el estado de silencio actual sobre el track reutilizado.
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !mutedRef.current;
      });
      attachAnalyser(playerId, stream);
      startSpeakingLoop();

      const { default: PeerCtor } = await import("peerjs");
      const peer = new PeerCtor(peerIdFor(roomCode, playerId), PEER_CONFIG);
      peerRef.current = peer;

      peer.on("open", () => {
        if (peerRef.current !== peer) {
          peer.destroy();
          return;
        }
        reconnectAttemptsRef.current = 0;
        clearReconnectTimer();
        setError("");
        joinedRef.current = true;
        joiningRef.current = false;
        setStatus("connected");
        void presenceCbRef.current(true, mutedRef.current);
      });

      peer.on("call", (call) => {
        const metadata = call.metadata as { playerId?: string } | undefined;
        const remoteId = metadata?.playerId || "";
        call.answer(localStreamRef.current ?? undefined);
        bindCall(call, remoteId);
      });

      peer.on("disconnected", () => {
        if (peerRef.current === peer && !peer.destroyed) {
          scheduleReconnect(peer);
        }
      });

      peer.on("error", (peerError) => {
        if (peerRef.current !== peer) return;
        if (peerError.type === "peer-unavailable") {
          // El otro jugador aún no abrió su micrófono; el reconciliador reintenta.
          return;
        }
        if (peerError.type === "network") {
          // Corte de red: se intenta reconectar sin destruir el micrófono.
          scheduleReconnect(peer);
          return;
        }
        if (peerError.type === "unavailable-id") {
          setError("Ya hay otra pestaña usando el micrófono de este jugador.");
        } else {
          setError("La conexión de voz se interrumpió. Vuelve a unirte.");
        }
        cleanup();
        joinedRef.current = false;
        joiningRef.current = false;
        setMuted(false);
        mutedRef.current = false;
        setStatus("error");
      });
    } catch (micError) {
      cleanup();
      joinedRef.current = false;
      joiningRef.current = false;
      setStatus("error");
      setError(friendlyMicError(micError));
    }
  }, [
    attachAnalyser,
    bindCall,
    cleanup,
    clearReconnectTimer,
    playerId,
    roomCode,
    scheduleReconnect,
    startSpeakingLoop,
  ]);

  // Reconciliación de la malla: abre llamadas faltantes y cierra las de
  // jugadores que ya salieron del chat de voz.
  useEffect(() => {
    if (status !== "connected" || !roomCode) return;

    const reconcile = () => {
      const peer = peerRef.current;
      const stream = localStreamRef.current;
      if (!peer || peer.destroyed || !stream) return;

      const present = new Set(participantsRef.current);

      for (const remoteId of present) {
        if (remoteId === playerId) continue;
        if (callsRef.current.has(remoteId)) continue;
        // Solo el id menor inicia la llamada; el otro contesta en "call".
        if (playerId > remoteId) continue;
        try {
          const call = peer.call(peerIdFor(roomCode, remoteId), stream, {
            metadata: { playerId },
          });
          if (call) bindCall(call, remoteId);
        } catch {
          /* reintenta en el próximo ciclo */
        }
      }

      for (const remoteId of [...callsRef.current.keys()]) {
        if (!present.has(remoteId)) dropRemote(remoteId);
      }
    };

    reconcile();
    const timer = window.setInterval(reconcile, 4000);
    return () => window.clearInterval(timer);
  }, [bindCall, dropRemote, playerId, roomCode, status]);

  // Si el jugador cierra el modal o cambia de sala, se libera el micrófono.
  useEffect(() => {
    const savedPresenceCb = presenceCbRef;
    return () => {
      cleanup();
      if (joinedRef.current) {
        joinedRef.current = false;
        try {
          void savedPresenceCb.current(false, false);
        } catch {
          /* sin conexión */
        }
      }
    };
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    if (joinedRef.current) {
      void presenceCbRef.current(true, next);
    }
  }, []);

  const remoteStreamList = useMemo(
    () =>
      Object.entries(remoteStreams).map(([remotePlayerId, stream]) => ({
        playerId: remotePlayerId,
        stream,
      })),
    [remoteStreams],
  );

  return {
    status,
    joined: status === "connected",
    muted,
    error,
    remoteStreams: remoteStreamList,
    speakingIds,
    join,
    leave,
    toggleMute,
  };
}
