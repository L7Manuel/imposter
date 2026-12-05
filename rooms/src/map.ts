// Geometría caminable del mapa — FUENTE ÚNICA compartida con el cliente.
// Mismo layout que mockups/mapa-2d-pixi/index.html (8 habitaciones + 9 pasillos).

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const ROOMS: Rect[] = [
  { x: 90, y: 140, w: 340, h: 200 }, // Cafetería
  { x: 90, y: 420, w: 340, h: 170 }, // Enfermería
  { x: 90, y: 660, w: 340, h: 170 }, // Reactor
  { x: 520, y: 140, w: 300, h: 150 }, // Eléctrica
  { x: 900, y: 140, w: 300, h: 150 }, // Comunicaciones
  { x: 1290, y: 140, w: 220, h: 250 }, // Almacén
  { x: 1290, y: 450, w: 220, h: 160 }, // Laboratorio
  { x: 900, y: 660, w: 610, h: 170 }, // Sala de Reuniones
];

export const CORRIDORS: Rect[] = [
  { x: 430, y: 200, w: 90, h: 56 },
  { x: 820, y: 200, w: 80, h: 56 },
  { x: 1200, y: 200, w: 90, h: 56 },
  { x: 430, y: 480, w: 860, h: 56 },
  { x: 430, y: 256, w: 56, h: 440 },
  { x: 820, y: 256, w: 56, h: 404 },
  { x: 1200, y: 256, w: 56, h: 404 },
  { x: 430, y: 690, w: 470, h: 56 },
  { x: 1194, y: 610, w: 96, h: 56 },
];

const WALK_RECTS: Rect[] = [...ROOMS, ...CORRIDORS];

export function canStand(x: number, y: number): boolean {
  return WALK_RECTS.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

// Spawns: centros de habitación (el cliente los desplaza si hay solapamiento).
export const SPAWNS: { x: number; y: number }[] = ROOMS.map((r) => ({
  x: r.x + r.w / 2,
  y: r.y + r.h / 2,
}));

export function spawnFor(index: number): { x: number; y: number } {
  return SPAWNS[index % SPAWNS.length];
}
