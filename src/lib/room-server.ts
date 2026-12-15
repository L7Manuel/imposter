import { createServerFn } from "@tanstack/react-start";
import { DEFAULT_CATEGORIES, getUndercoverWord } from "@/data/categories";
import { isValidStoredToken } from "@/lib/security.server";
import { isServerCeoTokenValid } from "@/lib/coupon-server";
import { shuffle } from "@/lib/shuffle";
import { getAppStorage } from "@/lib/storage";

export interface RoomPlayer {
  id: string;
  name: string;
  isHost: boolean;
  joinedAt: number;
  votedForIndex: number | null;
}

export interface RoomChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

export interface OnlineRoomState {
  code: string;
  hostId: string;
  hasPro: boolean;
  phase: "lobby" | "reveal" | "discuss" | "vote" | "result";
  players: RoomPlayer[];
  /** Mensajes de texto de la sala (máx. 40, se recortan solos). */
  chat: RoomChatMessage[];
  /** Jugadores con el chat de voz abierto (ids), compartido por todos. */
  voiceParticipants: string[];
  /** Jugadores que silenciaron su micrófono dentro del chat de voz. */
  voiceMuted: string[];
  impostorCount: number;
  minutes: number;
  category: string;
  playedCategory: string;
  undercoverMode: boolean;
  jesterEnabled: boolean;
  accompliceMode: boolean;
  word: string;
  impostorWord: string;
  impostorIndices: number[];
  jesterIndex: number | null;
  starterPlayerIndex: number;
  roundStartedAt: number | null;
  roundWinner: "innocents" | "impostors" | "jester" | null;
  winReason: string;
  scores: { innocents: number; impostors: number };
  /** Empates consecutivos de la ronda (P1-8): al segundo se desempata por azar. */
  tieCount: number | null;
  updatedAt: number;
}

declare global {
  var __imposterOnlineRooms: Map<string, OnlineRoomState> | undefined;
  var __imposterRoomLastKvFetch: Map<string, number> | undefined;
}

const ROOM_KV_PREFIX = "imposter:room:";
const ROOM_TTL_SECONDS = 4 * 3600; // 4 horas

function getRoomsStore(): Map<string, OnlineRoomState> {
  if (!globalThis.__imposterOnlineRooms) {
    globalThis.__imposterOnlineRooms = new Map();
  }
  const now = Date.now();
  for (const [code, room] of globalThis.__imposterOnlineRooms.entries()) {
    if (now - room.updatedAt > 4 * 3600 * 1000) {
      globalThis.__imposterOnlineRooms.delete(code);
    }
  }
  return globalThis.__imposterOnlineRooms;
}

function getRoomLastFetchMap(): Map<string, number> {
  if (!globalThis.__imposterRoomLastKvFetch) {
    globalThis.__imposterRoomLastKvFetch = new Map();
  }
  return globalThis.__imposterRoomLastKvFetch;
}

async function loadRoomByCode(rawCode: string): Promise<OnlineRoomState | null> {
  const code = (rawCode || "").trim().toUpperCase();
  if (!code) return null;

  const store = getRoomsStore();
  const fetchMap = getRoomLastFetchMap();
  const now = Date.now();
  const cached = store.get(code);

  // Si se consultó hace menos de 800ms en este isolate, responder desde RAM a 0ms
  if (cached && now - (fetchMap.get(code) ?? 0) < 800) {
    return cached;
  }

  try {
    const storage = getAppStorage();
    if (storage) {
      const raw = await storage.get(`${ROOM_KV_PREFIX}${code}`);
      fetchMap.set(code, now);
      if (raw) {
        const parsed = JSON.parse(raw) as OnlineRoomState;
        // Salas creadas antes del chat: se normaliza al leer.
        if (!Array.isArray(parsed.chat)) parsed.chat = [];
        if (!cached || parsed.updatedAt >= cached.updatedAt) {
          store.set(code, parsed);
          return parsed;
        }
      }
    }
  } catch {
    /* fallback to in-memory store */
  }

  return cached ?? null;
}

async function saveRoomState(room: OnlineRoomState): Promise<void> {
  normalizeVoiceState(room);
  const store = getRoomsStore();
  const fetchMap = getRoomLastFetchMap();
  store.set(room.code, room);
  fetchMap.set(room.code, Date.now());

  try {
    const storage = getAppStorage();
    if (storage) {
      await storage.put(`${ROOM_KV_PREFIX}${room.code}`, JSON.stringify(room), {
        expirationTtl: ROOM_TTL_SECONDS,
      });
    }
  } catch {
    /* ignore KV write error */
  }
}

function generateRoomCode(store: Map<string, OnlineRoomState>): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!store.has(code)) return code;
  }
  return "MESA";
}

/**
 * Vista de la sala filtrada por jugador (P1-6): durante una ronda activa, la
 * palabra solo sale para inocentes y bufón, el señuelo solo para impostores y
 * los índices secretos (impostores/bufón) nunca salen del servidor. Al
 * terminar la ronda (result) todo se revela a todos.
 */
export interface OnlineRoomView extends Omit<
  OnlineRoomState,
  "word" | "impostorWord" | "impostorIndices" | "jesterIndex"
> {
  word: string;
  impostorWord: string;
  impostorIndices: number[];
  jesterIndex: number | null;
  /** Rol del solicitante resuelto server-side; el cliente ya no deduce nada. */
  selfIsImpostor: boolean;
  selfIsJester: boolean;
}

/**
 * Limpia la presencia de voz de jugadores que ya salieron de la sala. Se hace
 * antes de guardar y de construir la vista para que una desconexión abrupta no
 * deje micrófonos fantasma en la lista.
 */
function normalizeVoiceState(room: OnlineRoomState): void {
  const ids = new Set(room.players.map((p) => p.id));
  room.voiceParticipants = (room.voiceParticipants ?? []).filter((id) => ids.has(id));
  room.voiceMuted = (room.voiceMuted ?? []).filter(
    (id) => ids.has(id) && room.voiceParticipants.includes(id),
  );
}

function buildRoomView(room: OnlineRoomState, playerId: string | undefined): OnlineRoomView {
  normalizeVoiceState(room);
  const myIdx = playerId ? room.players.findIndex((p) => p.id === playerId) : -1;
  const isImpostor = myIdx >= 0 && room.impostorIndices.includes(myIdx);
  const isJester = myIdx >= 0 && room.jesterIndex !== null && room.jesterIndex === myIdx;
  const gameActive = room.phase === "reveal" || room.phase === "discuss" || room.phase === "vote";
  const canSeeWord = myIdx >= 0 && !isImpostor;

  return {
    ...room,
    word: gameActive && !canSeeWord ? "" : room.word,
    impostorWord: gameActive && isImpostor ? room.impostorWord : "",
    impostorIndices: gameActive ? [] : room.impostorIndices,
    jesterIndex: gameActive ? null : room.jesterIndex,
    selfIsImpostor: isImpostor,
    selfIsJester: isJester,
  };
}

/**
 * hasPro de la sala decidido por el servidor (P1-7): exige un token PRO real
 * emitido por el servidor (o sesión CEO). La palabra del cliente ya no basta.
 */
function resolveServerPro(
  claimed: boolean,
  proToken?: string | undefined,
  rawExpiry?: string | undefined,
): boolean {
  if (!claimed) return false;
  const token = (proToken || "").trim();
  if (!token) return false;
  if (isValidStoredToken(token, "pro", rawExpiry || null)) return true;
  // El CEO administra todo: sesión CEO válida también habilita salas PRO.
  return isServerCeoTokenValid(token);
}

/** Longitud máxima de un mensaje de chat de sala. */
export const CHAT_MAX_LENGTH = 200;
const CHAT_MAX_MESSAGES = 40;
const CHAT_MIN_INTERVAL_MS = 1500;

/**
 * Añade un mensaje al chat de la sala con validación pura (testeable):
 * jugador dentro de la sala, texto limpio y acotado, anti-spam y tope de 40.
 */
export function appendRoomChatMessage(
  room: Pick<OnlineRoomState, "chat" | "players">,
  playerId: string,
  rawText: string,
  now = Date.now(),
): { ok: true; message: RoomChatMessage } | { ok: false; error: string } {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: "No estás en esta sala." };

  // Quita caracteres de control (sin regex de control, legible para el linter)
  const printable = Array.from(rawText, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const text = Array.from(printable).slice(0, CHAT_MAX_LENGTH).join("");
  if (!text) return { ok: false, error: "Mensaje vacío." };

  const lastMine = [...room.chat].reverse().find((m) => m.playerId === playerId);
  if (lastMine && now - lastMine.at < CHAT_MIN_INTERVAL_MS) {
    return { ok: false, error: "Espera un momento antes de enviar otro mensaje." };
  }

  const message: RoomChatMessage = {
    id: `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    playerId,
    name: player.name,
    text,
    at: now,
  };
  room.chat.push(message);
  if (room.chat.length > CHAT_MAX_MESSAGES) {
    room.chat = room.chat.slice(-CHAT_MAX_MESSAGES);
  }
  return { ok: true, message };
}

export const createOnlineRoomServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      hostId: string;
      hostName: string;
      hasPro: boolean;
      proToken?: string | undefined;
      proExpires?: string | undefined;
      category?: string;
      impostorCount?: number;
      minutes?: number;
      undercoverMode?: boolean;
      jesterEnabled?: boolean;
      accompliceMode?: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    const store = getRoomsStore();
    const code = generateRoomCode(store);
    const cleanName = (data.hostName || "Anfitrión").trim().slice(0, 20) || "Anfitrión";
    // P1-7: el PRO de la sala lo acredita el servidor con el token real.
    const hasPro = resolveServerPro(data.hasPro, data.proToken, data.proExpires);

    const room: OnlineRoomState = {
      code,
      hostId: data.hostId,
      hasPro,
      phase: "lobby",
      players: [
        {
          id: data.hostId,
          name: cleanName,
          isHost: true,
          joinedAt: Date.now(),
          votedForIndex: null,
        },
      ],
      voiceParticipants: [],
      voiceMuted: [],
      chat: [],
      impostorCount:
        typeof data.impostorCount === "number" && Number.isFinite(data.impostorCount)
          ? Math.max(1, Math.floor(data.impostorCount))
          : 1,
      minutes: data.minutes || 3,
      category: data.category || "Aleatoria",
      playedCategory: "Comida",
      undercoverMode: Boolean(data.undercoverMode),
      jesterEnabled: Boolean(data.jesterEnabled && hasPro),
      accompliceMode: data.accompliceMode ?? true,
      word: "",
      impostorWord: "",
      impostorIndices: [],
      jesterIndex: null,
      starterPlayerIndex: 0,
      roundStartedAt: null,
      roundWinner: null,
      winReason: "",
      scores: { innocents: 0, impostors: 0 },
      tieCount: 0,
      updatedAt: Date.now(),
    };

    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.hostId) };
  });

export const joinOnlineRoomServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; playerId: string; playerName: string }) => input)
  .handler(async ({ data }) => {
    const cleanCode = (data.code || "").trim().toUpperCase();
    const room = await loadRoomByCode(cleanCode);

    if (!room) {
      return { success: false, error: "No existe ninguna sala activa con ese código." };
    }

    const cleanName = (data.playerName || "Jugador").trim().slice(0, 20) || "Jugador";
    const existingIdx = room.players.findIndex((p) => p.id === data.playerId);

    if (existingIdx >= 0) {
      room.players[existingIdx]!.name = cleanName;
      room.updatedAt = Date.now();
      await saveRoomState(room);
      return { success: true, room: buildRoomView(room, data.playerId) };
    }

    const maxAllowed = room.hasPro ? 15 : 6;
    if (room.players.length >= maxAllowed) {
      return {
        success: false,
        error: room.hasPro
          ? "La sala alcanzó el límite máximo de 15 jugadores."
          : "Sala llena (máx. 6 jugadores en modo Gratis). El anfitrión necesita Party Pass PRO para salas de 7 a 15 amigos.",
      };
    }

    room.players.push({
      id: data.playerId,
      name: cleanName,
      isHost: false,
      joinedAt: Date.now(),
      votedForIndex: null,
    });
    room.updatedAt = Date.now();
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.playerId) };
  });

export const getOnlineRoomStateServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { code: string; playerId?: string | undefined; sinceUpdatedAt?: number }) => input,
  )
  .handler(async ({ data }) => {
    const cleanCode = (data.code || "").trim().toUpperCase();
    const room = await loadRoomByCode(cleanCode);
    if (!room) {
      return { success: false, unchanged: false, error: "La sala ha finalizado o no existe." };
    }
    if (data.sinceUpdatedAt && room.updatedAt === data.sinceUpdatedAt) {
      return { success: true, unchanged: true, room: undefined };
    }
    // P1-6: vista filtrada por rol; sin playerId se entrega la vista de espectador.
    return { success: true, unchanged: false, room: buildRoomView(room, data.playerId) };
  });

export const sendOnlineChatMessageServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; playerId: string; text: string }) => input)
  .handler(async ({ data }) => {
    const room = await loadRoomByCode((data.code || "").trim().toUpperCase());
    if (!room) {
      return { success: false, error: "La sala ha finalizado o no existe." };
    }
    const result = appendRoomChatMessage(room, data.playerId, data.text || "");
    if (!result.ok) {
      return { success: false, error: result.error };
    }
    room.updatedAt = Date.now();
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.playerId) };
  });

export const updateOnlineRoomConfigServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      code: string;
      hostId: string;
      category?: string;
      impostorCount?: number;
      minutes?: number;
      undercoverMode?: boolean;
      jesterEnabled?: boolean;
      accompliceMode?: boolean;
      hasPro?: boolean;
      proToken?: string | undefined;
      proExpires?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room || room.hostId !== data.hostId) {
      return { success: false, error: "No autorizado." };
    }
    // P1-7: activar PRO exige token real; desactivar siempre está permitido.
    if (data.hasPro === true) {
      room.hasPro = resolveServerPro(true, data.proToken, data.proExpires);
    } else if (data.hasPro === false) {
      room.hasPro = false;
      room.jesterEnabled = false;
    }
    if (data.category) room.category = data.category;
    if (typeof data.impostorCount === "number" && Number.isFinite(data.impostorCount)) {
      room.impostorCount = Math.max(1, Math.floor(data.impostorCount));
    }
    if (typeof data.minutes === "number") room.minutes = data.minutes;
    if (typeof data.undercoverMode === "boolean") room.undercoverMode = data.undercoverMode;
    if (typeof data.jesterEnabled === "boolean") {
      room.jesterEnabled = Boolean(data.jesterEnabled && room.hasPro);
    }
    if (typeof data.accompliceMode === "boolean") room.accompliceMode = data.accompliceMode;
    room.updatedAt = Date.now();
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.hostId) };
  });

/**
 * Presencia del chat de voz (P2): solo se sincroniza quién tiene el micrófono
 * abierto y quién está silenciado. El audio viaja P2P por WebRTC y nunca pasa
 * ni se guarda en el servidor.
 */
export const updateOnlineVoiceServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; playerId: string; joined: boolean; muted?: boolean }) => input)
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room) {
      return { success: false, error: "La sala ya no existe." };
    }
    if (!room.players.some((p) => p.id === data.playerId)) {
      return { success: false, error: "No estás dentro de esta sala." };
    }

    normalizeVoiceState(room);

    if (data.joined) {
      if (!room.voiceParticipants.includes(data.playerId)) {
        room.voiceParticipants.push(data.playerId);
      }
      if (typeof data.muted === "boolean") {
        room.voiceMuted = room.voiceMuted.filter((id) => id !== data.playerId);
        if (data.muted) room.voiceMuted.push(data.playerId);
      }
    } else {
      room.voiceParticipants = room.voiceParticipants.filter((id) => id !== data.playerId);
      room.voiceMuted = room.voiceMuted.filter((id) => id !== data.playerId);
    }

    room.updatedAt = Date.now();
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.playerId) };
  });

export const startOnlineRoomRoundServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; hostId: string }) => input)
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room || room.hostId !== data.hostId) {
      return { success: false, error: "Solo el anfitrión puede iniciar la partida." };
    }
    if (room.players.length < 3) {
      return { success: false, error: "Se necesitan al menos 3 jugadores en la sala para jugar." };
    }

    const catKeys = Object.keys(DEFAULT_CATEGORIES);
    let chosenCat = room.category;
    if (chosenCat === "Aleatoria" || !DEFAULT_CATEGORIES[chosenCat]) {
      chosenCat = catKeys[Math.floor(Math.random() * catKeys.length)] || "Comida";
    }
    const pool = DEFAULT_CATEGORIES[chosenCat] || DEFAULT_CATEGORIES["Comida"]!;
    const chosenWord = pool[Math.floor(Math.random() * pool.length)] || "Pizza";
    const decoyWord = room.undercoverMode ? getUndercoverWord(chosenWord, pool) : "";

    const totalPlayers = room.players.length;
    const maxImp = Math.max(1, totalPlayers - 2);
    const impCount = Math.min(room.impostorCount, maxImp);

    const indices = shuffle(Array.from({ length: totalPlayers }, (_, i) => i));
    const impostorIndices = indices.slice(0, impCount);
    let jesterIndex: number | null = null;
    if (room.jesterEnabled && room.hasPro && totalPlayers >= 4 && indices.length > impCount) {
      jesterIndex = indices[impCount]!;
    }

    for (const p of room.players) {
      p.votedForIndex = null;
    }

    room.playedCategory = chosenCat;
    room.word = chosenWord;
    room.impostorWord = decoyWord;
    room.impostorIndices = impostorIndices;
    room.jesterIndex = jesterIndex;
    room.starterPlayerIndex = Math.floor(Math.random() * totalPlayers);
    room.roundStartedAt = Date.now();
    room.roundWinner = null;
    room.winReason = "";
    room.phase = "reveal";
    room.updatedAt = Date.now();

    await saveRoomState(room);
    // El anfitrión también recibe su vista filtrada: solo ve la palabra si es
    // inocente o bufón, y jamás la lista de impostores durante la ronda.
    return { success: true, room: buildRoomView(room, data.hostId) };
  });

export const advanceOnlineRoomPhaseServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: {
      code: string;
      hostId: string;
      nextPhase: "lobby" | "reveal" | "discuss" | "vote" | "result";
    }) => input,
  )
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room || room.hostId !== data.hostId) {
      return { success: false, error: "Solo el anfitrión puede cambiar de fase." };
    }
    room.phase = data.nextPhase;
    if (data.nextPhase === "discuss") {
      room.roundStartedAt = Date.now();
    }
    room.updatedAt = Date.now();
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.hostId) };
  });

/**
 * Cierra la votación y calcula el ganador con los votos emitidos (P1-8).
 * - Empate en la cima: re-votación automática (debate de nuevo) hasta 2 veces;
 *   al segundo empate se desempata por azar entre los más votados.
 * - Sirve tanto para el cierre automático (todos votaron) como para que el
 *   anfitrión cuente los votos aunque alguien se haya desconectado.
 */
function resolveOnlineVotes(room: OnlineRoomState): void {
  const tally: Record<number, number> = {};
  for (const p of room.players) {
    if (p.votedForIndex !== null) {
      tally[p.votedForIndex] = (tally[p.votedForIndex] || 0) + 1;
    }
  }

  const entries = Object.entries(tally).map(([idxStr, count]) => ({
    idx: Number(idxStr),
    count,
  }));

  if (entries.length === 0) {
    room.roundWinner = "impostors";
    room.winReason = "La mesa no se puso de acuerdo y nadie votó. ¡Ganan los Impostores!";
    room.scores.impostors += 1;
    room.tieCount = 0;
    room.phase = "result";
    return;
  }

  const maxVotes = Math.max(...entries.map((e) => e.count));
  const tied = entries.filter((e) => e.count === maxVotes).map((e) => e.idx);

  if (tied.length > 1 && (room.tieCount ?? 0) < 2) {
    // Empate: segunda vuelta. Los votos se limpian y vuelve a revelarse el rol
    // para debatir; el anfitrión reabre la votación cuando el grupo esté listo.
    room.tieCount = (room.tieCount ?? 0) + 1;
    for (const p of room.players) {
      p.votedForIndex = null;
    }
    room.phase = "reveal";
    room.roundStartedAt = Date.now();
    room.roundWinner = null;
    room.winReason = `⚖️ Empate con ${maxVotes} votos entre ${tied.length} jugadores: debaten de nuevo y el anfitrión reabre la votación.`;
    room.updatedAt = Date.now();
    return;
  }

  const mostVotedIdx = tied.length > 1 ? tied[Math.floor(Math.random() * tied.length)]! : tied[0]!;
  const accusedName = room.players[mostVotedIdx]?.name || `Jugador ${mostVotedIdx + 1}`;

  if (room.jesterIndex !== null && mostVotedIdx === room.jesterIndex) {
    room.roundWinner = "jester";
    room.winReason = `¡El grupo votó a ${accusedName} (${maxVotes} votos) y era El Bufón! Gana en solitario.`;
  } else if (room.impostorIndices.includes(mostVotedIdx)) {
    room.roundWinner = "innocents";
    room.winReason = `¡El grupo atrapó a ${accusedName} (${maxVotes} votos)! Los Inocentes ganan la ronda.`;
    room.scores.innocents += 1;
  } else {
    room.roundWinner = "impostors";
    room.winReason = `El grupo acusó por error a ${accusedName} (${maxVotes} votos), que era Inocente. ¡Ganan los Impostores!`;
    room.scores.impostors += 1;
  }
  room.tieCount = 0;
  room.phase = "result";
}

export const castOnlineVoteServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; playerId: string; targetIndex: number }) => input)
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room || room.phase !== "vote") {
      return { success: false, error: "La votación no está abierta." };
    }
    const voter = room.players.find((p) => p.id === data.playerId);
    if (!voter) {
      return { success: false, error: "Jugador no encontrado en la sala." };
    }
    voter.votedForIndex = data.targetIndex;
    room.updatedAt = Date.now();

    // Si todos los jugadores ya votaron, calcular el resultado automáticamente
    const allVoted = room.players.every((p) => p.votedForIndex !== null);
    if (allVoted) {
      resolveOnlineVotes(room);
    }

    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.playerId) };
  });

/**
 * El anfitrión cierra la votación y cuenta los votos emitidos hasta el momento
 * (P1-8): evita que un jugador desconectado bloquee la ronda para siempre.
 */
export const resolveOnlineVoteServerFn = createServerFn({ method: "POST" })
  .validator((input: { code: string; hostId: string }) => input)
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room || room.hostId !== data.hostId) {
      return { success: false, error: "Solo el anfitrión puede contar los votos." };
    }
    if (room.phase !== "vote") {
      return { success: false, error: "La votación no está abierta." };
    }
    resolveOnlineVotes(room);
    await saveRoomState(room);
    return { success: true, room: buildRoomView(room, data.hostId) };
  });

/**
 * Retira a un jugador de la sala (P1-8). Sin targetPlayerId el jugador sale por
 * sí mismo; el anfitrión puede expulsar a cualquiera. Remapea los índices
 * secretos (impostores, bufón, iniciador) y resuelve la ronda si corresponde.
 */
export const leaveOnlineRoomServerFn = createServerFn({ method: "POST" })
  .validator(
    (input: { code: string; playerId: string; targetPlayerId?: string | undefined }) => input,
  )
  .handler(async ({ data }) => {
    const room = await loadRoomByCode(data.code);
    if (!room) {
      return { success: false, error: "La sala ya no existe." };
    }
    const isHostRequest = room.hostId === data.playerId;
    const targetId = data.targetPlayerId || data.playerId;
    if (targetId !== data.playerId && !isHostRequest) {
      return { success: false, error: "Solo el anfitrión puede expulsar jugadores." };
    }
    if (targetId === room.hostId && targetId !== data.playerId) {
      return { success: false, error: "El anfitrión no puede ser expulsado." };
    }

    const removedIdx = room.players.findIndex((p) => p.id === targetId);
    if (removedIdx === -1) {
      return { success: false, error: "Ese jugador no está en la sala." };
    }

    const roundActive =
      room.phase === "reveal" || room.phase === "discuss" || room.phase === "vote";
    const wasImpostor = roundActive && room.impostorIndices.includes(removedIdx);
    const wasJester = roundActive && room.jesterIndex === removedIdx;

    room.players.splice(removedIdx, 1);

    // Remapear índices secretos tras el corrimiento del arreglo de jugadores.
    room.impostorIndices = room.impostorIndices
      .filter((i) => i !== removedIdx)
      .map((i) => (i > removedIdx ? i - 1 : i));
    if (room.jesterIndex === removedIdx) room.jesterIndex = null;
    else if (room.jesterIndex !== null && room.jesterIndex > removedIdx) room.jesterIndex -= 1;
    if (room.starterPlayerIndex === removedIdx) room.starterPlayerIndex = 0;
    else if (room.starterPlayerIndex > removedIdx) room.starterPlayerIndex -= 1;

    let notice = "";
    if (roundActive) {
      if (room.impostorIndices.length === 0) {
        // Todos los impostores fuera de la sala: victoria de los inocentes.
        room.roundWinner = "innocents";
        room.winReason = "El Impostor abandonó la sala. ¡Ganan los Inocentes!";
        room.scores.innocents += 1;
        room.phase = "result";
        room.tieCount = 0;
      } else if (wasJester) {
        notice = "El Bufón salió de la sala: ya no puede ganar en solitario.";
        room.jesterIndex = null;
      } else if (room.players.length < 3) {
        // Sin jugadores suficientes para continuar: la ronda vuelve al lobby.
        room.phase = "lobby";
        room.word = "";
        room.impostorWord = "";
        room.impostorIndices = [];
        room.jesterIndex = null;
        room.roundWinner = null;
        room.winReason = "";
        room.roundStartedAt = null;
        room.tieCount = 0;
        notice = "No quedan suficientes jugadores: la ronda volvió al lobby.";
      } else if (room.phase === "vote") {
        const allVoted = room.players.every((p) => p.votedForIndex !== null);
        if (allVoted) resolveOnlineVotes(room);
      }
    }

    // Transferencia de host si el anfitrión original abandona.
    if (targetId === room.hostId && room.players.length > 0) {
      const successor = [...room.players].sort((a, b) => a.joinedAt - b.joinedAt)[0]!;
      room.hostId = successor.id;
      for (const p of room.players) p.isHost = p.id === successor.id;
      notice = notice || `El anfitrión salió: ${successor.name} tomó el mando de la sala.`;
    }

    room.updatedAt = Date.now();
    await saveRoomState(room);

    const roomClosed = room.players.length === 0;
    const requesterStillInside = room.players.some((p) => p.id === data.playerId);
    return {
      success: true,
      roomClosed,
      notice,
      room: requesterStillInside && !roomClosed ? buildRoomView(room, data.playerId) : undefined,
    };
  });
