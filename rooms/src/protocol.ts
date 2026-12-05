// Protocolo imposter-rooms v1 (JSON por frame). Ver MAPA_2D.md §6.B.

export const PROTO_VERSION = "imposter-rooms/v1";
export const TICK_RATE = 20; // Hz — aprobado CEO 2026-12-05
export const MAX_PLAYERS = 15;
export const MAX_SPEED_PX_S = 260; // margen sobre 190 reales + jitter de red
export const MOVE_MIN_INTERVAL_MS = 10; // anti-spam: ignora moves más rápidos
export const JOIN_RADIUS_PX = 350; // tope del primer move tras el join (anti-teleport de bienvenida)
// Nota: los movimientos que exceden el presupuesto de velocidad se CLAMPAN
// (rubber-band), no se expulsa: la envolvente de velocidad es el anti-trampa
// y no castiga ráfagas de red ni timers comprimidos de móviles.
export const ROOM_CODE_RE = /^[A-Z0-9]{4,12}$/;

// Paleta de 15 colores de Broty (assets/colors/broty-*.png).
export const BROTY_COLORS = [
  "red",
  "orange",
  "yellow",
  "lime",
  "green",
  "mint",
  "cyan",
  "blue",
  "indigo",
  "violet",
  "purple",
  "pink",
  "rose",
  "gray",
  "black",
] as const;

export type BrotyColor = (typeof BROTY_COLORS)[number];

export type ClientMsg =
  | { t: "hello"; proto: string; room: string; name: string; color: string; ticket?: string }
  | { t: "move"; seq: number; x: number; y: number }
  | { t: "ping"; ts: number };

export type PlayerInfo = {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
};

export type ServerMsg =
  | { t: "welcome"; selfId: number; players: PlayerInfo[]; tickRate: number }
  | { t: "snap"; tick: number; players: { id: number; x: number; y: number }[] }
  | { t: "join"; player: PlayerInfo }
  | { t: "leave"; id: number }
  | { t: "pong"; ts: number }
  | { t: "kick"; reason: string };

export function parseClientMsg(raw: string): ClientMsg | null {
  try {
    const m = JSON.parse(raw) as ClientMsg;
    if (m && typeof m === "object" && typeof (m as { t?: unknown }).t === "string") return m;
  } catch {
    // frame inválido: se ignora
  }
  return null;
}

export function sanitizeName(name: unknown): string {
  const s = Array.from(String(name ?? ""), (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || ch === "<" || ch === ">" ? "" : ch;
  })
    .join("")
    .trim()
    .slice(0, 16);
  return s || "Jugador";
}

export function sanitizeColor(color: unknown): BrotyColor {
  const c = String(color ?? "");
  return (BROTY_COLORS as readonly string[]).includes(c) ? (c as BrotyColor) : "red";
}
