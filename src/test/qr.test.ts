// @vitest-environment node
import { describe, expect, it } from "vitest";

import { encodeQr } from "@/lib/qr";

/**
 * Validaciones independientes del generador QR: estructura de patrones de
 * función, bits de formato (BCH), capacidad y recorrido de datos.
 */

/** Reconstruye qué módulos son de función (misma norma, implementación aparte). */
function functionMap(version: number, size: number): boolean[][] {
  const map = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const mark = (x: number, y: number) => {
    if (x >= 0 && x < size && y >= 0 && y < size) map[y]![x] = true;
  };
  // Buscadores + separadores.
  for (const [cx, cy] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const) {
    for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) mark(cx + dx, cy + dy);
  }
  // Temporización.
  for (let i = 0; i < size; i += 1) {
    mark(6, i);
    mark(i, 6);
  }
  // Alineación: centros [6, 18 + (v-2)*4], salvo los que pisan buscadores.
  const centers = version === 1 ? [] : [6, 18 + (version - 2) * 4];
  for (const cy of centers) {
    for (const cx of centers) {
      if ((cx <= 8 && cy <= 8) || (cx <= 8 && cy >= size - 9) || (cx >= size - 9 && cy <= 8)) {
        continue;
      }
      for (let dy = -2; dy <= 2; dy += 1)
        for (let dx = -2; dx <= 2; dx += 1) mark(cx + dx, cy + dy);
    }
  }
  // Formato (dos copias) + módulo oscuro.
  for (let i = 0; i <= 8; i += 1) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i += 1) {
    mark(size - 1 - i, 8);
    mark(8, size - 1 - i);
  }
  return map;
}

/** Capacidad de datos (bytes) por versión con corrección M. */
const BYTE_CAPACITY_M = [14, 26, 42, 62, 84, 106];
/** Bits de relleno al final de la matriz por versión. */
const REMAINDER_BITS = [0, 7, 7, 7, 7, 7];

describe("QR local: estructura", () => {
  it("las versiones se eligen por capacidad oficial en bytes (M)", () => {
    for (let version = 1; version <= 6; version += 1) {
      const capacity = BYTE_CAPACITY_M[version - 1]!;
      const qr = encodeQr("a".repeat(capacity));
      expect(qr.version).toBe(version);
      expect(qr.size).toBe(17 + version * 4);
    }
    expect(() => encodeQr("a".repeat(BYTE_CAPACITY_M[5]! + 1))).toThrow();
  });

  it("la zona de datos coincide con los codewords totales de cada versión", () => {
    const totalCodewords = [26, 44, 70, 100, 134, 172];
    for (let version = 1; version <= 6; version += 1) {
      const size = 17 + version * 4;
      const map = functionMap(version, size);
      let free = 0;
      for (let y = 0; y < size; y += 1)
        for (let x = 0; x < size; x += 1) if (!map[y]![x]) free += 1;
      expect(free).toBe(totalCodewords[version - 1]! * 8 + REMAINDER_BITS[version - 1]!);
    }
  });

  it("dibuja los buscadores y la temporización", () => {
    const qr = encodeQr("https://imposter.manu-07games.workers.dev/?sala=ABCD");
    const { modules, size } = qr;
    const finder = (cx: number, cy: number) => {
      for (let dy = 0; dy < 7; dy += 1) {
        for (let dx = 0; dx < 7; dx += 1) {
          const dark =
            dx === 0 ||
            dx === 6 ||
            dy === 0 ||
            dy === 6 ||
            (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
          expect(modules[cy + dy]![cx + dx], `finder ${cx},${cy} + ${dx},${dy}`).toBe(dark);
        }
      }
    };
    finder(0, 0);
    finder(size - 7, 0);
    finder(0, size - 7);
    for (let i = 8; i < size - 8; i += 1) {
      expect(modules[6]![i]).toBe(i % 2 === 0);
      expect(modules[i]![6]).toBe(i % 2 === 0);
    }
  });

  it("los bits de formato llevan BCH válido y nivel M en ambas copias", () => {
    const qr = encodeQr("hola imposter");
    const { modules, size, mask } = qr;

    const readCopy1 = () => {
      const bits: boolean[] = [];
      for (let i = 0; i <= 5; i += 1) bits.push(modules[i]![8]!);
      bits.push(modules[7]![8]!);
      bits.push(modules[8]![8]!);
      bits.push(modules[8]![7]!);
      for (let i = 9; i < 15; i += 1) bits.push(modules[8]![14 - i]!);
      return bits;
    };
    const readCopy2 = () => {
      const bits: boolean[] = [];
      for (let i = 0; i < 8; i += 1) bits.push(modules[8]![size - 1 - i]!);
      for (let i = 8; i < 15; i += 1) bits.push(modules[size - 15 + i]![8]!);
      return bits;
    };
    // Los bits se leen en orden LSB-primero (el bit i del valor de formato).
    const toValue = (bits: boolean[]) => bits.reduce((acc, b, i) => acc | ((b ? 1 : 0) << i), 0);

    const expectedData = mask; // nivel M = 00
    let rem = expectedData;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const expected = ((expectedData << 10) | rem) ^ 0x5412;

    expect(toValue(readCopy1())).toBe(expected);
    expect(toValue(readCopy2())).toBe(expected);
    expect(modules[size - 8]![8]).toBe(true);
  });

  it("los bloques Reed-Solomon tienen síndrome cero (ECC correcto)", () => {
    const qr = encodeQr("https://imposter.manu-07games.workers.dev/?sala=ABCD");
    const { modules, size, version, mask } = qr;
    const map = functionMap(version, size);
    const maskBit = (x: number, y: number) => {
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
    };
    const bits: number[] = [];
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!map[y]![x]) bits.push(modules[y]![x] !== maskBit(x, y) ? 1 : 0);
        }
      }
    }
    const total = [26, 44, 70, 100, 134, 172][version - 1]!;
    const codewords: number[] = [];
    for (let i = 0; i + 8 <= bits.length && codewords.length < total; i += 8) {
      let value = 0;
      for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j]!;
      codewords.push(value);
    }

    const dataCodewords = BYTE_CAPACITY_M[version - 1]! + 2;
    const blocks = [1, 1, 1, 2, 2, 4][version - 1]!;
    const perBlock = dataCodewords / blocks;
    const eccPerBlock = (total - dataCodewords) / blocks;
    const dataBlocks: number[][] = Array.from({ length: blocks }, () => []);
    const eccBlocks: number[][] = Array.from({ length: blocks }, () => []);
    for (let i = 0; i < perBlock; i += 1) {
      for (let b = 0; b < blocks; b += 1) dataBlocks[b]!.push(codewords[i * blocks + b]!);
    }
    const offset = perBlock * blocks;
    for (let i = 0; i < eccPerBlock; i += 1) {
      for (let b = 0; b < blocks; b += 1) eccBlocks[b]!.push(codewords[offset + i * blocks + b]!);
    }

    const gfMul = (x: number, y: number) => {
      let z = 0;
      for (let i = 7; i >= 0; i -= 1) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
      }
      return z & 0xff;
    };
    const gfPow = (exp: number) => {
      let result = 1;
      for (let i = 0; i < exp; i += 1) result = gfMul(result, 0x02);
      return result;
    };

    for (let b = 0; b < blocks; b += 1) {
      const block = [...dataBlocks[b]!, ...eccBlocks[b]!];
      for (let i = 0; i < eccPerBlock; i += 1) {
        const root = gfPow(i);
        let syndrome = 0;
        for (let j = 0; j < block.length; j += 1) {
          syndrome ^= gfMul(block[j]!, gfPow((i * (block.length - 1 - j)) % 255));
        }
        void root;
        expect(syndrome, `bloque ${b} síndrome ${i}`).toBe(0);
      }
    }
  });

  it("el recorrido de datos desenmascara y recupera exactamente el texto", () => {
    const text = "https://imposter.manu-07games.workers.dev/?sala=ABCD";
    const qr = encodeQr(text);
    const { modules, size, version, mask } = qr;
    const map = functionMap(version, size);

    const maskBit = (x: number, y: number) => {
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
    };

    const bits: number[] = [];
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!map[y]![x]) bits.push(modules[y]![x] !== maskBit(x, y) ? 1 : 0);
        }
      }
    }

    // Cabecera: modo byte (0100) + longitud de 8 bits.
    // El flujo de la matriz está intercalado por bloques Reed-Solomon: se
    // des-intercala antes de interpretar los codewords de datos.
    const dataCodewords = BYTE_CAPACITY_M[version - 1]! + 2;
    const blocks = [1, 1, 1, 2, 2, 4][version - 1]!;
    const codewords: number[] = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      let value = 0;
      for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j]!;
      codewords.push(value);
    }
    const perBlock = dataCodewords / blocks;
    const blockArrays: number[][] = Array.from({ length: blocks }, () => []);
    for (let i = 0; i < perBlock; i += 1) {
      for (let b = 0; b < blocks; b += 1) blockArrays[b]!.push(codewords[i * blocks + b]!);
    }
    const dataBytes: number[] = blockArrays.flat();
    const dataBits: number[] = [];
    for (const byte of dataBytes) for (let j = 7; j >= 0; j -= 1) dataBits.push((byte >>> j) & 1);

    const take = (n: number) => {
      let value = 0;
      for (let i = 0; i < n; i += 1) value = (value << 1) | dataBits.shift()!;
      return value;
    };
    expect(take(4)).toBe(0x4);
    const length = take(8);
    const expected = Array.from(new TextEncoder().encode(text));
    expect(length).toBe(expected.length);
    const decoded: number[] = [];
    for (let i = 0; i < length; i += 1) decoded.push(take(8));
    expect(decoded).toEqual(expected);
  });
});
