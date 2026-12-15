/**
 * Generador de códigos QR local, sin dependencias ni red.
 *
 * Soporta el subconjunto que usa Imposter: modo byte (UTF-8), corrección de
 * errores nivel M y versiones 1 a 6 (hasta 106 bytes), suficiente para los
 * enlaces de invitación y de compartir. La implementación sigue la norma
 * ISO/IEC 18004 (patrones de función, Reed-Solomon sobre GF(256), enmascarado
 * y selección de máscara por penalidad).
 */

export interface QrMatrix {
  /** Versión del QR (1..6). */
  version: number;
  /** Máscara elegida (0..7). */
  mask: number;
  /** Tamaño en módulos por lado (21, 25, ... ). */
  size: number;
  /** `modules[row][col]`: true = módulo oscuro. */
  modules: boolean[][];
}

interface VersionSpec {
  /** Codewords totales (datos + corrección) de la versión. */
  totalCodewords: number;
  /** Codewords de datos con corrección M. */
  dataCodewords: number;
  /** Bloques Reed-Solomon con corrección M. */
  blocks: number;
  /** Centros de los patrones de alineación (en coordenadas de módulo). */
  alignment: number[];
}

// Tablas fijas para versiones 1..6 con corrección de errores M.
const VERSION_SPECS: Record<number, VersionSpec> = {
  1: { totalCodewords: 26, dataCodewords: 16, blocks: 1, alignment: [] },
  2: { totalCodewords: 44, dataCodewords: 28, blocks: 1, alignment: [6, 18] },
  3: { totalCodewords: 70, dataCodewords: 44, blocks: 1, alignment: [6, 22] },
  4: { totalCodewords: 100, dataCodewords: 64, blocks: 2, alignment: [6, 26] },
  5: { totalCodewords: 134, dataCodewords: 86, blocks: 2, alignment: [6, 30] },
  6: { totalCodewords: 172, dataCodewords: 108, blocks: 4, alignment: [6, 34] },
};

const MAX_VERSION = 6;
/** Bits de cabecera en modo byte: 4 de modo + 8 de longitud (versiones 1..9). */
const BYTE_HEADER_BITS = 12;

function utf8Bytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function pickVersion(byteLength: number): number {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    const spec = VERSION_SPECS[version]!;
    const capacityBits = spec.dataCodewords * 8 - BYTE_HEADER_BITS;
    if (byteLength * 8 <= capacityBits) return version;
  }
  throw new Error("Texto demasiado largo para el QR local (máx. 106 bytes).");
}

// ---------------------------------------------------------------------------
// Reed-Solomon sobre GF(256) con polinomio primitivo 0x11D.
// ---------------------------------------------------------------------------

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j]!, root);
      if (j + 1 < degree) result[j] = result[j]! ^ result[j + 1]!;
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = divisor.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, index) => {
      result[index] = result[index]! ^ gfMultiply(coef, factor);
    });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Bits de datos
// ---------------------------------------------------------------------------

function buildDataCodewords(text: string, version: number): number[] {
  const spec = VERSION_SPECS[version]!;
  const bytes = utf8Bytes(text);
  const bits: number[] = [];
  const appendBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };

  appendBits(0x4, 4); // modo byte
  appendBits(bytes.length, 8);
  for (const byte of bytes) appendBits(byte, 8);

  const capacityBits = spec.dataCodewords * 8;
  const terminator = Math.min(4, capacityBits - bits.length);
  appendBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j]!;
    codewords.push(value);
  }
  for (let pad = 0xec; codewords.length < spec.dataCodewords; pad ^= 0xec ^ 0x11) {
    codewords.push(pad);
  }
  return codewords;
}

function interleaveWithEcc(dataCodewords: number[], version: number): number[] {
  const spec = VERSION_SPECS[version]!;
  const blockCount = spec.blocks;
  const dataPerBlock = spec.dataCodewords / blockCount;
  const eccPerBlock = (spec.totalCodewords - spec.dataCodewords) / blockCount;
  const divisor = rsDivisor(eccPerBlock);

  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  for (let b = 0; b < blockCount; b += 1) {
    const block = dataCodewords.slice(b * dataPerBlock, (b + 1) * dataPerBlock);
    dataBlocks.push(block);
    eccBlocks.push(rsRemainder(block, divisor));
  }

  const result: number[] = [];
  for (let i = 0; i < dataPerBlock; i += 1) {
    for (const block of dataBlocks) result.push(block[i]!);
  }
  for (let i = 0; i < eccPerBlock; i += 1) {
    for (const block of eccBlocks) result.push(block[i]!);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Matriz
// ---------------------------------------------------------------------------

function buildFunctionMap(version: number, size: number): boolean[][] {
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const mark = (x: number, y: number) => {
    if (x >= 0 && x < size && y >= 0 && y < size) isFunction[y]![x] = true;
  };

  // Buscadores 7x7 + separadores (8x8 con borde).
  for (const [cx, cy] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const) {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) mark(cx + dx, cy + dy);
    }
  }

  // Temporización (fila y columna 6).
  for (let i = 0; i < size; i += 1) {
    mark(6, i);
    mark(i, 6);
  }

  // Alineación.
  const centers = VERSION_SPECS[version]!.alignment;
  for (const cy of centers) {
    for (const cx of centers) {
      const overlapsFinder =
        (cx <= 8 && cy <= 8) || (cx <= 8 && cy >= size - 9) || (cx >= size - 9 && cy <= 8);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) mark(cx + dx, cy + dy);
      }
    }
  }

  // Zona de formato (dos copias) + módulo oscuro fijo.
  for (let i = 0; i <= 8; i += 1) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i += 1) {
    mark(size - 1 - i, 8);
    mark(8, size - 1 - i);
  }
  return isFunction;
}

function drawFunctionPatterns(modules: boolean[][], version: number, size: number): void {
  const set = (x: number, y: number, dark: boolean) => {
    modules[y]![x] = dark;
  };

  // Buscadores con separador.
  for (const [cx, cy] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const) {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || x >= size || y < 0 || y >= size) continue;
        const inner = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
        const dark =
          inner &&
          (dx === 0 ||
            dx === 6 ||
            dy === 0 ||
            dy === 6 ||
            (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
        set(x, y, dark);
      }
    }
  }

  // Temporización.
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    set(6, i, dark);
    set(i, 6, dark);
  }

  // Alineación (5x5 con centro oscuro).
  const centers = VERSION_SPECS[version]!.alignment;
  for (const cy of centers) {
    for (const cx of centers) {
      const overlapsFinder =
        (cx <= 8 && cy <= 8) || (cx <= 8 && cy >= size - 9) || (cx >= size - 9 && cy <= 8);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const dark = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
          set(cx + dx, cy + dy, dark);
        }
      }
    }
  }
}

function drawFormatBits(modules: boolean[][], size: number, mask: number): void {
  // Nivel M = 00; el BCH se calcula con el generador 0x537 y se aplica 0x5412.
  const data = (0 << 3) | mask;
  let remainder = data;
  for (let i = 0; i < 10; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  const bits = ((data << 10) | remainder) ^ 0x5412;
  const bit = (i: number) => ((bits >>> i) & 1) !== 0;

  // Copia 1 (alrededor del buscador superior izquierdo).
  for (let i = 0; i <= 5; i += 1) modules[i]![8] = bit(i);
  modules[7]![8] = bit(6);
  modules[8]![8] = bit(7);
  modules[8]![7] = bit(8);
  for (let i = 9; i < 15; i += 1) modules[8]![14 - i] = bit(i);

  // Copia 2 (inferior izquierda + superior derecha) y módulo oscuro fijo.
  for (let i = 0; i < 8; i += 1) modules[8]![size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i += 1) modules[size - 15 + i]![8] = bit(i);
  modules[size - 8]![8] = true;
}

function placeData(
  modules: boolean[][],
  size: number,
  isFunction: boolean[][],
  codewords: number[],
): void {
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y]![x] && bitIndex < totalBits) {
          modules[y]![x] = ((codewords[bitIndex >>> 3]! >>> (7 - (bitIndex & 7))) & 1) !== 0;
          bitIndex += 1;
        }
      }
    }
  }
}

function maskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function applyMask(
  modules: boolean[][],
  size: number,
  isFunction: boolean[][],
  mask: number,
): void {
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!isFunction[y]![x] && maskBit(mask, x, y)) {
        modules[y]![x] = !modules[y]![x];
      }
    }
  }
}

function penaltyScore(modules: boolean[][], size: number): number {
  let penalty = 0;

  // Regla 1: rachas de 5+ módulos iguales en filas y columnas.
  const linePenalty = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i < size; i += 1) {
      if (get(i) === get(i - 1)) {
        run += 1;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  };
  for (let y = 0; y < size; y += 1) linePenalty((i) => modules[y]![i]!);
  for (let x = 0; x < size; x += 1) linePenalty((i) => modules[i]![x]!);

  // Regla 2: bloques 2x2 del mismo color.
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = modules[y]![x];
      if (
        color === modules[y]![x + 1] &&
        color === modules[y + 1]![x] &&
        color === modules[y + 1]![x + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Regla 3: patrón 1:1:3:1:1 con 4 claros a un lado (buscador-like).
  const finderLike = [true, false, true, true, true, false, true];
  const matchesFinderLike = (values: boolean[]) => {
    for (let i = 0; i < 7; i += 1) if (values[i] !== finderLike[i]) return false;
    const before = values.slice(0, 4);
    const after = values.slice(values.length - 4);
    const allLight = (arr: boolean[]) => arr.every((v) => !v);
    return allLight(before) || allLight(after);
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x <= size - 11; x += 1) {
      const window: boolean[] = [];
      for (let k = 0; k < 11; k += 1) window.push(modules[y]![x + k]!);
      if (matchesFinderLike(window.slice(0, 7)) && window.slice(7).every((v) => !v)) penalty += 40;
      if (window.slice(0, 4).every((v) => !v) && matchesFinderLike(window.slice(4))) penalty += 40;
    }
  }
  for (let x = 0; x < size; x += 1) {
    for (let y = 0; y <= size - 11; y += 1) {
      const window: boolean[] = [];
      for (let k = 0; k < 11; k += 1) window.push(modules[y + k]![x]!);
      if (matchesFinderLike(window.slice(0, 7)) && window.slice(7).every((v) => !v)) penalty += 40;
      if (window.slice(0, 4).every((v) => !v) && matchesFinderLike(window.slice(4))) penalty += 40;
    }
  }

  // Regla 4: proporción de módulos oscuros (50% ± 5).
  let dark = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) if (modules[y]![x]) dark += 1;
  }
  const total = size * size;
  const percent = Math.round((dark * 1000) / total) / 10;
  penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return penalty;
}

/** Genera la matriz QR completa para `text` (modo byte, corrección M). */
export function encodeQr(text: string): QrMatrix {
  const bytes = utf8Bytes(text);
  const version = pickVersion(bytes.length);
  const spec = VERSION_SPECS[version]!;
  const size = 17 + version * 4;

  const dataCodewords = buildDataCodewords(text, version);
  const codewords = interleaveWithEcc(dataCodewords, version);

  const isFunction = buildFunctionMap(version, size);

  let best: { mask: number; modules: boolean[][]; penalty: number } | null = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    drawFunctionPatterns(modules, version, size);
    drawFormatBits(modules, size, mask);
    placeData(modules, size, isFunction, codewords);
    applyMask(modules, size, isFunction, mask);
    const penalty = penaltyScore(modules, size);
    if (!best || penalty < best.penalty) best = { mask, modules, penalty };
  }

  return { version, mask: best!.mask, size, modules: best!.modules };
}
