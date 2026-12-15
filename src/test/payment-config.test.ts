// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  DEFAULT_PAYMENT_CONFIG,
  getPaymentAmountUsd,
  getPlanPriceUsd,
  getPlanTitle,
  sanitizePaymentConfig,
} from "@/lib/payment-config";

describe("payment-config: saneamiento", () => {
  it("rellena defaults cuando la entrada es inválida", () => {
    expect(sanitizePaymentConfig(null)).toEqual(DEFAULT_PAYMENT_CONFIG);
    expect(sanitizePaymentConfig("nope")).toEqual(DEFAULT_PAYMENT_CONFIG);
  });

  it("recorta espacios y cae a defaults cuando el valor no es válido", () => {
    const cfg = sanitizePaymentConfig({
      pagoMovil: {
        banco: "  Banesco  ",
        telefono: " 0412-1234567 ",
        cedula: " V-12.345.678 ",
        titular: "  Ana  ",
        tasaBs: -5,
      },
      binancePay: { payId: "  123456789  ", nickname: "  Manu  " },
      whatsappNumber: " +584121234567 ",
      discordInviteUrl: " https://discord.gg/test ",
      enabled: false,
    });

    expect(cfg.pagoMovil.banco).toBe("Banesco");
    expect(cfg.pagoMovil.telefono).toBe("0412-1234567");
    expect(cfg.pagoMovil.cedula).toBe("V-12.345.678");
    expect(cfg.pagoMovil.titular).toBe("Ana");
    expect(cfg.pagoMovil.tasaBs).toBe(DEFAULT_PAYMENT_CONFIG.pagoMovil.tasaBs);
    expect(cfg.binancePay.payId).toBe("123456789");
    expect(cfg.binancePay.nickname).toBe("Manu");
    expect(cfg.whatsappNumber).toBe("+584121234567");
    expect(cfg.discordInviteUrl).toBe("https://discord.gg/test");
    expect(cfg.enabled).toBe(false);
  });

  it("acepta tasa válida", () => {
    const cfg = sanitizePaymentConfig({ pagoMovil: { tasaBs: 120.5 } });
    expect(cfg.pagoMovil.tasaBs).toBe(120.5);
  });
});

describe("payment-config: precios y títulos", () => {
  it("resuelve precios por plan (incluye fundador lifetime)", () => {
    expect(getPlanPriceUsd("day")).toBe(0.99);
    expect(getPlanPriceUsd("weekend")).toBe(1.99);
    expect(getPlanPriceUsd("lifetime")).toBe(DEFAULT_PAYMENT_CONFIG ? 9.8 : 9.8);
  });

  it("resuelve títulos por plan", () => {
    expect(getPlanTitle("day")).toContain("24");
    expect(getPlanTitle("weekend")).toContain("72");
    expect(getPlanTitle("lifetime")).toContain("Fundador");
  });

  it("prefiere amountUsd explícito y cae al precio del plan", () => {
    const base = {
      id: "p1",
      customerName: "Ana",
      reference: "ref",
      method: "Pago Móvil" as const,
      amountFormatted: "Bs. 1",
      createdAt: 1,
      status: "pending" as const,
    };
    expect(getPaymentAmountUsd({ ...base, plan: "day", amountUsd: 2.5 })).toBe(2.5);
    expect(getPaymentAmountUsd({ ...base, plan: "weekend" })).toBe(1.99);
    expect(getPaymentAmountUsd({ ...base, plan: "founder" })).toBe(getPlanPriceUsd("lifetime"));
  });
});
