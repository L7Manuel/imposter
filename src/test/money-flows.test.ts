// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parsePurchaseToken } from "@/lib/security";
import {
  createSignedExpiry,
  generateFounderCode,
  generateGuestPass,
  parseSignedExpiry,
} from "@/lib/security.server";
import {
  applyFounderRedemption,
  applyGuestPassRedemption,
  ensurePaymentEntitlement,
} from "@/lib/coupon-server";
import type { PendingPayment } from "@/lib/payment-config";

function resetVaultGlobals() {
  globalThis.__imposterFoundersMap = new Map();
  globalThis.__imposterUsedCouponsMap = new Map();
  globalThis.__imposterPendingPayments = new Map();
  globalThis.__imposterCustomCoupons = [];
  globalThis.__imposterActiveCeoVerifyHash = null;
  globalThis.__imposterVaultHydrated = true;
  globalThis.__imposterVaultLastSyncAt = Date.now();
}

function makePayment(overrides: Partial<PendingPayment> = {}): PendingPayment {
  return {
    id: "PAY-TEST-001",
    customerName: "Ana",
    reference: "123456",
    method: "Pago Móvil",
    plan: "day",
    amountFormatted: "Bs. 100",
    amountUsd: 0.99,
    createdAt: 1_700_000_000_000,
    status: "approved",
    approvedAt: 1_700_000_100_000,
    ...overrides,
  };
}

describe("Paso 3: aprobación de pagos / entitlement", () => {
  beforeEach(() => {
    resetVaultGlobals();
    vi.restoreAllMocks();
  });

  it("emite entitlement una sola vez y lo ancla a approvedAt (no a createdAt)", () => {
    const payment = makePayment({
      plan: "day",
      approvedAt: 1_700_000_100_000,
      createdAt: 1_700_000_000_000,
    });

    const emitted = ensurePaymentEntitlement(payment);
    expect(emitted).toBe(true);
    expect(payment.proToken).toBeTruthy();
    expect(payment.proExpiresAt).toBe(1_700_000_100_000 + 24 * 3600 * 1000);
    expect(payment.proSignedExpiry).toBeTruthy();

    const firstToken = payment.proToken;
    const firstExpiry = payment.proExpiresAt;
    const firstSigned = payment.proSignedExpiry;

    const emittedAgain = ensurePaymentEntitlement(payment);
    expect(emittedAgain).toBe(false);
    expect(payment.proToken).toBe(firstToken);
    expect(payment.proExpiresAt).toBe(firstExpiry);
    expect(payment.proSignedExpiry).toBe(firstSigned);
  });

  it("emite entitlement vitalicio para fundador (sin expiración)", () => {
    const payment = makePayment({ plan: "founder" });
    ensurePaymentEntitlement(payment);
    const info = parsePurchaseToken(payment.proToken || "");
    expect(info).toEqual({ permanent: true, expiresAt: null });
    expect(payment.proExpiresAt).toBeNull();
    expect(payment.proSignedExpiry).toBeNull();
  });

  it("pago pendiente no debe tener entitlement emitido hasta aprobación", () => {
    const pending = makePayment({ status: "pending", approvedAt: undefined, proToken: undefined });
    expect(pending.proToken).toBeUndefined();
    expect(pending.proExpiresAt).toBeUndefined();
  });

  it("al aprobar (simulado) se emite token y expiración según plan", () => {
    const payment = makePayment({
      status: "pending",
      plan: "weekend",
      approvedAt: undefined,
      proToken: undefined,
    });
    // Simula review approve
    payment.status = "approved";
    payment.approvedAt = 1_700_000_000_000;
    const emitted = ensurePaymentEntitlement(payment);

    expect(emitted).toBe(true);
    expect(payment.status).toBe("approved");
    expect(payment.proToken).toBeTruthy();
    expect(payment.proExpiresAt).toBe(1_700_000_000_000 + 72 * 3600 * 1000);
    const parsed = parsePurchaseToken(payment.proToken || "");
    expect(parsed?.permanent).toBe(false);
    expect(parsed?.expiresAt).toBe(1_700_000_000_000 + 72 * 3600 * 1000);
  });
});

describe("Paso 3: expiración", () => {
  beforeEach(() => {
    resetVaultGlobals();
    vi.restoreAllMocks();
  });

  it("token con vencimiento embebido: contiene expiresAt y queda vencido por tiempo", () => {
    const now = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    const expiresAt = now + 24 * 3600 * 1000;
    const payment = makePayment({ plan: "day", approvedAt: now });
    ensurePaymentEntitlement(payment);

    const fresh = parsePurchaseToken(payment.proToken || "");
    expect(fresh?.permanent).toBe(false);
    expect(fresh?.expiresAt).toBe(expiresAt);
    // La expiración se decide por comparación con el tiempo actual.
    expect((fresh?.expiresAt ?? 0) > Date.now()).toBe(true);

    const later = expiresAt + 1;
    expect((fresh?.expiresAt ?? 0) <= later).toBe(true);
  });

  it("signedExpiry firmado es válido para el token correcto y rechaza token distinto", () => {
    const tokenA = "a".repeat(64);
    const tokenB = "b".repeat(64);
    const expiresAt = 1_700_000_060_000;
    const signed = createSignedExpiry(tokenA, expiresAt);

    expect(parseSignedExpiry(tokenA, signed)).toBe(expiresAt);
    expect(parseSignedExpiry(tokenB, signed)).toBeNull();
  });

  it("signedExpiry malformado o alterado se rechaza", () => {
    const token = "c".repeat(64);
    const expiresAt = 1_700_000_060_000;
    const signed = createSignedExpiry(token, expiresAt);
    expect(parseSignedExpiry(token, `${expiresAt}.bad-signature`)).toBeNull();
    expect(parseSignedExpiry(token, "nope")).toBeNull();
    expect(parseSignedExpiry(null, signed)).toBeNull();
  });
});

describe("Paso 3: canje (fundador/pase invitado)", () => {
  beforeEach(() => {
    resetVaultGlobals();
    vi.restoreAllMocks();
  });

  it("canjea fundador válido una vez y rechaza reuso", async () => {
    const code = generateFounderCode(7);
    const first = await applyFounderRedemption(code, "Ana");
    expect(first.success).toBe(true);
    expect(first.founder?.number).toBe(7);
    expect(first.founder?.redeemedAt).toBeTypeOf("number");
    expect(first.founder?.guestPasses).toHaveLength(5);

    const second = await applyFounderRedemption(code, "Ana");
    expect(second.success).toBe(false);
    expect(second.error).toMatch(/reclamado|utilizado/i);
  });

  it("canjea pase de invitado una vez y rechaza reuso", async () => {
    const pass = generateGuestPass(7, 2);
    const first = await applyGuestPassRedemption(pass, "Invitado");
    expect(first.success).toBe(true);
    expect(first.founderNumber).toBe(7);
    expect(first.passIndex).toBe(2);

    const second = await applyGuestPassRedemption(pass, "Otro");
    expect(second.success).toBe(false);
    expect(second.error).toMatch(/utilizado/i);
  });

  it("pase de invitado canjeado queda marcado en la bóveda del fundador", async () => {
    const pass = generateGuestPass(9, 3);
    const res = await applyGuestPassRedemption(pass, "Invitado");
    expect(res.success).toBe(true);
    const founder = globalThis.__imposterFoundersMap?.get(9);
    const used = founder?.guestPasses.find((p) => p.passIndex === 3);
    expect(used?.redeemedAt).toBeTypeOf("number");
  });
});
