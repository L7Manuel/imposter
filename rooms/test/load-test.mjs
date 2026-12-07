// Prueba de carga M2: N clientes WebSocket deambulan durante D segundos y
// reportan snaps recibidos, jitter p95 y kicks. Requiere `wrangler dev` en
// rooms/ (ws://localhost:8788). Uso: node test/load-test.mjs [clientes] [segundos]

import { WebSocket } from "ws";

const URL_BASE = "ws://localhost:8788/ws?room=";
const ROOM = "TEST" + Math.floor(Math.random() * 9000 + 1000);
const N = Number(process.argv[2] ?? 15);
const DURATION_S = Number(process.argv[3] ?? 60);
const BROTY_COLORS = [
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
];

// Zonas caminables (copia de src/map.ts): deriva aleatoria validada localmente.
const RECTS = [
  [90, 140, 340, 200],
  [90, 420, 340, 170],
  [90, 660, 340, 170],
  [520, 140, 300, 150],
  [900, 140, 300, 150],
  [1290, 140, 220, 250],
  [1290, 450, 220, 160],
  [900, 660, 610, 170],
  [430, 200, 90, 56],
  [820, 200, 80, 56],
  [1200, 200, 90, 56],
  [430, 480, 860, 56],
  [430, 256, 56, 440],
  [820, 256, 56, 404],
  [1200, 256, 56, 404],
  [430, 690, 470, 56],
  [1194, 610, 96, 56],
];

function randomPoint() {
  const [x, y, w, h] = RECTS[Math.floor(Math.random() * RECTS.length)];
  return { x: x + 20 + Math.random() * (w - 40), y: y + 20 + Math.random() * (h - 40) };
}

function makeClient(i) {
  return new Promise((resolve) => {
    const stats = {
      id: i,
      snaps: 0,
      joins: 0,
      kicks: null,
      latencies: [],
      lastSnapAt: 0,
      jitterSamples: [],
      errors: [],
    };
    const ws = new WebSocket(URL_BASE + ROOM);
    let selfId = null;
    let target = null;
    let pos = null;

    const pickTarget = () => {
      target = randomPoint();
    };

    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          t: "hello",
          proto: "imposter-rooms/v1",
          room: ROOM,
          name: "Bot" + i,
          color: BROTY_COLORS[i % BROTY_COLORS.length],
        }),
      );
    });

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.t === "welcome") {
        selfId = msg.selfId;
        const me = msg.players.find((p) => p.id === selfId);
        pos = { x: me.x, y: me.y };
        pickTarget();
        ws.send(JSON.stringify({ t: "ping", ts: Date.now() }));
      } else if (msg.t === "snap") {
        stats.snaps += 1;
        const now = Date.now();
        if (stats.lastSnapAt > 0) {
          stats.jitterSamples.push(now - stats.lastSnapAt);
        }
        stats.lastSnapAt = now;
      } else if (msg.t === "join") {
        stats.joins += 1;
      } else if (msg.t === "pong") {
        stats.latencies.push(Date.now() - msg.ts);
        setTimeout(() => {
          if (ws.readyState === 1) ws.send(JSON.stringify({ t: "ping", ts: Date.now() }));
        }, 1000);
      } else if (msg.t === "kick") {
        stats.kicks = msg.reason;
      }
    });

    ws.on("error", (err) => stats.errors.push(String(err)));

    // Movimiento a ~20 Hz hacia el objetivo, 190 px/s.
    const moveTimer = setInterval(() => {
      if (!pos || !target || selfId === null || ws.readyState !== 1) return;
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        pickTarget();
        return;
      }
      const step = 190 / 20;
      pos.x += (dx / d) * step;
      pos.y += (dy / d) * step;
      ws.send(JSON.stringify({ t: "move", seq: stats.snaps, x: pos.x, y: pos.y }));
    }, 50);

    setTimeout(() => {
      clearInterval(moveTimer);
      try {
        ws.close();
      } catch {}
      setTimeout(() => resolve(stats), 300);
    }, DURATION_S * 1000);
  });
}

console.log(`Sala ${ROOM}: ${N} clientes durante ${DURATION_S}s...`);
const t0 = Date.now();
const all = await Promise.all(Array.from({ length: N }, (_, i) => makeClient(i)));
const wallMs = Date.now() - t0;

const total = all.reduce((a, s) => a + s.snaps, 0);
const kicks = all.filter((s) => s.kicks);
const errors = all.filter((s) => s.errors.length > 0);
const jitters = all.flatMap((s) => s.jitterSamples).sort((a, b) => a - b);
const p95 = jitters.length ? jitters[Math.floor(jitters.length * 0.95)] : 0;
const lats = all.flatMap((s) => s.latencies).sort((a, b) => a - b);
const latP95 = lats.length ? lats[Math.floor(lats.length * 0.95)] : 0;
const expected = DURATION_S * 20;

console.log("--- Resultado ---");
console.log(`snaps totales: ${total} (esperados ~${expected * N})`);
console.log(`snaps/cliente (media): ${(total / N).toFixed(0)} de ~${expected}`);
console.log(`jitter p95 entre snaps: ${p95} ms (esperado ~50)`);
console.log(`latencia ping p95: ${latP95} ms`);
console.log(
  `kicks: ${kicks.length}${kicks.length ? " -> " + kicks.map((k) => `#${k.id}:${k.kicks}`).join(", ") : ""}`,
);
console.log(`errores ws: ${errors.length}`);
console.log(`muro: ${(wallMs / 1000).toFixed(1)}s`);
