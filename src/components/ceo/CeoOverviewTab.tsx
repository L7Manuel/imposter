import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import type { FounderRecord } from "@/lib/coupon-server";
import type { PendingPayment } from "@/lib/payment-config";
import type { GlobalMetrics } from "@/lib/telemetry-server";
import type { CeoAuditEntry } from "@/lib/ceo-audit.server";
import {
  CeoAlertRow,
  CeoAuditList,
  CeoBadge,
  CeoButton,
  CeoInlineLink,
  CeoKpi,
  CeoSection,
  type CeoTone,
} from "./ui";
import {
  formatDateShort,
  formatDateTime,
  formatNumber,
  formatUsd,
  getPaymentAmountUsd,
  percent,
  sumPaymentsUsd,
  timeAgo,
} from "./ceo-utils";
import type { CeoCustomCoupon, CeoKeyMeta, CeoTabId } from "./types";

interface CeoOverviewTabProps {
  metrics: GlobalMetrics;
  payments: PendingPayment[];
  founders: FounderRecord[];
  customCoupons: CeoCustomCoupon[];
  usedCoupons: string[];
  auditLog: CeoAuditEntry[];
  keyMeta: CeoKeyMeta;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: CeoTabId) => void;
}

function TrendBars({ metrics }: { metrics: GlobalMetrics }) {
  const history = (metrics.history ?? []).slice(-8);
  if (history.length < 2) {
    return (
      <p className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-center text-xs text-slate-700">
        La tendencia diaria aparecerá cuando haya al menos dos días de actividad.
      </p>
    );
  }

  const daily = history.slice(1).map((day, index) => {
    const previous = history[index]!;
    return {
      date: day.date,
      started: Math.max(0, day.roundsStarted - previous.roundsStarted),
      completed: Math.max(0, day.roundsCompleted - previous.roundsCompleted),
    };
  });
  const max = Math.max(...daily.map((day) => day.started), 1);

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="flex h-28 min-w-[260px] items-end justify-between gap-1.5 sm:min-w-[320px] sm:gap-2">
          {daily.map((day) => (
            <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex h-20 w-full items-end justify-center gap-0.5">
                <div
                  className="w-2 rounded-t bg-amber-400/80 sm:w-2.5"
                  style={{ height: `${Math.max(4, Math.round((day.started / max) * 100))}%` }}
                  title={`${day.started} iniciadas`}
                />
                <div
                  className="w-2 rounded-t bg-emerald-400/80 sm:w-2.5"
                  style={{ height: `${Math.max(4, Math.round((day.completed / max) * 100))}%` }}
                  title={`${day.completed} completadas`}
                />
              </div>
              <span className="truncate text-[9px] font-medium text-slate-700 sm:text-[10px]">
                {formatDateShort(day.date)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-4 text-[10px] font-medium text-slate-700">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Iniciadas
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Completadas
        </span>
      </div>
    </div>
  );
}

export function CeoOverviewTab({
  metrics,
  payments,
  founders,
  customCoupons,
  usedCoupons,
  auditLog,
  keyMeta,
  isLoading,
  onRefresh,
  onNavigate,
}: CeoOverviewTabProps) {
  const approved = payments.filter((payment) => payment.status === "approved");
  const pending = payments.filter((payment) => payment.status === "pending");
  const rejected = payments.filter((payment) => payment.status === "rejected");
  const revenueApproved = sumPaymentsUsd(approved);
  const revenuePending = sumPaymentsUsd(pending);
  const activeFounders = founders.filter((founder) => founder.redeemedAt !== null).length;
  const waitingFounders = founders.filter((founder) => founder.redeemedAt === null);
  const guestPassesUsed = founders.reduce(
    (total, founder) =>
      total + founder.guestPasses.filter((pass) => pass.redeemedAt !== null).length,
    0,
  );
  const oldestPending = [...pending].sort((a, b) => a.createdAt - b.createdAt)[0];
  const availableCoupons = customCoupons.filter((coupon) => coupon.activatedAt === null).length;
  const completionRate = percent(metrics.totalRoundsCompleted, metrics.totalRoundsStarted);
  const paywallConversion = percent(approved.length, metrics.totalPaywallViews);

  const alerts: Array<{
    icon: React.ReactNode;
    tone: CeoTone;
    title: string;
    detail: string;
    tab: CeoTabId;
    cta: string;
  }> = [];

  if (pending.length > 0) {
    alerts.push({
      icon: <Clock size={14} />,
      tone: "amber",
      title: `${pending.length} pago${pending.length === 1 ? "" : "s"} esperando revisión`,
      detail: oldestPending
        ? `El más antiguo es de ${oldestPending.customerName} · ${formatUsd(
            getPaymentAmountUsd(oldestPending),
          )} · ${timeAgo(oldestPending.createdAt)}`
        : `${formatUsd(revenuePending)} en total`,
      tab: "cobros",
      cta: "Revisar",
    });
  }

  if (waitingFounders.length > 0) {
    alerts.push({
      icon: <Crown size={14} />,
      tone: "amber",
      title: `${waitingFounders.length} Pase Fundador sin canjear`,
      detail: `Emitido${waitingFounders.length === 1 ? "" : "s"} para ${waitingFounders
        .slice(0, 2)
        .map((founder) => founder.name)
        .join(", ")}`,
      tab: "fundadores",
      cta: "Gestionar",
    });
  }

  if (availableCoupons > 0) {
    alerts.push({
      icon: <Ticket size={14} />,
      tone: "blue",
      title: `${availableCoupons} cupón${availableCoupons === 1 ? "" : "es"} disponible${
        availableCoupons === 1 ? "" : "s"
      }`,
      detail: `Generados: ${customCoupons.length} · Canjeados: ${
        customCoupons.length - availableCoupons
      }`,
      tab: "cupones",
      cta: "Ver cupones",
    });
  }

  if (metrics.totalRoundsStarted > 0 && completionRate < 50) {
    alerts.push({
      icon: <AlertTriangle size={14} />,
      tone: "rose",
      title: "Finalización de partidas por debajo del 50 %",
      detail: `${completionRate}% de las partidas llegan al resultado`,
      tab: "metricas",
      cta: "Analizar",
    });
  }

  if (keyMeta.rotatedAt === null) {
    alerts.push({
      icon: <KeyRound size={14} />,
      tone: "rose",
      title: "La llave maestra de fábrica sigue en uso",
      detail: "Rótala para revocar accesos antiguos y reforzar el panel",
      tab: "seguridad",
      cta: "Revisar",
    });
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-lg tracking-wide text-slate-950 sm:text-xl">
            CENTRO DE MANDO
          </h2>
          <p className="text-[11px] leading-snug text-slate-800 sm:text-xs">
            Estado del negocio, cobros y actividad del panel en una sola vista.
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <span className="min-w-0 text-[10px] leading-snug text-slate-700 sm:text-[11px]">
            Datos:{" "}
            <span className="break-all font-mono font-semibold text-slate-950">
              {formatDateTime(metrics.lastUpdated)}
            </span>
          </span>
          <CeoButton
            variant="secondary"
            size="sm"
            className="shrink-0"
            icon={<RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />}
            onClick={onRefresh}
          >
            Actualizar
          </CeoButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <CeoBadge tone="emerald" icon={<ShieldCheck size={12} />}>
          Bóveda v{keyMeta.keyVersion}.0 activa
        </CeoBadge>
        <CeoBadge tone="neutral" icon={<Activity size={12} />}>
          {metrics.recentEvents.length} eventos recientes
        </CeoBadge>
        {pending.length > 0 ? (
          <CeoBadge tone="amber" icon={<CreditCard size={12} />}>
            {pending.length} por revisar
          </CeoBadge>
        ) : (
          <CeoBadge tone="emerald" icon={<CheckCircle2 size={12} />}>
            Cobros al día
          </CeoBadge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 md:grid-cols-3 md:gap-3 xl:grid-cols-6">
        <CeoKpi
          label="Ingresos aprobados"
          value={formatUsd(revenueApproved)}
          hint={`${approved.length} pago${approved.length === 1 ? "" : "s"} confirmado${
            approved.length === 1 ? "" : "s"
          }`}
          icon={<Wallet size={15} />}
          tone="emerald"
          onClick={() => onNavigate("cobros")}
        />
        <CeoKpi
          label="Por revisar"
          value={pending.length}
          hint={`${formatUsd(revenuePending)} pendientes`}
          icon={<Clock size={15} />}
          tone="amber"
          onClick={() => onNavigate("cobros")}
        />
        <CeoKpi
          label="Fundadores activos"
          value={`${activeFounders}/${founders.length}`}
          hint={`${guestPassesUsed} pases de invitado usados`}
          icon={<Crown size={15} />}
          tone="amber"
          onClick={() => onNavigate("fundadores")}
        />
        <CeoKpi
          label="Partidas iniciadas"
          value={formatNumber(metrics.totalRoundsStarted)}
          hint={`${metrics.totalRoundsCompleted} completadas · ${completionRate}%`}
          icon={<BarChart3 size={15} />}
          tone="blue"
          onClick={() => onNavigate("metricas")}
        />
        <CeoKpi
          label="Paywall → pago"
          value={`${paywallConversion}%`}
          hint={`${metrics.totalPaywallViews} vistas · ${approved.length} aprobados`}
          icon={<ArrowUpRight size={15} />}
          tone="purple"
          onClick={() => onNavigate("metricas")}
        />
        <CeoKpi
          label="Cupones disponibles"
          value={availableCoupons}
          hint={`${customCoupons.length} generados · ${usedCoupons.length} usados`}
          icon={<Ticket size={15} />}
          tone="blue"
          onClick={() => onNavigate("cupones")}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <CeoSection
            icon={<AlertTriangle size={16} />}
            tone="amber"
            title="REQUIERE TU ATENCIÓN"
            subtitle="Lo pendiente, ordenado por impacto."
            action={
              alerts.length ? (
                <CeoInlineLink onClick={() => onNavigate(alerts[0]!.tab)}>
                  Ir a lo urgente
                </CeoInlineLink>
              ) : null
            }
          >
            {alerts.length === 0 ? (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-6 text-center">
                <CheckCircle2 size={22} className="mx-auto mb-2 text-emerald-700" />
                <p className="text-sm font-semibold text-slate-950">Todo al día</p>
                <p className="text-xs font-medium text-slate-700">
                  No hay cobros, fundadores ni cupones esperando acción.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {alerts.slice(0, 4).map((alert) => (
                  <CeoAlertRow
                    key={alert.title}
                    icon={alert.icon}
                    tone={alert.tone}
                    title={alert.title}
                    detail={alert.detail}
                    action={
                      <CeoButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onNavigate(alert.tab)}
                      >
                        {alert.cta}
                      </CeoButton>
                    }
                  />
                ))}
              </div>
            )}
          </CeoSection>

          <CeoSection
            icon={<BarChart3 size={16} />}
            tone="blue"
            title="TENDENCIA DIARIA"
            subtitle="Partidas iniciadas y completadas en los últimos días."
          >
            <TrendBars metrics={metrics} />
          </CeoSection>

          <CeoSection
            icon={<Activity size={16} />}
            tone="amber"
            title="ACTIVIDAD RECIENTE DEL PANEL"
            subtitle="Últimas acciones sensibles registradas en auditoría."
            action={<CeoInlineLink onClick={() => onNavigate("seguridad")}>Ver todo</CeoInlineLink>}
          >
            <CeoAuditList entries={auditLog} limit={6} />
          </CeoSection>
        </div>

        <div className="flex flex-col gap-5">
          <CeoSection
            icon={<Sparkles size={16} />}
            tone="amber"
            title="ACCESOS RÁPIDOS"
            subtitle="Las tareas que más usas, a un toque."
          >
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
              <CeoButton
                variant="primary"
                size="sm"
                className="justify-start"
                icon={<Crown size={14} />}
                onClick={() => onNavigate("fundadores")}
              >
                Emitir fundador
              </CeoButton>
              <CeoButton
                variant="secondary"
                size="sm"
                className="justify-start"
                icon={<Ticket size={14} />}
                onClick={() => onNavigate("cupones")}
              >
                Generar cupones
              </CeoButton>
              <CeoButton
                variant="secondary"
                size="sm"
                className="justify-start"
                icon={<CreditCard size={14} />}
                onClick={() => onNavigate("cobros")}
              >
                Revisar cobros
              </CeoButton>
              <CeoButton
                variant="secondary"
                size="sm"
                className="justify-start"
                icon={<KeyRound size={14} />}
                onClick={() => onNavigate("seguridad")}
              >
                Seguridad
              </CeoButton>
            </div>
          </CeoSection>

          <CeoSection
            icon={<ShieldCheck size={16} />}
            tone="emerald"
            title="ESTADO DEL SISTEMA"
            subtitle="Resumen de la bóveda y la telemetría."
          >
            <dl className="space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <dt className="font-medium text-slate-800">Llave maestra</dt>
                <dd className="break-all text-right font-mono font-semibold text-slate-950">
                  {keyMeta.maskedPreview}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <dt className="font-medium text-slate-800">Última rotación</dt>
                <dd className="text-right font-medium text-slate-950">
                  {keyMeta.rotatedAt ? timeAgo(keyMeta.rotatedAt) : "Sin rotar"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <dt className="font-medium text-slate-800">Telemetría</dt>
                <dd className="text-right font-medium text-slate-950">
                  {timeAgo(metrics.lastUpdated)}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <dt className="font-medium text-slate-800">Cobros rechazados</dt>
                <dd className="text-right font-medium text-slate-950">{rejected.length}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <dt className="font-medium text-slate-800">Auditoría</dt>
                <dd className="text-right font-medium text-slate-950">
                  {auditLog.length} entradas
                </dd>
              </div>
            </dl>
            <div className="mt-3 rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-snug text-slate-800">
              <Users size={12} className="mr-1 inline" />
              {founders.length} fundadores registrados · {founders.length * 5} pases de invitación
              emitidos.
            </div>
          </CeoSection>
        </div>
      </div>
    </section>
  );
}
