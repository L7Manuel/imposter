// Entrypoint del Worker imposter-rooms (M2, solo desarrollo local).
// Rutas:
//   GET  /health       -> estado del worker
//   POST /room         -> {code} valida formato y confirma que la sala es accesible
//   GET  /ws?room=XXXX -> upgrade WebSocket (proxied al Durable Object de la sala)

import { RoomDO } from "./room-do";
import { ROOM_CODE_RE, TICK_RATE, MAX_PLAYERS, PROTO_VERSION } from "./protocol";

export { RoomDO };

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
}

function sanitizeRoomCode(raw: string | null): string | null {
  if (!raw) return null;
  const code = raw.toUpperCase().trim();
  return ROOM_CODE_RE.test(code) ? code : null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        proto: PROTO_VERSION,
        tickRate: TICK_RATE,
        maxPlayers: MAX_PLAYERS,
      });
    }

    if (url.pathname === "/room" && request.method === "POST") {
      let body: { code?: unknown } = {};
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "JSON inválido" }, { status: 400 });
      }
      const code = sanitizeRoomCode(String(body.code ?? ""));
      if (!code) {
        return Response.json(
          { error: "código de sala inválido (4-12 letras/números)" },
          { status: 400 },
        );
      }
      // Tocar el DO lo materializa; el estado real vive en memoria.
      const id = env.ROOM.idFromName(code);
      await env.ROOM.get(id).fetch("https://do/healthz");
      return Response.json({ ok: true, room: code });
    }

    if (url.pathname === "/ws") {
      const code = sanitizeRoomCode(url.searchParams.get("room"));
      if (!code) {
        return Response.json({ error: "código de sala inválido" }, { status: 400 });
      }
      const id = env.ROOM.idFromName(code);
      const stub = env.ROOM.get(id);
      return stub.fetch(request);
    }

    return Response.json({ error: "not found" }, { status: 404 });
  },
};
