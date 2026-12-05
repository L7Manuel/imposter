// Durable Object: una instancia por sala. Estado en memoria, tick 20 Hz.
// API clásica ws.accept() (sin hibernación): el DO permanece en memoria
// mientras haya conexiones abiertas y el setInterval corre con fiabilidad.

import { DurableObject } from "cloudflare:workers";
import { canStand, spawnFor } from "./map";
import {
  ClientMsg,
  JOIN_RADIUS_PX,
  MAX_PLAYERS,
  MAX_SPEED_PX_S,
  MOVE_MIN_INTERVAL_MS,
  PROTO_VERSION,
  PlayerInfo,
  ServerMsg,
  TICK_RATE,
  sanitizeColor,
  sanitizeName,
  parseClientMsg,
} from "./protocol";

interface Player {
  id: number;
  name: string;
  color: string;
  ws: WebSocket;
  x: number;
  y: number;
  // null hasta el primer move aceptado: el join no debe medirse contra la velocidad máx.
  lastMoveAt: number | null;
  alive: boolean;
}

export class RoomDO extends DurableObject {
  private players = new Map<number, Player>();
  private nextId = 1;
  private tickCount = 0;
  private interval: ReturnType<typeof setInterval> | null = null;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/healthz") {
      return Response.json({ ok: true, players: this.players.size });
    }
    if (url.pathname === "/ws") {
      if (this.players.size >= MAX_PLAYERS) {
        return Response.json({ error: "sala llena" }, { status: 503 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.attach(server as WebSocket);
      return new Response(null, { status: 101, webSocket: client as WebSocket });
    }
    return Response.json({ error: "not found" }, { status: 404 });
  }

  private attach(ws: WebSocket): void {
    ws.accept();
    const conn = { ws, alive: true };
    ws.addEventListener("message", (event) => {
      this.onMessage(conn, event.data as string);
    });
    ws.addEventListener("close", () => {
      conn.alive = false;
      this.dropPending(conn.ws);
    });
    ws.addEventListener("error", () => {
      conn.alive = false;
      this.dropPending(conn.ws);
    });
  }

  private onMessage(
    conn: { ws: WebSocket; alive: boolean },
    raw: string,
  ): void {
    const msg = parseClientMsg(raw);
    if (!msg) return;

    if (msg.t === "hello") {
      this.handleHello(conn, msg);
      return;
    }

    const player = this.findByWs(conn.ws);
    if (!player) return;

    if (msg.t === "ping") {
      this.send(player.ws, { t: "pong", ts: msg.ts });
      return;
    }

    if (msg.t === "move") {
      this.handleMove(player, msg.x, msg.y);
    }
  }

  private handleHello(
    conn: { ws: WebSocket; alive: boolean },
    msg: Extract<ClientMsg, { t: "hello" }>,
  ): void {
    // Re-hello de un ws ya identificado: se ignora.
    if (this.findByWs(conn.ws)) return;
    if (msg.proto !== PROTO_VERSION) {
      this.kickWs(conn.ws, "protocolo no soportado");
      return;
    }
    if (this.players.size >= MAX_PLAYERS) {
      this.kickWs(conn.ws, "sala llena");
      return;
    }

    const id = this.nextId++;
    const spawn = spawnFor(this.players.size);
    const player: Player = {
      id,
      name: sanitizeName(msg.name),
      color: sanitizeColor(msg.color),
      ws: conn.ws,
      x: spawn.x,
      y: spawn.y,
      lastMoveAt: null,
      alive: true,
    };
    this.players.set(id, player);

    const roster: PlayerInfo[] = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      x: Math.round(p.x),
      y: Math.round(p.y),
    }));
    this.send(player.ws, {
      t: "welcome",
      selfId: id,
      players: roster,
      tickRate: TICK_RATE,
    });
    this.broadcast({ t: "join", player: roster[roster.length - 1] }, id);

    if (!this.interval) {
      this.interval = setInterval(() => this.tick(), 1000 / TICK_RATE);
    }
  }

  private handleMove(player: Player, x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const now = Date.now();

    if (player.lastMoveAt === null) {
      // Primera posición tras el join: sin chequeo de velocidad, pero acotada a un
      // radio razonable alrededor del spawn (evita el teleport de bienvenida).
      const joinDist = Math.hypot(x - player.x, y - player.y);
      if (joinDist > JOIN_RADIUS_PX) {
        const k = JOIN_RADIUS_PX / joinDist;
        x = player.x + (x - player.x) * k;
        y = player.y + (y - player.y) * k;
      }
      if (!canStand(x, y)) return;
      player.x = x;
      player.y = y;
      player.lastMoveAt = now;
      return;
    }

    const dtMs = now - player.lastMoveAt;
    if (dtMs < MOVE_MIN_INTERVAL_MS) return; // anti-spam

    // Presupuesto de movimiento: la velocidad efectiva NUNCA supera MAX_SPEED_PX_S
    // en tiempo de servidor. Un teletransporte se clampa (rubber-band) en vez de
    // producir kick: tolera ráfagas de red/timers de móviles sin abrir la puerta
    // a cheats (la envolvente de velocidad es el anti-trampa).
    let nx = x;
    let ny = y;
    const dist = Math.hypot(nx - player.x, ny - player.y);
    const budget = MAX_SPEED_PX_S * (dtMs / 1000);
    if (dist > budget) {
      const k = budget / dist;
      nx = player.x + (nx - player.x) * k;
      ny = player.y + (ny - player.y) * k;
    }

    if (!canStand(nx, ny)) {
      player.lastMoveAt = now;
      return; // fuera de zona caminable: se conserva la última válida
    }

    player.x = nx;
    player.y = ny;
    player.lastMoveAt = now;
  }

  private tick(): void {
    this.tickCount += 1;
    const snap: Extract<ServerMsg, { t: "snap" }> = {
      t: "snap",
      tick: this.tickCount,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        x: Math.round(p.x),
        y: Math.round(p.y),
      })),
    };
    this.broadcast(snap);

    if (this.players.size === 0) {
      // Sala vacía: se detiene el tick; sin storage escrito, el DO se evicta solo.
      if (this.interval) {
        clearInterval(this.interval);
        this.interval = null;
      }
    }
  }

  private findByWs(ws: WebSocket): Player | undefined {
    for (const p of this.players.values()) {
      if (p.ws === ws) return p;
    }
    return undefined;
  }

  private dropPending(ws: WebSocket): void {
    const player = this.findByWs(ws);
    if (!player) {
      try {
        ws.close(1000, "bye");
      } catch {
        // ya cerrado
      }
      return;
    }
    this.players.delete(player.id);
    this.broadcast({ t: "leave", id: player.id });
  }

  private kick(player: Player, reason: string): void {
    this.send(player.ws, { t: "kick", reason });
    try {
      player.ws.close(4000, reason);
    } catch {
      // ya cerrado
    }
    this.players.delete(player.id);
    this.broadcast({ t: "leave", id: player.id });
  }

  private kickWs(ws: WebSocket, reason: string): void {
    this.send(ws, { t: "kick", reason });
    try {
      ws.close(4000, reason);
    } catch {
      // ya cerrado
    }
  }

  private send(ws: WebSocket, msg: ServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // socket cerrando: el evento close hará la limpieza
    }
  }

  private broadcast(msg: ServerMsg, exceptId?: number): void {
    const raw = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      try {
        p.ws.send(raw);
      } catch {
        // socket cerrando: el evento close hará la limpieza
      }
    }
  }
}
