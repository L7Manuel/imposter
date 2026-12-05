import { shuffle } from "@/lib/shuffle";

/**
 * Protocolo Tareas (F1, solo salas online): microtareas privadas del debate.
 * Los inocentes reparan tareas reales; los impostores reciben las mismas
 * pantallas pero sus avances no cuentan para el medidor.
 */
export type RoomTaskKind = "sequence" | "memory" | "valves";

export interface RoomTaskMeta {
  title: string;
  description: string;
}

export const ROOM_TASKS: Record<RoomTaskKind, RoomTaskMeta> = {
  sequence: {
    title: "Reactor de Secuencia",
    description: "Memoriza y repite la secuencia de las cuatro luces.",
  },
  memory: {
    title: "Archivo de Memoria",
    description: "Encuentra las tres parejas del expediente.",
  },
  valves: {
    title: "Válvulas de Presión",
    description: "Abre las válvulas en orden ascendente.",
  },
};

export const ROOM_TASK_KINDS: readonly RoomTaskKind[] = ["sequence", "memory", "valves"];

/** Reparte tareas sin repetir especies en la misma ronda (máximo 3). */
export function pickTaskKinds(count: number): RoomTaskKind[] {
  const safeCount = Math.max(0, Math.min(Math.floor(count) || 0, ROOM_TASK_KINDS.length));
  return shuffle(ROOM_TASK_KINDS).slice(0, safeCount);
}

/**
 * Sabotajes lite (F1, PRO): el impostor activa uno por ronda y su efecto es
 * global, con duración anclada al `activatedAt` del servidor.
 */
export type RoomSabotageKind = "lights" | "comms" | "doors";

export interface RoomSabotageMeta {
  title: string;
  description: string;
  durationMs: number;
}

export const ROOM_SABOTAGES: Record<RoomSabotageKind, RoomSabotageMeta> = {
  lights: {
    title: "Luces Caídas",
    description: "Las pistas de las tareas quedan a oscuras durante 45 s.",
    durationMs: 45_000,
  },
  comms: {
    title: "Comunicaciones",
    description: "Ninguna tarea se registra durante 30 s.",
    durationMs: 30_000,
  },
  doors: {
    title: "Puertas Bloqueadas",
    description: "Las tareas quedan selladas durante 20 s.",
    durationMs: 20_000,
  },
};

export const ROOM_SABOTAGE_KINDS: readonly RoomSabotageKind[] = ["lights", "comms", "doors"];
