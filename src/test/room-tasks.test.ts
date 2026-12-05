import { describe, expect, it } from "vitest";

import {
  pickTaskKinds,
  ROOM_SABOTAGES,
  ROOM_SABOTAGE_KINDS,
  ROOM_TASKS,
  ROOM_TASK_KINDS,
} from "@/data/tasks";

describe("Protocolo Tareas (F1): reparto", () => {
  it("reparte exactamente las tareas pedidas sin repetir especie", () => {
    const kinds = pickTaskKinds(3);
    expect(kinds).toHaveLength(3);
    expect(new Set(kinds).size).toBe(3);
    expect(kinds.every((kind) => ROOM_TASK_KINDS.includes(kind))).toBe(true);
  });

  it("soporta 1 tarea (Gratis) y acota entradas inválidas", () => {
    expect(pickTaskKinds(1)).toHaveLength(1);
    expect(pickTaskKinds(0)).toHaveLength(0);
    expect(pickTaskKinds(-2)).toHaveLength(0);
    expect(pickTaskKinds(99)).toHaveLength(ROOM_TASK_KINDS.length);
  });

  it("toda tarea tiene título y descripción", () => {
    for (const kind of ROOM_TASK_KINDS) {
      expect(ROOM_TASKS[kind].title.length).toBeGreaterThan(0);
      expect(ROOM_TASKS[kind].description.length).toBeGreaterThan(0);
    }
  });
});

describe("Sabotajes lite (F1 PRO)", () => {
  it("cada sabotaje tiene duración positiva y descripción", () => {
    for (const kind of ROOM_SABOTAGE_KINDS) {
      const meta = ROOM_SABOTAGES[kind];
      expect(meta.durationMs).toBeGreaterThan(0);
      expect(meta.title.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(0);
    }
  });
});
