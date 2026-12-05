/**
 * MÓDULO EXCLUSIVO DEL SERVIDOR — Secretos criptográficos de Imposter (P0-2)
 *
 * Este archivo NO debe ser importado jamás por código de cliente (componentes,
 * rutas o librerías isomórficas). Contiene todas las sales y sellos que permiten
 * FORJAR tokens, códigos de fundador y llaves CEO; si llegaran al bundle del
 * navegador, cualquiera podría autogenerar PRO vitalicio y acceso CEO.
 *
 * Tres redes de protección contra fugas accidentales:
 * 1. Tripwire en runtime: si este módulo se evalúa en un navegador, lanza error.
 * 2. `scripts/verify-no-client-secrets.js`: el build falla si algún secreto
 *    aparece en `.output/public` (ejecutado por `npm run build` / `npm run deploy`).
 * 3. Regla de revisión: todo lo client-safe vive en `src/lib/security.ts`.
 *
 * Las sesiones/token se EMITEN desde el servidor (createPurchaseApprovedToken,
 * createRotatedCeoToken, createSignedExpiry) y el cliente solo los almacena.
 */

import {
  GUEST_PASS_DURATION_MS,
  TESTER_COUPON_DURATION_MS,
  VIP_COUPON_HASHES_ORDERED,
  parsePurchaseToken,
  sha256,
  type AccessCodeVerificationResult,
} from "@/lib/security";

if (typeof window !== "undefined") {
  throw new Error(
    "security.server: módulo exclusivo del servidor detectado en el cliente. " +
      "No importes security.server desde código de navegador.",
  );
}

const CODE_SALT = "imposter-v1-salt-9f8e7d:";
const VERIFY_SALT = "imposter-verify-v1:";

// Hashes de segundo nivel (VERIFY_HASH = sha256(VERIFY_SALT + sha256(CODE_SALT + CODE)))
const CEO_VERIFY_HASHES = new Set([
  "ee150df582f0b2130dfb7f240a8301a509b51a39b96f622321e48ef152a71bf3",
  "5cd20db932697e488ab667d8a1297f994f23df925a29bd7cb01074e503b9cfe3",
]);

// Cupón VIP multi-uso ilimitado (controlado por el CEO)
const VIP_UNLIMITED_HASH = "8523782c1795c0fa05d5ae558254ff2297fcaf66c7d43c25050fc44e79586582";

// Cifrado criptográfico de códigos VIP exclusivo en memoria para la consola del CEO.
// Ningún código existe en texto plano en el servidor (Zero-Plaintext).
const VIP_VAULT_CIPHER_SEED = "9f4b2c8e1a7d3f6b5c0e9a2d4f8b1c7e3a5d9f0b2c4e6a8d1f3b5c7e9a0d2f4b";
const ENCRYPTED_VIP_CODES = [
  "726c91c38c30cb60903a",
  "0a8c2c6a4859c8355d1a",
  "ac7fccbe72f15e2b64eb",
  "ba97f5e92299d6ce1b52",
  "0bf17f64328dc0a8f132",
  "28391fd40dccbf38bdc3",
  "91e58e27f7309eeab941",
  "92a75e2ea501d113c8d4",
  "a66f1c385ae92dd3ccec",
  "3f137a9240a5f7cfb56b",
];

const VIP_SINGLE_USE_HASHES = new Set(VIP_COUPON_HASHES_ORDERED);

const FOUNDER_SECRET = "imposter-founder-v1-secret-8a2b4c6e:";
const CEO_DYNAMIC_SECRET = "imposter-ceo-master-v2-vault-3f9a1c8e:";
const CEO_ROTATED_SEAL = "imposter-ceo-rotated-v2-seal-5b7d9e:";

function pureXorDecrypt(hex: string, keyHex: string): string {
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    const cipherByte = parseInt(hex.substring(i, i + 2), 16);
    const keyByteIndex = ((i / 2) % 32) * 2;
    const keyByte = parseInt(keyHex.substring(keyByteIndex, keyByteIndex + 2), 16);
    out += String.fromCharCode(cipherByte ^ keyByte);
  }
  return out;
}

/**
 * Descifra en memoria la lista de códigos VIP única y exclusivamente si el token
 * de CEO es válido y verificado. Se entrega al panel vía RPC autenticado.
 */
export function getDecryptedVipCodes(ceoToken: string | null): string[] {
  if (!isValidStoredToken(ceoToken, "ceo")) return [];

  const list: string[] = [];
  for (let i = 0; i < ENCRYPTED_VIP_CODES.length; i++) {
    const subkey = sha256(`${VIP_VAULT_CIPHER_SEED}:${i + 1}`);
    const code = pureXorDecrypt(ENCRYPTED_VIP_CODES[i]!, subkey);
    if (/^VIP-\d{2}-[A-Z0-9]{3}$/.test(code)) {
      list.push(code);
    } else {
      return [];
    }
  }
  return list;
}

/**
 * Genera una nueva Llave Maestra de CEO firmada criptográficamente de alta entropía.
 * Formato: CEO-XXXX-YYYY (Ej: CEO-8K4P-E9A2)
 */
export function generateDynamicCeoKey(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let block = "";
  for (let i = 0; i < 4; i++) {
    const randIdx = Math.floor(Math.random() * alphabet.length);
    block += alphabet[randIdx];
  }
  const prefix = `CEO-${block}`;
  const sig = sha256(CEO_DYNAMIC_SECRET + prefix)
    .slice(0, 4)
    .toUpperCase();
  return `${prefix}-${sig}`;
}

/**
 * Verifica si una cadena corresponde a una Llave Maestra de CEO generada dinámicamente.
 */
export function isValidDynamicCeoKey(rawInput: string): {
  valid: boolean;
  normalized: string;
} {
  const cleaned = rawInput.trim().toUpperCase().replace(/\s+/g, "");
  const match = cleaned.match(/^CEO-?([A-Z0-9]{4})-?([A-F0-9]{4})$/);
  if (!match) return { valid: false, normalized: cleaned };
  const block = match[1]!;
  const sig = match[2]!;
  const prefix = `CEO-${block}`;
  const expectedSig = sha256(CEO_DYNAMIC_SECRET + prefix)
    .slice(0, 4)
    .toUpperCase();
  if (sig !== expectedSig) return { valid: false, normalized: cleaned };
  return { valid: true, normalized: `${prefix}-${sig}` };
}

export function createRotatedCeoToken(normalizedKey: string): string {
  const seed = sha256(CODE_SALT + normalizedKey.trim().toUpperCase());
  const body = seed.slice(8);
  const check = sha256(CEO_ROTATED_SEAL + body).slice(0, 8);
  return check + body;
}

export function isRotatedCeoToken(token: string | null): boolean {
  if (!token || typeof token !== "string" || token.length !== 64) return false;
  const check = token.slice(0, 8);
  const body = token.slice(8);
  const expected = sha256(CEO_ROTATED_SEAL + body).slice(0, 8);
  return check === expected;
}

export function computeTokenVerifyHash(token: string): string {
  return sha256(VERIFY_SALT + token);
}

/**
 * Hash de verificación de un código ya normalizado: la llave con la que el
 * registro dinámico de cupones del CEO (KV) reconoce sus propios códigos.
 */
export function hashAccessCode(normalizedCode: string): string {
  return sha256(VERIFY_SALT + sha256(CODE_SALT + normalizedCode));
}

/**
 * Genera un código criptográfico único de Miembro Fundador Vitalicio.
 * Formato: FNDR-XXXX-YYYY (Ej: FNDR-0001-A7B2)
 */
export function generateFounderCode(number: number): string {
  const numStr = String(number).padStart(4, "0");
  const prefix = `FNDR-${numStr}`;
  const sig = sha256(FOUNDER_SECRET + prefix)
    .slice(0, 4)
    .toUpperCase();
  return `${prefix}-${sig}`;
}

/**
 * Valida la autenticidad matemática de un código de Fundador Vitalicio.
 */
export function isValidFounderCode(rawInput: string): { valid: boolean; number: number | null } {
  const normalized = rawInput.trim().toUpperCase();
  const match = normalized.match(/^FNDR-(\d{4})-([A-F0-9]{4})$/);
  if (!match) return { valid: false, number: null };
  const numStr = match[1]!;
  const sig = match[2]!;
  const expectedSig = sha256(FOUNDER_SECRET + `FNDR-${numStr}`)
    .slice(0, 4)
    .toUpperCase();
  if (sig !== expectedSig) return { valid: false, number: null };
  return { valid: true, number: parseInt(numStr, 10) };
}

/**
 * Genera uno de los 5 pases de invitado de un fundador (P1 a P5).
 * Formato: FNDRXXXX-P1-YYY (Ej: FNDR0001-P1-9B4)
 */
export function generateGuestPass(founderNumber: number, passIndex: number): string {
  const numStr = String(founderNumber).padStart(4, "0");
  const base = `FNDR${numStr}-P${passIndex}`;
  const sig = sha256(FOUNDER_SECRET + base)
    .slice(0, 3)
    .toUpperCase();
  return `${base}-${sig}`;
}

/**
 * Valida la autenticidad matemática de un pase de invitado (24h).
 */
export function isValidGuestPass(rawInput: string): {
  valid: boolean;
  founderNumber: number | null;
  passIndex: number | null;
} {
  const normalized = rawInput.trim().toUpperCase();
  const match = normalized.match(/^FNDR(\d{4})-P([1-5])-([A-F0-9]{3})$/);
  if (!match) return { valid: false, founderNumber: null, passIndex: null };
  const numStr = match[1]!;
  const passIdx = parseInt(match[2]!, 10);
  const sig = match[3]!;
  const expectedSig = sha256(FOUNDER_SECRET + `FNDR${numStr}-P${passIdx}`)
    .slice(0, 3)
    .toUpperCase();
  if (sig !== expectedSig) return { valid: false, founderNumber: null, passIndex: null };
  return { valid: true, founderNumber: parseInt(numStr, 10), passIndex: passIdx };
}

/**
 * Crea un sello de expiración firmado con SHA-256 vinculado al token del cupón.
 * El cliente ya no puede verificar esta firma (no tiene VERIFY_SALT): la validez
 * real la confirma el servidor; el sello viaja como metadato del token emitido.
 */
export function createSignedExpiry(token: string, expiresAt: number): string {
  const sig = sha256(`${VERIFY_SALT}${token}:exp:${expiresAt}`);
  return `${expiresAt}.${sig}`;
}

/**
 * Verifica la firma criptográfica del tiempo de expiración y devuelve el timestamp (ms)
 * o null si fue manipulado. Solo para uso server-side.
 */
export function parseSignedExpiry(token: string | null, rawExpiry: string | null): number | null {
  if (!token || !rawExpiry || typeof rawExpiry !== "string") return null;
  const parts = rawExpiry.split(".");
  if (parts.length !== 2) return null;
  const expiresAt = Number(parts[0]);
  const sig = parts[1];
  if (!Number.isFinite(expiresAt) || expiresAt <= 0 || !sig || sig.length !== 64) {
    return null;
  }
  const expectedSig = sha256(`${VERIFY_SALT}${token}:exp:${expiresAt}`);
  if (sig !== expectedSig) return null;
  return expiresAt;
}

/**
 * Normaliza cualquier formato de código de acceso ingresado por testers o usuarios
 * (mayúsculas/minúsculas, con o sin guiones, con o sin espacios) al formato canónico.
 */
export function normalizeAccessCodeInput(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");

  // Cupones de prueba numerados (prefijo + 2 dígitos + 3 caracteres)
  const vipTesterMatch = cleaned.match(/^VIP-?0?([1-9]|10)-?([A-Z0-9]{3})$/);
  if (vipTesterMatch) {
    const num = vipTesterMatch[1]!.padStart(2, "0");
    const suffix = vipTesterMatch[2]!;
    return `VIP-${num}-${suffix}`;
  }

  // Formato de 3 segmentos alfanuméricos (ej. XXX-XXXXXX-99 o XXX-XXXXXXXX-2026)
  const threeSegmentMatch = cleaned.match(/^([A-Z]{3})-?([A-Z]{4,10})-?(\d{2,4})$/);
  if (threeSegmentMatch) {
    return `${threeSegmentMatch[1]}-${threeSegmentMatch[2]}-${threeSegmentMatch[3]}`;
  }

  // Llave maestra CEO dinámica firmada (CEO-XXXX-YYYY)
  const dynCeo = isValidDynamicCeoKey(cleaned);
  if (dynCeo.valid) {
    return dynCeo.normalized;
  }

  // Código Fundador Vitalicio (FNDR-XXXX-YYYY)
  const fndrMatch = cleaned.match(/^FNDR-?(\d{4})-?([A-F0-9]{4})$/);
  if (fndrMatch) {
    return `FNDR-${fndrMatch[1]}-${fndrMatch[2]}`;
  }

  // Pase de Invitado Embajador (FNDRXXXX-PX-YYY)
  const guestMatch = cleaned.match(/^FNDR-?(\d{4})-?P([1-5])-?([A-F0-9]{3})$/);
  if (guestMatch) {
    return `FNDR${guestMatch[1]}-P${guestMatch[2]}-${guestMatch[3]}`;
  }

  return cleaned;
}

/**
 * Verifica un código ingresado por el usuario sin exponer las claves en texto plano.
 * - "ceo": Acceso maestro ilimitado.
 * - "vip_unlimited": Cupón VIP promocional de uso libre ilimitado.
 * - "vip_single": Cupón de tester de 1 solo uso y 48 horas de duración.
 * - "founder": Pase Fundador Vitalicio (FNDR-XXXX-YYYY).
 * - "guest_pass": Pase de Embajador 24h de un fundador (FNDRXXXX-PX-YYY).
 * - "already_used": El cupón o pase ya fue consumido anteriormente.
 *
 * `activeCeoHash` es el verify hash de la llave rotada activa (si existe): cuando
 * hay una llave rotada, las llaves de fábrica y las dinámicas distintas quedan
 * revocadas. La llama coupon-server con __imposterActiveCeoVerifyHash.
 */
export function verifyAccessCode(
  rawInput: string,
  usedCouponHashes: string[] = [],
  activeCeoHash?: string | null,
): AccessCodeVerificationResult {
  const normalized = normalizeAccessCodeInput(rawInput);
  if (!normalized || normalized.length > 40) {
    return { role: null, token: null, couponIdHash: null };
  }
  const token = sha256(CODE_SALT + normalized);
  const verifyHash = sha256(VERIFY_SALT + token);

  // Si el input es una llave dinámica firmada (CEO-XXXX-YYYY)
  const dynCeo = isValidDynamicCeoKey(normalized);
  if (dynCeo.valid) {
    const rotatedToken = createRotatedCeoToken(dynCeo.normalized);
    const rotatedVerifyHash = computeTokenVerifyHash(rotatedToken);
    if (!activeCeoHash || activeCeoHash === rotatedVerifyHash) {
      return { role: "ceo", token: rotatedToken, couponIdHash: rotatedVerifyHash };
    }
    return { role: null, token: null, couponIdHash: null };
  }

  // Si el usuario ingresó una clave personalizada que coincide con el hash activo rotado
  if (activeCeoHash) {
    const candidateRotatedToken = createRotatedCeoToken(normalized);
    const candidateRotatedHash = computeTokenVerifyHash(candidateRotatedToken);
    if (candidateRotatedHash === activeCeoHash) {
      return { role: "ceo", token: candidateRotatedToken, couponIdHash: candidateRotatedHash };
    }
    // Si hay una llave rotada activa, la llave de fábrica anterior queda revocada
    if (CEO_VERIFY_HASHES.has(verifyHash)) {
      return { role: null, token: null, couponIdHash: null };
    }
  } else if (CEO_VERIFY_HASHES.has(verifyHash)) {
    return { role: "ceo", token, couponIdHash: verifyHash };
  }
  if (verifyHash === VIP_UNLIMITED_HASH) {
    return { role: "vip_unlimited", token, couponIdHash: verifyHash };
  }
  if (VIP_SINGLE_USE_HASHES.has(verifyHash)) {
    if (usedCouponHashes.includes(verifyHash)) {
      return { role: "already_used", token: null, couponIdHash: verifyHash };
    }
    return { role: "vip_single", token, couponIdHash: verifyHash };
  }

  // Comprobar si es un Código de Miembro Fundador Vitalicio (FNDR-XXXX-YYYY)
  const founderCheck = isValidFounderCode(normalized);
  if (founderCheck.valid && founderCheck.number !== null) {
    if (usedCouponHashes.includes(verifyHash)) {
      return {
        role: "already_used",
        token: null,
        couponIdHash: verifyHash,
        meta: { founderNumber: founderCheck.number },
      };
    }
    const approvedToken = createPurchaseApprovedToken();
    return {
      role: "founder",
      token: approvedToken,
      couponIdHash: verifyHash,
      meta: { founderNumber: founderCheck.number },
    };
  }

  // Comprobar si es un Pase de Invitado 24h de Fundador (FNDRXXXX-PX-YYY)
  const guestCheck = isValidGuestPass(normalized);
  if (guestCheck.valid && guestCheck.founderNumber !== null && guestCheck.passIndex !== null) {
    if (usedCouponHashes.includes(verifyHash)) {
      return {
        role: "already_used",
        token: null,
        couponIdHash: verifyHash,
        meta: { founderNumber: guestCheck.founderNumber, passIndex: guestCheck.passIndex },
      };
    }
    const approvedToken = createPurchaseApprovedToken(Date.now() + GUEST_PASS_DURATION_MS);
    return {
      role: "guest_pass",
      token: approvedToken,
      couponIdHash: verifyHash,
      meta: { founderNumber: guestCheck.founderNumber, passIndex: guestCheck.passIndex },
    };
  }

  return { role: null, token: null, couponIdHash: null };
}

const PURCHASE_SEAL = "imposter-approved-purchase-v1-seal-7a8b9c:";

function randomHex(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out.slice(0, length);
}

/**
 * Crea un token de compra firmado que lleva su propio vencimiento.
 *
 * Formato (64 hex): `check(8) + kind(1) + expiraciónUnix(10) + nonce(45)`.
 * - kind "P": vitalicio (sin vencimiento).
 * - kind "T": vencimiento embebido (segundos Unix en hexadecimal).
 *
 * Los tokens antiguos son 64 hex sin marca; su `body[0]` siempre es un dígito
 * hexadecimal, así que "P"/"T" los distingue sin ambigüedad y siguen siendo válidos.
 */
export function createPurchaseApprovedToken(expiresAt: number | null = null): string {
  const permanent = expiresAt === null;
  const kind = permanent ? "P" : "T";
  const seconds = permanent ? 0 : Math.floor(expiresAt / 1000);
  const expiryHex = Math.max(0, seconds).toString(16).padStart(10, "0").slice(-10);
  const body = `${kind}${expiryHex}${randomHex(45)}`;
  const check = sha256(PURCHASE_SEAL + body).slice(0, 8);
  return check + body;
}

export function isPurchaseApprovedToken(token: string | null): boolean {
  if (!token || typeof token !== "string" || token.length !== 64) return false;
  const check = token.slice(0, 8);
  const body = token.slice(8);
  const expected = sha256(PURCHASE_SEAL + body).slice(0, 8);
  return check === expected;
}

export type ProSessionKind =
  "vip_unlimited" | "vip_single" | "purchase_permanent" | "purchase_limited" | "invalid";

export interface ProSessionClassification {
  kind: ProSessionKind;
  valid: boolean;
  expiresAt: number | null;
}

/**
 * Clasifica un token PRO del lado del servidor (con acceso a todos los secretos).
 * Usado por migrateProSessionServerFn para re-emitir tokens canónicos a las
 * sesiones heredadas de versiones anteriores.
 */
export function classifyProSession(
  token: string | null,
  rawExpiry?: string | null,
  now: number = Date.now(),
): ProSessionClassification {
  if (!token || typeof token !== "string" || token.length !== 64) {
    return { kind: "invalid", valid: false, expiresAt: null };
  }
  const verifyHash = sha256(VERIFY_SALT + token);
  if (verifyHash === VIP_UNLIMITED_HASH) {
    return { kind: "vip_unlimited", valid: true, expiresAt: null };
  }
  if (isPurchaseApprovedToken(token)) {
    const info = parsePurchaseToken(token);
    if (info?.permanent) return { kind: "purchase_permanent", valid: true, expiresAt: null };
    if (info?.permanent === false) {
      const valid = Boolean(info.expiresAt) && now < info.expiresAt!;
      return { kind: "purchase_limited", valid, expiresAt: info.expiresAt };
    }
    // Formato antiguo: sin expiración firmada el servidor no puede avalarlo.
    if (rawExpiry) {
      const expiresAt = parseSignedExpiry(token, rawExpiry);
      if (expiresAt && now < expiresAt) {
        return { kind: "purchase_limited", valid: true, expiresAt };
      }
    }
    return { kind: "invalid", valid: false, expiresAt: null };
  }
  if (VIP_SINGLE_USE_HASHES.has(verifyHash)) {
    if (!rawExpiry) return { kind: "vip_single", valid: false, expiresAt: null };
    const expiresAt = parseSignedExpiry(token, rawExpiry);
    if (!expiresAt || now >= expiresAt || expiresAt > now + TESTER_COUPON_DURATION_MS + 60000) {
      return { kind: "vip_single", valid: false, expiresAt: null };
    }
    return { kind: "vip_single", valid: true, expiresAt };
  }
  return { kind: "invalid", valid: false, expiresAt: null };
}

/**
 * Valida un token almacenado (server-side). En el servidor no existe localStorage:
 * la llave CEO acepta las de fábrica o cualquier token rotado con sello válido,
 * igual que lo hacía la rama sin `activeCeoHash` del módulo original.
 */
export function isValidStoredToken(
  token: string | null,
  expectedRole: "ceo" | "pro",
  rawExpiry?: string | null,
  now: number = Date.now(),
): boolean {
  if (!token || typeof token !== "string" || token.length !== 64) return false;
  const verifyHash = sha256(VERIFY_SALT + token);
  if (expectedRole === "ceo") {
    return CEO_VERIFY_HASHES.has(verifyHash) || isRotatedCeoToken(token);
  }
  if (verifyHash === VIP_UNLIMITED_HASH) {
    return true;
  }
  if (isPurchaseApprovedToken(token)) {
    const info = parsePurchaseToken(token);
    if (info?.permanent === false) {
      // Token con vencimiento embebido: ya no depende de localStorage.
      if (!info.expiresAt || now >= info.expiresAt) return false;
      if (rawExpiry) {
        const signed = parseSignedExpiry(token, rawExpiry);
        if (!signed || now >= signed) return false;
      }
      return true;
    }
    if (info?.permanent === true) {
      return true;
    }
    // Token del formato antiguo (sin vencimiento embebido): la única prueba de
    // vigencia server-side es la expiración firmada.
    if (rawExpiry) {
      const expiresAt = parseSignedExpiry(token, rawExpiry);
      if (!expiresAt) return false;
      return now < expiresAt;
    }
    return false;
  }
  if (VIP_SINGLE_USE_HASHES.has(verifyHash)) {
    // Los cupones de tester siempre son de 48h: sin expiración firmada no son válidos.
    if (!rawExpiry) return false;
    const expiresAt = parseSignedExpiry(token, rawExpiry);
    if (!expiresAt) return false;
    // Bloquear si ya pasaron las 48h o si la fecha excede el límite máximo permitido
    if (now >= expiresAt || expiresAt > now + TESTER_COUPON_DURATION_MS + 60000) {
      return false;
    }
    return true;
  }
  return false;
}
