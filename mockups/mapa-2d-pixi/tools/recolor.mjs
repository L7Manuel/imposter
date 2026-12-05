// Herramienta local (mockup, no producción):
// genera las 15 variantes de color de Smeall a partir del PNG rojo.
// - Recolorea solo píxeles del cuerpo rojo (matiz rojo + saturación alta).
//   Carita crema, hoja verde, ojos, brillo y contorno oscuro quedan intactos.
// - Elimina el fondo azul con transparencia (keying por distancia de color).
// Uso: node mockups/mapa-2d-pixi/tools/recolor.mjs
import { PNG } from "pngjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, "assets", "smeall-red.png");
const outDir = path.join(root, "assets", "colors");
fs.mkdirSync(outDir, { recursive: true });

// nombre -> { hex } | { mode: "gray" } | { mode: "black" }
const COLORS = [
  ["red", { hex: 0xe53935 }],
  ["orange", { hex: 0xfb923c }],
  ["yellow", { hex: 0xfacc15 }],
  ["lime", { hex: 0x84cc16 }],
  ["green", { hex: 0x22c55e }],
  ["mint", { hex: 0x2dd4bf }],
  ["cyan", { hex: 0x06b6d4 }],
  ["blue", { hex: 0x3b82f6 }],
  ["indigo", { hex: 0x6366f1 }],
  ["violet", { hex: 0x8b5cf6 }],
  ["purple", { hex: 0xa855f7 }],
  ["pink", { hex: 0xec4899 }],
  ["rose", { hex: 0xf472b6 }],
  ["gray", { mode: "gray" }],
  ["black", { mode: "black" }],
];

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

const base = PNG.sync.read(fs.readFileSync(src));
const { width: W, height: H, data: D } = base;

// Color de fondo = esquina superior izquierda.
const br = D[0],
  bg = D[1],
  bb = D[2];
const KEY_T = 70; // distancia para alpha 0
const KEY_F = 30; // franja de suavizado

function isBody(h, s, l) {
  const hueRed = h < 22 || h > 338;
  return hueRed && s > 0.5 && l > 0.3;
}

for (const [name, cfg] of COLORS) {
  const out = new PNG({ width: W, height: H });
  let targetHue = 0;
  if (cfg.hex !== undefined) {
    const r = (cfg.hex >> 16) & 255,
      g = (cfg.hex >> 8) & 255,
      b = cfg.hex & 255;
    targetHue = rgbToHsl(r, g, b)[0];
  }
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const r = D[o],
      g = D[o + 1],
      b = D[o + 2];
    const [h, s, l] = rgbToHsl(r, g, b);
    let nr = r,
      ng = g,
      nb = b;
    if (isBody(h, s, l)) {
      if (cfg.mode === "gray") {
        const nl = Math.min(1, l * 1.02);
        [nr, ng, nb] = hslToRgb(h, s * 0.08, nl);
      } else if (cfg.mode === "black") {
        [nr, ng, nb] = hslToRgb(h, s * 0.35, l * 0.32);
      } else {
        [nr, ng, nb] = hslToRgb(targetHue, s, l);
      }
    }
    // Keying del fondo (solo alpha; el cuerpo nunca es azul marino).
    const dist = Math.sqrt((r - br) ** 2 + (g - bg) ** 2 + (b - bb) ** 2);
    let alpha = 255;
    if (dist < KEY_T)
      alpha = dist < KEY_T - KEY_F ? 0 : Math.round(((dist - (KEY_T - KEY_F)) / KEY_F) * 255);
    out.data[o] = nr;
    out.data[o + 1] = ng;
    out.data[o + 2] = nb;
    out.data[o + 3] = alpha;
  }
  fs.writeFileSync(path.join(outDir, `smeall-${name}.png`), PNG.sync.write(out));
  console.log(`ok smeall-${name}.png`);
}

// Montaje de verificación (fondo oscuro, 5 columnas).
const cols = 5,
  rows = 3,
  cell = 320;
const mont = new PNG({ width: cols * cell, height: rows * cell });
for (let i = 0; i < mont.data.length; i += 4) {
  mont.data[i] = 13;
  mont.data[i + 1] = 18;
  mont.data[i + 2] = 32;
  mont.data[i + 3] = 255;
}
COLORS.forEach(([name], idx) => {
  const img = PNG.sync.read(fs.readFileSync(path.join(outDir, `smeall-${name}.png`)));
  const cx = (idx % cols) * cell,
    cy = Math.floor(idx / cols) * cell;
  const sc = Math.min(cell / img.width, cell / img.height) * 0.92;
  const dw = Math.round(img.width * sc),
    dh = Math.round(img.height * sc);
  const ox = cx + (cell - dw) / 2,
    oy = cy + (cell - dh) / 2;
  for (let y = 0; y < dh; y++)
    for (let x = 0; x < dw; x++) {
      const sx = Math.floor(x / sc),
        sy = Math.floor(y / sc);
      const so = (sy * img.width + sx) * 4;
      const a = img.data[so + 3] / 255;
      if (a === 0) continue;
      const mo = ((oy + y) * mont.width + (ox + x)) * 4;
      mont.data[mo] = img.data[so] * a + mont.data[mo] * (1 - a);
      mont.data[mo + 1] = img.data[so + 1] * a + mont.data[mo + 1] * (1 - a);
      mont.data[mo + 2] = img.data[so + 2] * a + mont.data[mo + 2] * (1 - a);
    }
});
fs.writeFileSync(path.join(outDir, "_montage.png"), PNG.sync.write(mont));
console.log("ok _montage.png");
