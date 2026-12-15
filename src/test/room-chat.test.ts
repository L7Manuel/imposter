// @vitest-environment node
import { describe, expect, it } from "vitest";

import { appendRoomChatMessage, CHAT_MAX_LENGTH } from "@/lib/room-server";
import type { RoomChatMessage, RoomPlayer } from "@/lib/room-server";

function makeRoom() {
  const players: RoomPlayer[] = [
    { id: "p1", name: "Ana", isHost: true, joinedAt: 1, votedForIndex: null },
    { id: "p2", name: "Luis", isHost: false, joinedAt: 2, votedForIndex: null },
  ];
  const chat: RoomChatMessage[] = [];
  return { players, chat };
}

describe("Chat de sala", () => {
  it("agrega el mensaje con el nombre del jugador", () => {
    const room = makeRoom();
    const res = appendRoomChatMessage(room, "p1", "  hola   gente  ", 1000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.message.name).toBe("Ana");
    expect(res.message.text).toBe("hola gente");
    expect(room.chat).toHaveLength(1);
  });

  it("rechaza a quien no está en la sala", () => {
    const room = makeRoom();
    const res = appendRoomChatMessage(room, "intruso", "hola", 1000);
    expect(res.ok).toBe(false);
    expect(room.chat).toHaveLength(0);
  });

  it("rechaza mensajes vacíos o solo espacios", () => {
    const room = makeRoom();
    expect(appendRoomChatMessage(room, "p1", "   ", 1000).ok).toBe(false);
    expect(appendRoomChatMessage(room, "p1", "\u0000\u0007", 1000).ok).toBe(false);
  });

  it("acota la longitud máxima sin partir emojis", () => {
    const room = makeRoom();
    const res = appendRoomChatMessage(room, "p1", "😀".repeat(300), 1000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(Array.from(res.message.text).length).toBe(CHAT_MAX_LENGTH);
    expect(res.message.text).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it("anti-spam: un mismo jugador no puede escribir dos veces en 1,5 s", () => {
    const room = makeRoom();
    expect(appendRoomChatMessage(room, "p1", "uno", 1000).ok).toBe(true);
    expect(appendRoomChatMessage(room, "p1", "dos", 1500).ok).toBe(false);
    expect(appendRoomChatMessage(room, "p1", "tres", 2600).ok).toBe(true);
    // Otro jugador no está limitado por el anterior.
    expect(appendRoomChatMessage(room, "p2", "hola", 1000).ok).toBe(true);
  });

  it("conserva solo los últimos 40 mensajes", () => {
    const room = makeRoom();
    for (let i = 0; i < 45; i += 1) {
      appendRoomChatMessage(room, "p1", `msg ${i}`, 1000 + i * 2000);
    }
    expect(room.chat).toHaveLength(40);
    expect(room.chat[0]?.text).toBe("msg 5");
    expect(room.chat[39]?.text).toBe("msg 44");
  });
});
