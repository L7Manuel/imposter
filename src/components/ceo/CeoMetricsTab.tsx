import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import { getGlobalMetricsServerFn, GlobalMetrics } from "@/lib/telemetry-server";
import {
  CeoAlertRow,
  CeoBadge,
  CeoButton,
  CeoConfirmDialog,
  CeoEmptyState,
  CeoFeedbackBanner,
  CeoKpi,
  CeoSection,
  type CeoFeedbackState,
} from "./ui";
import { formatDateShort, formatDateTime, formatNumber, percent } from "./ceo-utils";

export interface CeoMetricsTabProps {
  token: string | null;
  metrics: GlobalMetrics;
  isLoadingMetrics: boolean;
  fetchMetrics: (silent?: boolean) => Promise<void>;
}

function TrendChart({ metrics }: { metrics: GlobalMetrics }) {
  const history = (metrics.history ?? []).slice(-10);
  if (history.length < 2) {
    return (
      <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3 py-6 text-center text-xs text-muted-foreground">
        La tendencia aparecerá cuando haya al menos dos días de actividad registrada.
      </p>
    );
  }

  const daily = history.slice(1).map((day, index) => {
    const previous = history[index]!;
    return {
      date: day.date,
      started: Math.max(0, day.roundsStarted - previous.roundsStarted),
      completed: Math.max(0, day.roundsCompleted - previous.roundsCompleted),
      paywalls: Math.max(0, day.paywallViews - previous.paywallViews),
    };
  });
  const max = Math.max(...daily.map((day) => day.started), 1);

  return (
    <div>
      <div className="flex h-36 items-end justify-between gap-2">
        {daily.map((day) => (
          <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex h-28 w-full items-end justify-center gap-0.5">
              <div
                className="w-2.5 rounded-t bg-amber-400/80"
                style={{ height: `${Math.max(4, Math.round((day.started / max) * 100))}%` }}
                title={`${day.started} iniciadas`}
              />
              <div
                className="w-2.5 rounded-t bg-emerald-400/80"
                style={{ height: `${Math.max(4, Math.round((day.completed / max) * 100))}%` }}
                title={`${day.completed} completadas`}
              />
              <div
                className="w-2.5 rounded-t bg-blue-400/70"
                style={{ height: `${Math.max(4, Math.round((day.paywalls / max) * 100))}%` }}
                title={`${day.paywalls} paywalls`}
              />
            </div>
            <span className="truncate text-[10px] text-muted-foreground">
              {formatDateShort(day.date)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Iniciadas
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Completadas
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-blue-400" /> Paywalls
        </span>
      </div>
    </div>
  );
}

export function CeoMetricsTab({
  token,
  metrics,
  isLoadingMetrics,
  fetchMetrics,
}: CeoMetricsTabProps) {
  const [feedback, setFeedback] = useState<CeoFeedbackState>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);

  const d = metrics.deviceCounts || { android: 0, ios: 0, desktop: 0 };
  const totalDevices = d.android + d.ios + d.desktop || 1;
  const completionRate = percent(metrics.totalRoundsCompleted, metrics.totalRoundsStarted);
  const paywallRate = percent(metrics.totalRoundsStarted, metrics.totalPaywallViews);
  const categories = useMemo(
    () =>
      Object.entries(metrics.categoryCounts || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12),
    [metrics.categoryCounts],
  );

  const handleResetMetrics = async () => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    setIsResetting(true);
    setFeedback(null);
    try {
      const res = await getGlobalMetricsServerFn({ data: { ceoToken: token, reset: true } });
      if (res && "error" in res && res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "success", text: "Métricas reiniciadas. La acción quedó auditada." });
        await fetchMetrics(true);
      }
    } catch {
      setFeedback({ type: "error", text: "No se pudo reiniciar. Revisa la conexión." });
    } finally {
      setIsResetting(false);
      setIsResetOpen(false);
    }
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl tracking-wide text-foreground">TELEMETRÍA Y RADAR</h2>
          <p className="text-xs text-muted-foreground">
            Actividad del juego, conversión y tendencia diaria.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            Sincronizado:{" "}
            <span className="font-mono font-semibold text-foreground">
              {metrics.lastUpdated ? formatDateTime(metrics.lastUpdated) : "Ahora"}
            </span>
          </span>
          <CeoButton
            variant="secondary"
            size="sm"
            icon={<RefreshCw size={13} className={isLoadingMetrics ? "animate-spin" : ""} />}
            onClick={() => void fetchMetrics()}
          >
            Actualizar
          </CeoButton>
        </div>
      </div>

      <CeoFeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-wrap items-center gap-2">
        <CeoBadge tone="emerald" icon={<CheckCircle2 size={12} />}>
          {formatNumber(metrics.totalRoundsCompleted)} partidas completadas
        </CeoBadge>
        <CeoBadge tone="amber" icon={<Activity size={12} />}>
          {metrics.recentEvents.length} eventos recientes
        </CeoBadge>
        <CeoBadge tone="blue" icon={<BarChart3 size={12} />}>
          {metrics.history?.length ?? 0} días de historial
        </CeoBadge>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <CeoKpi
          label="Partidas iniciadas"
          value={formatNumber(metrics.totalRoundsStarted)}
          hint="Sin contar tu teléfono"
          icon={<BarChart3 size={15} />}
          tone="amber"
        />
        <CeoKpi
          label="Completadas"
          value={formatNumber(metrics.totalRoundsCompleted)}
          hint={`${completionRate}% de finalización`}
          icon={<CheckCircle2 size={15} />}
          tone="emerald"
        />
        <CeoKpi
          label="Vistas de paywall"
          value={formatNumber(metrics.totalPaywallViews)}
          hint={`${paywallRate}% abren el modal`}
          icon={<ArrowUpRight size={15} />}
          tone="blue"
        />
        <CeoKpi
          label="Instalaciones PWA"
          value={formatNumber(metrics.totalPwaInstalls)}
          hint="App instalada en el dispositivo"
          icon={<Smartphone size={15} />}
          tone="purple"
        />
        <CeoKpi
          label="Finalización"
          value={`${completionRate}%`}
          hint="Partidas que llegan al resultado"
          icon={<TrendingUp size={15} />}
          tone={completionRate < 50 ? "rose" : "emerald"}
        />
        <CeoKpi
          label="Conversión paywall"
          value={`${paywallRate}%`}
          hint="Paywall que inician una partida"
          icon={<ArrowUpRight size={15} />}
          tone="blue"
        />
      </div>

      <CeoSection
        icon={<BarChart3 size={16} />}
        tone="blue"
        title="TENDENCIA DIARIA"
        subtitle="Eventos nuevos por día en los últimos registros."
      >
        <TrendChart metrics={metrics} />
      </CeoSection>

      <div className="grid gap-5 lg:grid-cols-2">
        <CeoSection
          icon={<Activity size={16} />}
          tone="amber"
          title="RADAR DE DISPOSITIVOS"
          subtitle="Desde dónde se está jugando."
        >
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              {
                label: "Android",
                value: d.android,
                icon: <Smartphone size={14} />,
                tone: "text-emerald-400",
              },
              {
                label: "iPhone",
                value: d.ios,
                icon: <Smartphone size={14} />,
                tone: "text-blue-400",
              },
              {
                label: "PC / Desktop",
                value: d.desktop,
                icon: <Monitor size={14} />,
                tone: "text-purple-400",
              },
            ].map((device) => (
              <div key={device.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div
                  className={`mb-1 flex items-center justify-center gap-1 text-xs ${device.tone}`}
                >
                  {device.icon} {device.label}
                </div>
                <span className="block font-display text-xl text-foreground">{device.value}</span>
                <span className="text-[11px] text-muted-foreground">
                  {percent(device.value, totalDevices)}%
                </span>
              </div>
            ))}
          </div>
        </CeoSection>

        <CeoSection
          icon={<TrendingUp size={16} />}
          tone="emerald"
          title="CATEGORÍAS MÁS JUGADAS"
          subtitle="Ranking acumulado de categorías."
        >
          {categories.length === 0 ? (
            <CeoEmptyState
              title="Sin categorías registradas"
              text="Aún no hay partidas por categoría."
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map(([category, count]) => (
                <div
                  key={category}
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-foreground">{category}</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-bold text-amber-300">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CeoSection>
      </div>

      <CeoSection
        icon={<Activity size={16} />}
        tone="blue"
        title="FEED DE ACTIVIDAD EN VIVO"
        subtitle="Últimos eventos capturados en el borde."
      >
        {metrics.recentEvents.length === 0 ? (
          <CeoEmptyState title="Sin eventos recientes" text="La actividad aparecerá aquí." />
        ) : (
          <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
            {metrics.recentEvents.slice(0, 12).map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs"
              >
                <span className="font-medium text-foreground">{event.summary}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {event.device}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {new Date(event.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CeoSection>

      <CeoSection
        icon={<ShieldCheck size={16} />}
        tone="rose"
        title="MANTENIMIENTO"
        subtitle="Reinicia los contadores para una nueva fase de pruebas."
      >
        <CeoAlertRow
          tone="rose"
          title="Limpiar analíticas globales"
          detail="Reinicia iniciadas, completadas, paywalls e instalaciones. La acción queda auditada."
          action={
            <CeoButton
              variant="danger"
              size="sm"
              icon={<RotateCcw size={13} />}
              onClick={() => setIsResetOpen(true)}
              disabled={isResetting}
            >
              Reiniciar métricas
            </CeoButton>
          }
        />
      </CeoSection>

      <CeoSection
        icon={<ShieldCheck size={16} />}
        tone="emerald"
        title="AUDITORÍA DE MÉTRICAS"
        subtitle="Reinicios y lecturas registradas por la telemetría."
      >
        {metrics.auditLog.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sin acciones de auditoría registradas todavía.
          </p>
        ) : (
          <div className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-1">
            {metrics.auditLog.slice(0, 10).map((entry, index) => (
              <div
                key={`${entry.at}-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs"
              >
                <span className="text-foreground">
                  <strong className="uppercase text-emerald-300">{entry.action}</strong> por{" "}
                  {entry.by}
                  {entry.before
                    ? ` (antes: ${entry.before.roundsStarted} iniciadas, ${entry.before.pwaInstalls} instalaciones)`
                    : ""}
                </span>
                <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  <span>{entry.device}</span>
                  <span>{formatDateTime(entry.at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CeoSection>

      <CeoConfirmDialog
        open={isResetOpen}
        title="Reiniciar métricas globales"
        tone="danger"
        confirmLabel="Reiniciar todo"
        requireText="REINICIAR"
        loading={isResetting}
        description="Todos los contadores volverán a cero. El historial diario también se limpia. Esta acción queda registrada en auditoría."
        onConfirm={() => void handleResetMetrics()}
        onClose={() => setIsResetOpen(false)}
      />
    </section>
  );
}
