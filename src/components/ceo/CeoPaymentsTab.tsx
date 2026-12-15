import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Coins,
  CreditCard,
  DollarSign,
  Download,
  RefreshCw,
  Save,
  TrendingUp,
  Undo2,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  reviewPaymentServerFn,
  savePaymentConfigServerFn,
  testDiscordWebhookServerFn,
} from "@/lib/coupon-server";
import { PaymentConfig, PendingPayment } from "@/lib/payment-config";
import { STORAGE_KEYS } from "@/lib/security";
import {
  CeoButton,
  CeoConfirmDialog,
  CeoEmptyState,
  CeoFeedbackBanner,
  CeoFilterChip,
  CeoKpi,
  CeoSearchInput,
  CeoSection,
  type CeoFeedbackState,
} from "./ui";
import {
  downloadCsv,
  formatBs,
  formatDateTime,
  formatUsd,
  getPaymentAmountUsd,
  paymentStatusLabel,
  planLabel,
  sumPaymentsUsd,
} from "./ceo-utils";

export interface CeoPaymentsTabProps {
  token: string | null;
  payments: PendingPayment[];
  setPayments: React.Dispatch<React.SetStateAction<PendingPayment[]>>;
  isLoadingPayments: boolean;
  fetchPayments: (
    curToken?: string | null,
    fetchConfig?: boolean,
    silent?: boolean,
  ) => Promise<void>;
  paymentConfig: PaymentConfig;
  setPaymentConfig: React.Dispatch<React.SetStateAction<PaymentConfig>>;
  onChanged?: () => void;
}

type PaymentFilter = "all" | "pending" | "approved" | "rejected";

interface ChannelTestResult {
  state: "loading" | "ok" | "error";
  routedCorrectly?: boolean;
  routeLabel?: string;
}

const FILTER_LABELS: Record<PaymentFilter, string> = {
  all: "Todos",
  pending: "Pendientes",
  approved: "Aprobados",
  rejected: "Rechazados",
};

function validateConfig(config: PaymentConfig): string[] {
  const errors: string[] = [];
  if (!config.pagoMovil.banco.trim()) errors.push("Indica el banco receptor de Pago Móvil.");
  if (!config.pagoMovil.telefono.trim()) errors.push("Falta el teléfono de Pago Móvil.");
  if (!config.pagoMovil.cedula.trim()) errors.push("Falta la cédula o RIF del titular.");
  if (!config.pagoMovil.titular.trim()) errors.push("Falta el nombre del titular.");
  if (!Number.isFinite(config.pagoMovil.tasaBs) || config.pagoMovil.tasaBs <= 0) {
    errors.push("La tasa de cambio debe ser mayor que cero.");
  }
  if (!config.binancePay.payId.trim()) errors.push("Falta el ID numérico de Binance Pay.");
  if (!config.binancePay.nickname.trim()) errors.push("Falta el nickname de Binance.");
  if (config.internationalLink && !/^https?:\/\//i.test(config.internationalLink.trim())) {
    errors.push("El enlace de checkout debe empezar por http:// o https://.");
  }
  return errors;
}

export function CeoPaymentsTab({
  token,
  payments,
  setPayments,
  isLoadingPayments,
  fetchPayments,
  paymentConfig,
  setPaymentConfig,
  onChanged,
}: CeoPaymentsTabProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PaymentFilter>("pending");
  const [feedback, setFeedback] = useState<CeoFeedbackState>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pendingReview, setPendingReview] = useState<{
    payment: PendingPayment;
    action: "approve" | "reject";
  } | null>(null);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configErrors, setConfigErrors] = useState<string[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [channelTests, setChannelTests] = useState<
    Partial<Record<"pagos" | "fundador" | "metricas", ChannelTestResult>>
  >({});
  const baselineRef = useRef(JSON.stringify(paymentConfig));

  const handleTestChannel = async (category: "pagos" | "fundador" | "metricas") => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    setChannelTests((prev) => ({ ...prev, [category]: { state: "loading" } }));
    try {
      const res = await testDiscordWebhookServerFn({ data: { ceoToken: token, category } });
      setChannelTests((prev) => ({
        ...prev,
        [category]: res.success
          ? {
              state: "ok",
              routedCorrectly: Boolean(res.routedCorrectly),
              routeLabel: res.routeLabel ?? "",
            }
          : { state: "error" },
      }));
    } catch {
      setChannelTests((prev) => ({ ...prev, [category]: { state: "error" } }));
    }
  };

  useEffect(() => {
    if (!isDirty) baselineRef.current = JSON.stringify(paymentConfig);
  }, [paymentConfig, isDirty]);

  const updateConfig = (next: PaymentConfig) => {
    setPaymentConfig(next);
    setIsDirty(true);
    setConfigErrors([]);
  };

  const counts = useMemo(
    () => ({
      all: payments.length,
      pending: payments.filter((payment) => payment.status === "pending").length,
      approved: payments.filter((payment) => payment.status === "approved").length,
      rejected: payments.filter((payment) => payment.status === "rejected").length,
    }),
    [payments],
  );

  const approvedUsd = useMemo(
    () => sumPaymentsUsd(payments.filter((payment) => payment.status === "approved")),
    [payments],
  );
  const pendingUsd = useMemo(
    () => sumPaymentsUsd(payments.filter((payment) => payment.status === "pending")),
    [payments],
  );

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return payments.filter((payment) => {
      const matchesFilter = filter === "all" || payment.status === filter;
      const matchesSearch =
        !term ||
        payment.customerName.toLowerCase().includes(term) ||
        payment.reference.toLowerCase().includes(term) ||
        payment.id.toLowerCase().includes(term) ||
        planLabel(payment).toLowerCase().includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [payments, filter, search]);

  const handleReview = async () => {
    if (!token || !pendingReview) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    const { payment, action } = pendingReview;
    setActionLoading(`${action}-${payment.id}`);
    setFeedback(null);
    try {
      const res = await reviewPaymentServerFn({
        data: { ceoToken: token, paymentId: payment.id, action },
      });
      if (res.success && res.payments) {
        setPayments(res.payments);
        setFeedback({
          type: "success",
          text:
            action === "approve"
              ? `Pago de ${payment.customerName} aprobado y acceso PRO emitido.`
              : `Pago de ${payment.customerName} marcado como rechazado.`,
        });
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: res.error || "No se pudo revisar el pago." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al revisar el pago." });
    } finally {
      setActionLoading(null);
      setPendingReview(null);
    }
  };

  const handleSaveConfig = async () => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    const errors = validateConfig(paymentConfig);
    if (errors.length > 0) {
      setConfigErrors(errors);
      setFeedback({ type: "error", text: "Revisa los datos de cobro antes de guardar." });
      return;
    }
    setIsSavingConfig(true);
    setFeedback(null);
    setConfigErrors([]);
    try {
      const res = await savePaymentConfigServerFn({
        data: { ceoToken: token, config: paymentConfig },
      });
      if (res.success) {
        // Solo persistimos en localStorage cuando el servidor confirmó.
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEYS.PAYMENT_CONFIG, JSON.stringify(paymentConfig));
        }
        baselineRef.current = JSON.stringify(paymentConfig);
        setIsDirty(false);
        setFeedback({
          type: "success",
          text: "Datos de cobro guardados y sincronizados con el paywall.",
        });
        onChanged?.();
      } else {
        setFeedback({
          type: "error",
          text: res.error || "El servidor rechazó la configuración.",
        });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al guardar la configuración." });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleDiscard = () => {
    try {
      setPaymentConfig(JSON.parse(baselineRef.current) as PaymentConfig);
    } catch {
      /* baseline corrupta: no hacemos nada */
    }
    setIsDirty(false);
    setConfigErrors([]);
    setFeedback({
      type: "info",
      text: "Cambios descartados; se restauró la última versión guardada.",
    });
  };

  const handleExport = () => {
    downloadCsv(
      `cobros-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "ID",
        "Cliente",
        "Referencia",
        "Metodo",
        "Plan",
        "Estado",
        "Monto USD",
        "Creado",
        "Aprobado",
      ],
      filteredPayments.map((payment) => [
        payment.id,
        payment.customerName,
        payment.reference,
        payment.method,
        planLabel(payment),
        paymentStatusLabel(payment.status),
        getPaymentAmountUsd(payment).toFixed(2),
        new Date(payment.createdAt).toISOString(),
        payment.approvedAt ? new Date(payment.approvedAt).toISOString() : "",
      ]),
    );
  };

  const tasa = paymentConfig.pagoMovil.tasaBs || 0;
  const reviewIsDanger = pendingReview?.action === "reject";

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 md:gap-3 lg:grid-cols-4">
        <CeoKpi
          label="Ingresos aprobados"
          value={formatUsd(approvedUsd)}
          hint={`${counts.approved} pagos confirmados`}
          icon={<Wallet size={15} />}
          tone="emerald"
        />
        <CeoKpi
          label="Por revisar"
          value={counts.pending}
          hint={`${formatUsd(pendingUsd)} en espera`}
          icon={<DollarSign size={15} />}
          tone="amber"
        />
        <CeoKpi
          label="Rechazados"
          value={counts.rejected}
          hint="Pagos descartados"
          icon={<XCircle size={15} />}
          tone="rose"
        />
        <CeoKpi
          label="Tasa activa"
          value={formatBs(tasa)}
          hint="por cada $1 USD en Pago Móvil"
          icon={<TrendingUp size={15} />}
          tone="blue"
        />
      </div>

      <CeoFeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <CeoSection
        icon={<CreditCard size={16} />}
        tone="amber"
        title="BANDEJA DE COBROS"
        subtitle="Revisa, aprueba o rechaza transferencias reportadas."
        action={
          <div className="flex items-center gap-2">
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<Download size={13} />}
              onClick={handleExport}
              disabled={filteredPayments.length === 0}
            >
              CSV
            </CeoButton>
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={13} className={isLoadingPayments ? "animate-spin" : ""} />}
              onClick={() => void fetchPayments()}
            >
              Actualizar
            </CeoButton>
          </div>
        }
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <CeoSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar por cliente, referencia o plan…"
          />
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(FILTER_LABELS) as PaymentFilter[]).map((key) => (
              <CeoFilterChip
                key={key}
                active={filter === key}
                onClick={() => setFilter(key)}
                count={counts[key]}
              >
                {FILTER_LABELS[key]}
              </CeoFilterChip>
            ))}
          </div>
        </div>

        {isLoadingPayments ? (
          <div className="space-y-3 py-2" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton-gold h-20 w-full" />
            ))}
          </div>
        ) : filteredPayments.length === 0 ? (
          <CeoEmptyState
            icon={<CreditCard size={22} />}
            title={payments.length === 0 ? "Sin transferencias reportadas" : "Sin resultados"}
            text={
              payments.length === 0
                ? "Los cobros aparecerán aquí en cuanto un cliente reporte su pago."
                : "Prueba con otro término o cambia el filtro."
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredPayments.map((payment) => (
              <div
                key={payment.id}
                className="cv-auto-row flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 transition hover:border-slate-300"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base text-slate-950">
                      {payment.customerName}
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-700">
                      {formatUsd(getPaymentAmountUsd(payment))}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] uppercase text-slate-700">
                      {payment.method}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-700">
                      {planLabel(payment)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-700">
                    Ref: <span className="font-mono">#{payment.reference}</span> ·{" "}
                    {formatDateTime(payment.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {payment.status === "pending" ? (
                    <>
                      <CeoButton
                        variant="success"
                        size="sm"
                        icon={<CheckCircle2 size={13} />}
                        loading={actionLoading === `approve-${payment.id}`}
                        onClick={() => setPendingReview({ payment, action: "approve" })}
                      >
                        Aprobar
                      </CeoButton>
                      <CeoButton
                        variant="danger"
                        size="sm"
                        icon={<XCircle size={13} />}
                        loading={actionLoading === `reject-${payment.id}`}
                        onClick={() => setPendingReview({ payment, action: "reject" })}
                      >
                        Rechazar
                      </CeoButton>
                    </>
                  ) : (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        payment.status === "approved"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-700"
                      }`}
                    >
                      {paymentStatusLabel(payment.status)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CeoSection>

      <CeoSection
        icon={<Wallet size={16} />}
        tone="blue"
        title="CUENTAS RECEPTORAS"
        subtitle="Datos que los clientes ven en el paywall. Valida antes de guardar."
        action={
          isDirty ? (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Cambios sin guardar
            </span>
          ) : (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              Sincronizado
            </span>
          )
        }
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-2">
              <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                VES
              </span>
              <h4 className="font-display text-sm text-slate-950">PAGO MÓVIL (BOLÍVARES)</h4>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">Banco Receptor</span>
                <input
                  type="text"
                  value={paymentConfig.pagoMovil.banco}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      pagoMovil: { ...paymentConfig.pagoMovil, banco: event.target.value },
                    })
                  }
                  placeholder="ej: Banesco (0134)"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">Teléfono Registrado</span>
                <input
                  type="text"
                  value={paymentConfig.pagoMovil.telefono}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      pagoMovil: { ...paymentConfig.pagoMovil, telefono: event.target.value },
                    })
                  }
                  placeholder="ej: 0414-1234567"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">Cédula / RIF</span>
                <input
                  type="text"
                  value={paymentConfig.pagoMovil.cedula}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      pagoMovil: { ...paymentConfig.pagoMovil, cedula: event.target.value },
                    })
                  }
                  placeholder="ej: V-12345678"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">Titular</span>
                <input
                  type="text"
                  value={paymentConfig.pagoMovil.titular}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      pagoMovil: { ...paymentConfig.pagoMovil, titular: event.target.value },
                    })
                  }
                  placeholder="ej: Manuel Sanchez"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-bold text-amber-800">
                  Tasa de Cambio (Bs por cada $1 USD)
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={paymentConfig.pagoMovil.tasaBs || ""}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      pagoMovil: {
                        ...paymentConfig.pagoMovil,
                        tasaBs: Number.parseFloat(event.target.value) || 0,
                      },
                    })
                  }
                  placeholder="ej: 901.61"
                  className="w-full rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 font-mono text-sm font-bold text-amber-800 focus:border-amber-400 focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <Coins size={15} className="text-amber-700" />
                <h4 className="font-display text-sm text-slate-950">BINANCE PAY</h4>
              </div>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                0% Comisión
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">ID Numérico</span>
                <input
                  type="text"
                  value={paymentConfig.binancePay.payId}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      binancePay: { ...paymentConfig.binancePay, payId: event.target.value },
                    })
                  }
                  placeholder="ej: 123456789"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-700">Nickname / Usuario</span>
                <input
                  type="text"
                  value={paymentConfig.binancePay.nickname}
                  onChange={(event) =>
                    updateConfig({
                      ...paymentConfig,
                      binancePay: { ...paymentConfig.binancePay, nickname: event.target.value },
                    })
                  }
                  placeholder="ej: ManuGamer"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-2">
              <CreditCard size={15} className="text-blue-700" />
              <h4 className="font-display text-sm text-slate-950">
                PASARELA INTERNACIONAL (TARJETAS)
              </h4>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-700">Enlace de Checkout Externo</span>
              <input
                type="text"
                value={paymentConfig.internationalLink || ""}
                onChange={(event) =>
                  updateConfig({ ...paymentConfig, internationalLink: event.target.value })
                }
                placeholder="https://whop.com/imposter"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="rounded-xl border border-amber-400/30 bg-amber-50/60 p-4">
            <h4 className="mb-3 flex items-center gap-1.5 font-display text-sm text-amber-800">
              <DollarSign size={15} /> CONVERSIÓN EN VIVO PARA EL PAYWALL
            </h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              {[
                { label: "Pase Fiesta (24h)", usd: 0.99 },
                { label: "Fin de Semana (72h)", usd: 1.99 },
                { label: "Pase Mensual (30d)", usd: 3.99 },
                { label: "Fundador Vitalicio", usd: 9.8 },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-300 bg-amber-50 p-3"
                >
                  <span className="block text-[11px] text-slate-700">{item.label}</span>
                  <span className="mt-0.5 block font-bold text-slate-950">
                    ${item.usd.toFixed(2)} USD
                  </span>
                  <span className="mt-1.5 block font-mono text-sm font-bold text-amber-800">
                    {formatBs(item.usd * tasa)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {configErrors.length > 0 ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                <AlertTriangle size={14} /> Corrige antes de guardar:
              </p>
              <ul className="mt-1 list-inside list-disc text-[11px] text-rose-700">
                {configErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CeoButton
                variant="primary"
                icon={<Save size={14} />}
                loading={isSavingConfig}
                onClick={handleSaveConfig}
                disabled={!isDirty && !isSavingConfig}
              >
                Guardar Datos de Cobro
              </CeoButton>
              {isDirty ? (
                <CeoButton
                  variant="ghost"
                  icon={<Undo2 size={13} />}
                  onClick={handleDiscard}
                  disabled={isSavingConfig}
                >
                  Descartar
                </CeoButton>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <Bell size={12} className="text-emerald-700" />
              <span>Puente interno con Discord activo</span>
            </div>
          </div>
        </div>
      </CeoSection>

      <CeoSection
        icon={<Bell size={16} />}
        tone="blue"
        title="DIAGNÓSTICO DISCORD"
        subtitle="Envía un mensaje de prueba a cada canal y confirma por dónde se entregó."
      >
        <div className="flex flex-wrap gap-2">
          {(["pagos", "fundador", "metricas"] as const).map((category) => {
            const result = channelTests[category];
            const channel =
              category === "pagos"
                ? "#pagos-imposter"
                : category === "fundador"
                  ? "#fundador"
                  : "#métricas";
            return (
              <CeoButton
                key={category}
                size="sm"
                variant={
                  result?.state === "ok"
                    ? "success"
                    : result?.state === "error"
                      ? "danger"
                      : "secondary"
                }
                loading={result?.state === "loading"}
                onClick={() => void handleTestChannel(category)}
              >
                {result?.state === "ok" ? (
                  <CheckCircle2 size={13} />
                ) : result?.state === "error" ? (
                  <XCircle size={13} />
                ) : (
                  <Bell size={13} />
                )}
                Probar {channel}
              </CeoButton>
            );
          })}
        </div>
        {Object.entries(channelTests).map(([category, result]) =>
          result?.state === "ok" || result?.state === "error" ? (
            <p
              key={category}
              className={`mt-2 text-[11px] font-medium ${
                result.state === "error"
                  ? "text-rose-700"
                  : result.routedCorrectly
                    ? "text-emerald-700"
                    : "text-amber-800"
              }`}
            >
              {category === "pagos"
                ? "#pagos-imposter"
                : category === "fundador"
                  ? "#fundador"
                  : "#métricas"}
              :
              {result.state === "error"
                ? " no se pudo entregar."
                : result.routedCorrectly
                  ? ` entregado por ${result.routeLabel}.`
                  : ` ⚠️ entregado por fallback (${result.routeLabel}), revisa ese webhook.`}
            </p>
          ) : null,
        )}
        <p className="mt-2 text-[11px] leading-snug text-slate-700">
          Si una prueba llega por fallback, el webhook de ese canal está vacío o mal copiado.
        </p>
      </CeoSection>

      <CeoConfirmDialog
        open={Boolean(pendingReview)}
        title={pendingReview?.action === "approve" ? "Aprobar pago" : "Rechazar pago"}
        tone={reviewIsDanger ? "danger" : "primary"}
        confirmLabel={pendingReview?.action === "approve" ? "Aprobar y emitir" : "Rechazar pago"}
        loading={Boolean(
          pendingReview && actionLoading === `${pendingReview.action}-${pendingReview.payment.id}`,
        )}
        description={
          pendingReview ? (
            <span>
              {pendingReview.action === "approve"
                ? "Se emitirá el acceso PRO del cliente y se notificará a Discord. Esta acción no se puede deshacer desde el panel."
                : "El pago quedará marcado como rechazado y no se emitirá ningún acceso."}
              <br />
              <strong className="text-slate-950">
                {pendingReview.payment.customerName} ·{" "}
                {formatUsd(getPaymentAmountUsd(pendingReview.payment))} ·{" "}
                {planLabel(pendingReview.payment)}
              </strong>
            </span>
          ) : null
        }
        onConfirm={() => void handleReview()}
        onClose={() => setPendingReview(null)}
      />
    </section>
  );
}
