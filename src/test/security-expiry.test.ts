// @vitest-environment node
// security.server.ts es server-only: su tripwire de navegador exige entorno node.
import { describe, expect, it } from "vitest";

import { parsePurchaseToken, sha256 } from "@/lib/security";
import {
  createPurchaseApprovedToken,
  createSignedExpiry,
  generateFounderCode,
  generateGuestPass,
  isPurchaseApprovedToken,
  isRotatedCeoToken,
  createRotatedCeoToken,
  isValidFounderCode,
  isValidGuestPass,
  isValidStoredToken,
} from "@/lib/security.server";

const HOUR = 3600 * 1000;

describe("SHA-256 (regresión de constantes)", () => {
  it("coincide con los vectores estándar de RFC 6234", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256("Imposter")).toHaveLength(64);
  });
});

describe("Bloque 3: expiración anclada de los pases PRO", () => {
  it("crea tokens con vencimiento embebido y los reconoce como tales", () => {
    const expiresAt = Date.now() + 24 * HOUR;
    const token = createPurchaseApprovedToken(expiresAt);

    expect(token).toHaveLength(64);
    expect(isPurchaseApprovedToken(token)).toBe(true);

    const info = parsePurchaseToken(token);
    expect(info?.permanent).toBe(false);
    // El vencimiento se guarda en segundos: tolerancia de 1s.
    expect(Math.abs((info?.expiresAt ?? 0) - expiresAt)).toBeLessThan(1000);
  });

  it("distingue los tokens vitalicios (kind P)", () => {
    const token = createPurchaseApprovedToken(null);
    expect(parsePurchaseToken(token)).toEqual({ permanent: true, expiresAt: null });
    expect(isValidStoredToken(token, "pro", null)).toBe(true);
  });

  it("acepta un pase vigente aunque no haya expiración firmada en localStorage", () => {
    const token = createPurchaseApprovedToken(Date.now() + 2 * HOUR);
    expect(isValidStoredToken(token, "pro", null)).toBe(true);
  });

  it("rechaza un pase vencido aunque localStorage tenga una fecha futura", () => {
    const expired = createPurchaseApprovedToken(Date.now() - 5 * 60 * 1000);
    const forgedExpiry = createSignedExpiry(expired, Date.now() + 30 * 24 * HOUR);

    expect(isValidStoredToken(expired, "pro", null)).toBe(false);
    expect(isValidStoredToken(expired, "pro", forgedExpiry)).toBe(false);
  });

  it("rechaza un pase vigente si la expiración firmada dice que ya terminó", () => {
    const token = createPurchaseApprovedToken(Date.now() + 2 * HOUR);
    const staleExpiry = createSignedExpiry(token, Date.now() - HOUR);
    expect(isValidStoredToken(token, "pro", staleExpiry)).toBe(false);
  });

  it("no acepta tokens con formato inválido o sin sello", () => {
    const bogus = sha256("cualquier-cosa").slice(0, 64);
    expect(isPurchaseApprovedToken(bogus)).toBe(false);
    expect(isValidStoredToken(bogus, "pro", null)).toBe(false);
    expect(isValidStoredToken("", "pro", null)).toBe(false);
    expect(isValidStoredToken(null, "pro", null)).toBe(false);
  });
});

describe("P0-2: el cliente nunca ve secretos, el servidor emite credenciales", () => {
  it("security.ts ya no contiene sales, sellos ni semillas de cifrado", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const source = fs.readFileSync(path.resolve(__dirname, "../lib/security.ts"), "utf8");
    for (const forbidden of [
      "imposter-v1-salt",
      "imposter-verify-v1",
      "imposter-founder-v1-secret",
      "imposter-ceo-master-v2",
      "imposter-ceo-rotated-v2-seal",
      "imposter-approved-purchase-v1-seal",
      "9f4b2c8e1a7d3f6b",
      "CEO_VERIFY_HASHES",
      "ENCRYPTED_VIP_CODES",
    ]) {
      expect(source).not.toContain(forbidden);
    }
  });

  it("códigos de fundador y pases de invitado se validan solo en el servidor", () => {
    const code = generateFounderCode(42);
    expect(isValidFounderCode(code)).toEqual({ valid: true, number: 42 });
    expect(isValidFounderCode("FNDR-0042-0000")).toEqual({ valid: false, number: null });

    const pass = generateGuestPass(42, 3);
    expect(isValidGuestPass(pass)).toEqual({
      valid: true,
      founderNumber: 42,
      passIndex: 3,
    });
    expect(isValidGuestPass("FNDR0042-P3-000")).toEqual({
      valid: false,
      founderNumber: null,
      passIndex: null,
    });
  });

  it("los tokens rotados de CEO se emiten y reconocen en el servidor", () => {
    const token = createRotatedCeoToken("CEO-8K4P-E9A2");
    expect(token).toHaveLength(64);
    expect(isRotatedCeoToken(token)).toBe(true);
    expect(isRotatedCeoToken(token.slice(1))).toBe(false);
  });
});
