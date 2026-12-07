import { useState } from "react";
import { RefreshCw, Activity, Smartphone, Monitor, ShieldCheck } from "lucide-react";
import { getGlobalMetricsServerFn, GlobalMetrics } from "@/lib/telemetry-server";

export interface CeoMetricsTabProps {
  token: string | null;
  metrics: GlobalMetrics;
  isLoadingMetrics: boolean;
  fetchMetrics: (silent?: boolean) => Promise<void>;
}

export function CeoMetricsTab({
  token,
  metrics,
  isLoadingMetrics,
  fetchMetrics,
}: CeoMetricsTabProps) {
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [isResetting, setIsResetting] = useState(false);

  const handleResetMetrics = async () => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    if (
      !confirm(
        "¿Deseas reiniciar todas las métricas a 0? Esta acción queda registrada en auditoría.",
      )
    )
      return;
    setIsResetting(true);
    setFeedback(null);
    try {
      const res = await getGlobalMetricsServerFn({ data: { ceoToken: token, reset: true } });
      if (res && "error" in res && res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        setFeedback({ type: "success", text: "Métricas reiniciadas. Se registró la auditoría." });
        await fetchMetrics(true);
      }
    } catch {
      setFeedback({ type: "error", text: "No se pudo reiniciar. Revisa la conexión." });
    } finally {
      setIsResetting(false);
    }
  };

  const d = metrics.deviceCounts || { android: 0, ios: 0, desktop: 0 };
  const totalDevices = d.android + d.ios + d.desktop || 1;
  const pAndroid = Math.round((d.android / totalDevices) * 100);
  const pIos = Math.round((d.ios / totalDevices) * 100);
  const pDesktop = Math.round((d.desktop / totalDevices) * 100);

  return (
    <section className="flex flex-col gap-6">
      {/* Header de Telemetría */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg text-foreground">TELEMETRÍA Y RADAR EN VIVO</h3>
          <p className="text-xs text-muted-foreground">
            Métricas globales de juego y eventos en tiempo real desde Cloudflare Edge
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            Última sinc:{" "}
            <span className="font-mono text-foreground font-semibold">
              {metrics.lastUpdated ? new Date(metrics.lastUpdated).toLocaleTimeString() : "Ahora"}
            </span>
          </span>
          <button
            onClick={() => fetchMetrics()}
            className="flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <RefreshCw size={13} className={isLoadingMetrics ? "animate-spin" : ""} /> Actualizar
          </button>
        </div>
      </div>

      {feedback && (
        <p
          className={`rounded-xl px-3 py-2 text-xs font-medium border ${
            feedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Grid de 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl glass-panel p-4 border border-white/10">
          <span className="text-xs text-muted-foreground leading-snug">
            Partidas Iniciadas (sin contar tu teléfono)
          </span>
          <span className="font-display text-3xl text-amber-400 mt-2 block">
            {metrics.totalRoundsStarted}
          </span>
        </div>
        <div className="rounded-2xl glass-panel p-4 border border-white/10">
          <span className="text-xs text-muted-foreground">Partidas Completadas</span>
          <span className="font-display text-3xl text-emerald-400 mt-2 block">
            {metrics.totalRoundsCompleted}
          </span>
        </div>
        <div className="rounded-2xl glass-panel p-4 border border-white/10">
          <span className="text-xs text-muted-foreground">Vistas de Paywall</span>
          <span className="font-display text-3xl text-blue-400 mt-2 block">
            {metrics.totalPaywallViews}
          </span>
        </div>
        <div className="rounded-2xl glass-panel p-4 border border-white/10">
          <span className="text-xs text-muted-foreground">Instalaciones PWA</span>
          <span className="font-display text-3xl text-purple-400 mt-2 block">
            {metrics.totalPwaInstalls}
          </span>
        </div>
      </div>

      {/* Radar de Dispositivos */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10">
        <h4 className="font-display text-sm text-foreground mb-3 flex items-center gap-1.5">
          <Activity size={15} className="text-primary" /> RADAR DE DISPOSITIVOS
        </h4>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="flex items-center justify-center gap-1 text-emerald-400 text-xs mb-1">
              <Smartphone size={14} /> Android
            </div>
            <span className="font-display text-xl text-foreground block">{d.android}</span>
            <span className="text-[11px] text-muted-foreground">{pAndroid}%</span>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="flex items-center justify-center gap-1 text-blue-400 text-xs mb-1">
              <Smartphone size={14} /> iPhone (iOS)
            </div>
            <span className="font-display text-xl text-foreground block">{d.ios}</span>
            <span className="text-[11px] text-muted-foreground">{pIos}%</span>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="flex items-center justify-center gap-1 text-purple-400 text-xs mb-1">
              <Monitor size={14} /> PC / Desktop
            </div>
            <span className="font-display text-xl text-foreground block">{d.desktop}</span>
            <span className="text-[11px] text-muted-foreground">{pDesktop}%</span>
          </div>
        </div>
      </div>

      {/* Top Categorías */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10">
        <h3 className="font-display text-base text-foreground mb-3">CATEGORÍAS MÁS JUGADAS</h3>
        {Object.keys(metrics.categoryCounts || {}).length === 0 ? (
          <p className="text-xs text-muted-foreground">No hay categorías registradas aún.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(metrics.categoryCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([cat, count]) => (
                <div
                  key={cat}
                  className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs"
                >
                  <span className="text-foreground font-medium">{cat}</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-300 font-bold">
                    {count}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Feed de Actividad en Vivo */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10">
        <h4 className="font-display text-sm text-foreground mb-3">FEED DE ACTIVIDAD EN VIVO</h4>
        {!metrics.recentEvents || metrics.recentEvents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No hay eventos recientes registrados.</p>
        ) : (
          <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
            {metrics.recentEvents.slice(0, 10).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-lg bg-white/[0.02] border border-white/5 px-3 py-2 text-xs"
              >
                <span className="text-foreground font-medium">{ev.summary}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {ev.device}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Acciones de Mantenimiento */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-sm text-foreground">LIMPIAR ANALÍTICAS</h4>
          <p className="text-xs text-muted-foreground">
            Reinicia los contadores a 0 para una nueva fase de pruebas. Acción protegida y auditada.
          </p>
        </div>
        <button
          onClick={handleResetMetrics}
          disabled={isResetting}
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-rose-300 transition cursor-pointer"
        >
          {isResetting ? "Reiniciando..." : "Reiniciar Métricas"}
        </button>
      </div>

      {/* Auditoría */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10">
        <h4 className="font-display text-sm text-foreground mb-3 flex items-center gap-1.5">
          <ShieldCheck size={15} className="text-emerald-400" /> AUDITORÍA DE MÉTRICAS
        </h4>
        {!metrics.auditLog || metrics.auditLog.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sin acciones de auditoría registradas todavía.
          </p>
        ) : (
          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
            {metrics.auditLog.slice(0, 10).map((entry, idx) => (
              <div
                key={`${entry.at}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.02] border border-white/5 px-3 py-2 text-xs"
              >
                <span className="text-foreground">
                  <strong className="text-emerald-300 uppercase">{entry.action}</strong> por{" "}
                  {entry.by}
                  {entry.before
                    ? ` (antes: ${entry.before.roundsStarted} iniciadas, ${entry.before.pwaInstalls} instalaciones)`
                    : ""}
                </span>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
                  <span>{entry.device}</span>
                  <span>{new Date(entry.at).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
