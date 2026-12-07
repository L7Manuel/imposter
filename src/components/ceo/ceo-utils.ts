import type { PendingPayment } from "@/lib/payment-config";
import { getPaymentAmountUsd, getPlanTitle } from "@/lib/payment-config";
import type { CeoAuditAction } from "@/lib/ceo-audit.server";

export { getPaymentAmountUsd };

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-VE").format(Number.isFinite(value) ? value : 0);
}

export function formatBs(value: number): string {
  return `Bs. ${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 }).format(
    Number.isFinite(value) ? value : 0,
  )}`;
}

export function formatDateTime(ts: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("es-VE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("es-VE", { day: "2-digit", month: "short" });
}

export function timeAgo(ts: number): string {
  if (!ts) return "—";
  const diff = Date.now() - ts;
  if (diff < 60_000) return "hace un momento";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `hace ${days} d`;
  const months = Math.floor(days / 30);
  return `hace ${months} mes${months === 1 ? "" : "es"}`;
}

export function planLabel(payment: PendingPayment): string {
  return getPlanTitle(payment.plan);
}

export function paymentStatusLabel(status: PendingPayment["status"]): string {
  if (status === "approved") return "Aprobado";
  if (status === "rejected") return "Rechazado";
  return "Pendiente";
}

export function sumPaymentsUsd(payments: PendingPayment[]): number {
  return payments.reduce((total, payment) => total + getPaymentAmountUsd(payment), 0);
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

export const AUDIT_ACTION_LABELS: Record<CeoAuditAction, string> = {
  "payment.approve": "Pago aprobado",
  "payment.reject": "Pago rechazado",
  "payments.config": "Configuración de cobros",
  "founder.issue": "Pase Fundador emitido",
  "founder.activate": "Fundador confirmado",
  "founder.reset": "Fundador liberado",
  "founder.delete": "Fundador eliminado",
  "coupon.generate": "Lote de cupones generado",
  "coupon.reset": "Cupón liberado",
  "coupon.delete": "Cupón eliminado",
  "key.rotate": "Llave maestra rotada",
  "key.reset_factory": "Llave de fábrica restaurada",
  "metrics.reset": "Métricas reiniciadas",
};

export function auditActionTone(action: CeoAuditAction): "emerald" | "amber" | "rose" | "blue" {
  if (action.startsWith("payment.")) {
    return action === "payment.reject" ? "rose" : "emerald";
  }
  if (action === "founder.delete" || action === "coupon.delete" || action === "metrics.reset") {
    return "rose";
  }
  if (action === "key.rotate" || action === "key.reset_factory" || action === "founder.issue") {
    return "amber";
  }
  if (action === "coupon.generate" || action === "payments.config") return "blue";
  return "amber";
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  if (typeof window === "undefined") return;
  const csv = `\uFEFF${toCsv(headers, rows)}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
