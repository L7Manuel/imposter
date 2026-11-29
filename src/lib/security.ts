/**
 * Módulo de Seguridad Compartido (client-safe) — Imposter
 *
 * A partir de P0-2, todo el material que permite FORJAR credenciales (sales,
 * sellos, semillas de cifrado) vive en `src/lib/security-server.ts` y jamás
 * llega al bundle del navegador. Este archivo solo contiene:
 *
 * 1. Hashing SHA-256 puro (RFC 6234) sin dependencias externas.
 * 2. Constantes y tipos compartidos (STORAGE_KEYS, hashes VIP, duraciones).
 * 3. Parseo sin secretos de tokens emitidos por el servidor (PurchaseToken).
 * 4. Clasificación local de la sesión PRO guardada (anti-residuos, sin secretos).
 * 5. Sanitización estricta de JSON al importar categorías personalizadas (Anti-XSS).
 *
 * La validez REAL de cualquier token la confirma el servidor (security-server.ts);
 * la clasificación local solo decide qué se muestra en la UI mientras el servidor
 * no diga lo contrario.
 */

const K: number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256(ascii: string): string {
  const utf8 = unescape(encodeURIComponent(ascii));
  const words: number[] = [];
  const asciiBitLength = utf8.length * 8;

  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] = (words[i >> 2] ?? 0) | ((utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8));
  }
  words[utf8.length >> 2] = (words[utf8.length >> 2] ?? 0) | (0x80 << (24 - (utf8.length % 4) * 8));
  words[(((utf8.length + 8) >> 6) << 4) + 15] = asciiBitLength;

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array<number>(64);

  for (let j = 0; j < words.length; j += 16) {
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;

    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = words[j + i] ?? 0;
      } else {
        const gamma0x = w[i - 15]!;
        const gamma0 = rotr(7, gamma0x) ^ rotr(18, gamma0x) ^ (gamma0x >>> 3);
        const gamma1x = w[i - 2]!;
        const gamma1 = rotr(17, gamma1x) ^ rotr(19, gamma1x) ^ (gamma1x >>> 10);
        w[i] = (w[i - 16]! + gamma0 + w[i - 7]! + gamma1) | 0;
      }

      const ch = (e & f) ^ (~e & g);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const sigma0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const sigma1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);

      const t1 = (h + sigma1 + ch + K[i]! + w[i]!) | 0;
      const t2 = (sigma0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => (v >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

// 10 Cupones VIP de 1 solo uso para sujetos de prueba (#01 a #10).
// Son HASHES públicos de verificación (no permiten forjar nada): el cliente los
// usa para mapear índice/número de cupón y pintar estados en la UI.
export const VIP_COUPON_HASHES_ORDERED = [
  "2cdab88d098bfede40e38a9111c08f70168be515988fe433de30ff6a83ed5b78", // #01 (Ivana)
  "64dcfd5399ddc201e6e6d0b97d850858bd1fd57c65829d38442d2c6b7810a981", // #02
  "6e9d8dee0ef7f4ef50b36867d0bffcfee63ed07f54aaae9f938056e381386e22", // #03
  "3838a6eb765ea62076919c582f173b04e12191b92676e5c483e727343476e3fa", // #04
  "f97978c09cc314b1c8f8f309df08c60afc4895ccdf6d2271300eed85ab1dae12", // #05
  "e1b7e9b125c1c1357499a748d284798ac91e735cf756f8db031aa9ccf14be9e1", // #06
  "6664b2fdb0d124ba6edceb067967bfb0294f4329bedc0fceae5ea095d81e94a6", // #07
  "5426e534150f74c93852bf59eff2c617f6f81e5bc216c3d70fbeb21e2597843c", // #08
  "e87a979d3088ad7386aad2495a65a962b472d0066e8ea4d828be2607b58abfb8", // #09
  "742a2aec39167520bf37f1335d5c01535910e17906212bb71a87ecd6fb56f9fe", // #10
];

export const TESTER_COUPON_DURATION_MS = 48 * 60 * 60 * 1000; // 48 horas (2 días)
export const GUEST_PASS_DURATION_MS = 24 * 60 * 60 * 1000; // 24 horas (Pase Embajador)

export const STORAGE_KEYS = {
  CEO_TOKEN: "impostor-ceo-token",
  CEO_ACTIVE_HASH: "impostor-ceo-active-hash",
  PRO_TOKEN: "impostor-pro-token",
  PRO_EXPIRES: "impostor-pro-expires",
  USED_COUPONS: "impostor-used-coupons",
  COUPON_NAMES: "impostor-coupon-names",
  DISCORD_WEBHOOK: "impostor-discord-webhook",
  FOUNDER_NUMBER: "impostor-founder-number",
  FOUNDER_CODE: "impostor-founder-code",
  PAYMENT_CONFIG: "impostor-payment-config",
} as const;

export type AccessCodeRole =
  "ceo" | "vip_unlimited" | "vip_single" | "founder" | "guest_pass" | "already_used" | null;

export interface AccessCodeVerificationResult {
  role: AccessCodeRole;
  token: string | null;
  couponIdHash: string | null;
  meta?: {
    founderNumber?: number;
    passIndex?: number;
  };
}

export interface PurchaseTokenInfo {
  /** true = vitalicio, false = con vencimiento, null = formato antiguo (sin datos embebidos). */
  permanent: boolean | null;
  /** ms de expiración para tokens con vencimiento; null en vitalicios/antiguos. */
  expiresAt: number | null;
}

export interface LocalProSession {
  /** La UI muestra PRO con este token mientras el servidor no lo contradiga. */
  valid: boolean;
  /** ms de vencimiento, o null si es vitalicio / indefinido. */
  expiresAt: number | null;
  /** true si el formato es antiguo y el servidor debería re-emitirlo (migración). */
  legacy: boolean;
}

/**
 * Parsea un token de compra emitido por el servidor SIN verificar su sello
 * (verificar exige el secreto, que ya no vive en el cliente). La autenticidad
 * la garantiza el servidor al emitirlo y la re-confirma en cada llamada RPC.
 */
export function parsePurchaseToken(token: string | null): PurchaseTokenInfo | null {
  if (!token || typeof token !== "string" || token.length !== 64) return null;
  const kind = token[8];
  if (kind !== "P" && kind !== "T") {
    return { permanent: null, expiresAt: null };
  }
  if (kind === "P") {
    return { permanent: true, expiresAt: null };
  }
  const seconds = parseInt(token.slice(9, 19), 16);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return { permanent: false, expiresAt: seconds * 1000 };
}

/** Marca local que acredita que este dispositivo ya canjeó un Pase Fundador vitalicio. */
function hasLocalFounderMarker(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FOUNDER_NUMBER);
    return raw !== null && Number.isFinite(Number(raw)) && Number(raw) > 0;
  } catch {
    return false;
  }
}

/**
 * Clasificación local (sin secretos) de la sesión PRO guardada en el dispositivo.
 *
 * - Token con marca "P": vitalicio.
 * - Token con marca "T": válido hasta su vencimiento embebido.
 * - Formato antiguo (grandfathering): se mantiene en dispositivos con marcador de
 *   fundador vitalicio, o con una fecha de expiración guardada por el propio flujo
 *   de canje. Si solo se sostiene por la fecha local, se marca `legacy` para que
 *   el servidor re-emita un token canónico en la próxima conexión.
 */
export function readLocalProSession(
  token: string | null,
  rawExpiry: string | null,
  now: number = Date.now(),
): LocalProSession {
  if (!token || typeof token !== "string" || token.length !== 64) {
    return { valid: false, expiresAt: null, legacy: false };
  }
  const info = parsePurchaseToken(token);
  if (info?.permanent) return { valid: true, expiresAt: null, legacy: false };
  if (info?.permanent === false) {
    const expired = !info.expiresAt || now >= info.expiresAt;
    return { valid: !expired, expiresAt: expired ? null : info.expiresAt, legacy: false };
  }
  // Formato antiguo: sin secreto no se puede verificar el sello localmente.
  if (hasLocalFounderMarker()) {
    return { valid: true, expiresAt: null, legacy: true };
  }
  if (rawExpiry) {
    const expiresAt = Number(rawExpiry.split(".")[0]);
    if (Number.isFinite(expiresAt) && expiresAt > now) {
      return { valid: true, expiresAt, legacy: true };
    }
    return { valid: false, expiresAt: null, legacy: false };
  }
  // Tokens VIP ilimitados legacy (sha256 sin marca ni vencimiento) se clasifican
  // como legacy válidos provisionalmente; migrateProSessionServerFn los re-emite.
  return { valid: true, expiresAt: null, legacy: true };
}

/**
 * Sanitiza un objeto JSON importado desde el portapapeles para prevenir Prototype Pollution,
 * inyección de tipos inválidos o desbordamiento de memoria (DoS).
 */
export function sanitizeImportedCategories(
  raw: unknown,
  reservedNames: string[],
): Record<string, string[]> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const forbiddenKeys = new Set(["__proto__", "constructor", "prototype", ...reservedNames]);
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 20) {
    return null;
  }

  const sanitized: Record<string, string[]> = {};

  for (const [rawKey, rawVal] of entries) {
    const cleanKey = rawKey.replace(/[<>]/g, "").trim().slice(0, 30);
    if (!cleanKey || forbiddenKeys.has(cleanKey)) continue;
    if (!Array.isArray(rawVal)) continue;

    const cleanWords = rawVal
      .filter((w): w is string => typeof w === "string")
      .map((w) => w.replace(/[<>]/g, "").trim().slice(0, 40))
      .filter((w) => w.length > 0)
      .slice(0, 150);

    if (cleanWords.length >= 3) {
      sanitized[cleanKey] = Array.from(new Set(cleanWords));
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}
