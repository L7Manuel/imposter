import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  FounderRecord,
  issueFounderServerFn,
  manageFounderStatusServerFn,
} from "@/lib/coupon-server";
import {
  CeoBadge,
  CeoButton,
  CeoConfirmDialog,
  CeoEmptyState,
  CeoFeedbackBanner,
  CeoFilterChip,
  CeoIconButton,
  CeoSection,
  CeoSearchInput,
  type CeoFeedbackState,
} from "./ui";
import { downloadCsv, formatDateShort, timeAgo } from "./ceo-utils";

export interface CeoFoundersTabProps {
  token: string | null;
  founders: FounderRecord[];
  setFounders: React.Dispatch<React.SetStateAction<FounderRecord[]>>;
  isLoadingFounders: boolean;
  fetchFounders: (silent?: boolean) => Promise<void>;
  copiedKey: string | null;
  copyToClipboard: (text: string, key: string) => void;
  onChanged?: () => void;
}

type FounderFilter = "all" | "active" | "pending";
type PendingFounderAction = "activate" | "reset" | "delete";

const ACTION_COPY: Record<
  PendingFounderAction,
  { title: string; description: string; confirm: string; requireText?: string }
> = {
  activate: {
    title: "Confirmar Pase Fundador",
    description:
      "Se marcará como canjeado manualmente. Úsalo solo si verificaste el pago por fuera del panel.",
    confirm: "Confirmar fundador",
  },
  reset: {
    title: "Liberar Pase Fundador",
    description: "El código volverá a quedar disponible para que el cliente lo canjee de nuevo.",
    confirm: "Liberar código",
  },
  delete: {
    title: "Eliminar Fundador",
    description:
      "Se borrará el registro y sus 5 pases de invitación. Esta acción no se puede deshacer.",
    confirm: "Eliminar definitivamente",
    requireText: "ELIMINAR",
  },
};

function buildFounderWhatsAppUrl(code: string, name: string): string {
  const directUrl = `https://imposter.manu-07games.workers.dev/?code=${code}`;
  const text = `¡Hola ${name || ""}! Aquí tienes tu Pase Fundador Vitalicio oficial para Imposter.

Código Exclusivo: ${code}
Actívalo en 1 toque aquí: ${directUrl}

Al abrir el enlace y pulsar "Activar", tendrás acceso ilimitado permanente en tu teléfono y 5 Pases Fiesta de 24h para regalar a tus amigos.

Únete a nuestro canal VIP en Discord:
https://discord.gg/9W92kXn4kS`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function buildGuestPassWhatsAppUrl(passCode: string, founderName: string): string {
  const directUrl = `https://imposter.manu-07games.workers.dev/?code=${passCode}`;
  const text = `¡Hola! ${founderName || "Un Miembro Fundador"} te acaba de regalar un Pase Fiesta Oficial de 24 Horas para Imposter.

Código de Fiesta: ${passCode}
Actívalo en 1 toque aquí: ${directUrl}

¡Todo desbloqueado para la fiesta de hoy!`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function CeoFoundersTab({
  token,
  founders,
  setFounders,
  isLoadingFounders,
  fetchFounders,
  copiedKey,
  copyToClipboard,
  onChanged,
}: CeoFoundersTabProps) {
  const [newFounderName, setNewFounderName] = useState("");
  const [issuedFounder, setIssuedFounder] = useState<FounderRecord | null>(null);
  const [expandedFounder, setExpandedFounder] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FounderFilter>("all");
  const [feedback, setFeedback] = useState<CeoFeedbackState>(null);
  const [isIssuing, setIsIssuing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    action: PendingFounderAction;
    founder: FounderRecord;
  } | null>(null);

  const totalFounders = founders.length;
  const activeFounders = founders.filter((founder) => founder.redeemedAt !== null).length;
  const pendingFounders = totalFounders - activeFounders;
  const totalGuestPassesUsed = founders.reduce(
    (total, founder) =>
      total + founder.guestPasses.filter((pass) => pass.redeemedAt !== null).length,
    0,
  );

  const filteredFounders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return founders.filter((founder) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "active" && founder.redeemedAt !== null) ||
        (filter === "pending" && founder.redeemedAt === null);
      const matchesSearch =
        !term ||
        founder.name.toLowerCase().includes(term) ||
        founder.code.toLowerCase().includes(term) ||
        String(founder.number).includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [founders, filter, search]);

  const handleIssueFounder = async () => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    setIsIssuing(true);
    setFeedback(null);
    try {
      const trimmedName = newFounderName.trim();
      const res = await issueFounderServerFn({
        data: trimmedName ? { ceoToken: token, name: trimmedName } : { ceoToken: token },
      });
      if (res.success && res.founder) {
        setIssuedFounder(res.founder);
        setNewFounderName("");
        setFounders((prev) => [...prev, res.founder!]);
        setFeedback({
          type: "success",
          text: `Pase Fundador #${res.founder.number} emitido. Código listo para enviar.`,
        });
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: res.error || "No se pudo emitir el Pase Fundador." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al emitir el Pase Fundador." });
    } finally {
      setIsIssuing(false);
    }
  };

  const runFounderAction = async (
    founder: FounderRecord,
    action: PendingFounderAction,
  ): Promise<void> => {
    if (!token) {
      setFeedback({ type: "error", text: "Sesión CEO no válida. Vuelve a iniciar sesión." });
      return;
    }
    setActionLoading(`${action}-${founder.number}`);
    setFeedback(null);
    try {
      const res = await manageFounderStatusServerFn({
        data: { ceoToken: token, founderNumber: founder.number, action },
      });
      if (res.success && res.founders) {
        setFounders(res.founders);
        if (action === "delete" && issuedFounder?.number === founder.number) {
          setIssuedFounder(null);
        }
        setFeedback({
          type: "success",
          text:
            action === "delete"
              ? `Fundador #${founder.number} eliminado.`
              : action === "activate"
                ? `Fundador #${founder.number} confirmado.`
                : `Fundador #${founder.number} liberado para canje.`,
        });
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: res.error || "No se pudo actualizar el fundador." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al actualizar el fundador." });
    } finally {
      setActionLoading(null);
      setPendingAction(null);
    }
  };

  const handleExport = () => {
    downloadCsv(
      `fundadores-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Numero", "Nombre", "Codigo", "Estado", "Emitido", "Canjeado", "Pases usados"],
      filteredFounders.map((founder) => [
        founder.number,
        founder.name,
        founder.code,
        founder.redeemedAt ? "Activo" : "Pendiente",
        new Date(founder.issuedAt).toISOString(),
        founder.redeemedAt ? new Date(founder.redeemedAt).toISOString() : "",
        founder.guestPasses.filter((pass) => pass.redeemedAt !== null).length,
      ]),
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl glass-panel border border-white/10 p-4">
          <span className="text-xs text-muted-foreground">Pases Fundador Emitidos</span>
          <span className="mt-2 block font-display text-3xl text-amber-400">{totalFounders}</span>
        </div>
        <div className="rounded-2xl glass-panel border border-white/10 p-4">
          <span className="text-xs text-muted-foreground">Fundadores Activos</span>
          <span className="mt-2 block font-display text-3xl text-emerald-400">
            {activeFounders}
          </span>
          <span className="text-[11px] text-muted-foreground">{pendingFounders} sin canjear</span>
        </div>
        <div className="rounded-2xl glass-panel border border-white/10 p-4">
          <span className="text-xs text-muted-foreground">Pases de Invitación Usados</span>
          <span className="mt-2 block font-display text-3xl text-blue-400">
            {totalGuestPassesUsed} / {totalFounders * 5}
          </span>
        </div>
      </div>

      <CeoFeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <CeoSection
        icon={<UserPlus size={16} />}
        tone="amber"
        title="EMITIR NUEVO PASE FUNDADOR"
        subtitle="Genera un código vitalicio y sus 5 pases de invitación para enviarlo por WhatsApp."
      >
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            placeholder="Nombre del Fundador (ej: Carlos Gómez)"
            value={newFounderName}
            onChange={(event) => setNewFounderName(event.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-amber-400 focus:outline-none"
          />
          <CeoButton
            variant="primary"
            icon={<Sparkles size={16} />}
            loading={isIssuing}
            onClick={handleIssueFounder}
            className="sm:w-auto"
          >
            Emitir Pase Fundador
          </CeoButton>
        </div>

        {issuedFounder ? (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-300">
                Pase #{issuedFounder.number} emitido para {issuedFounder.name}
              </span>
              <div className="flex items-center gap-2">
                <CeoButton
                  variant="secondary"
                  size="sm"
                  icon={
                    copiedKey === `issued-${issuedFounder.number}` ? (
                      <Check size={12} className="text-emerald-400" />
                    ) : (
                      <Copy size={12} />
                    )
                  }
                  onClick={() =>
                    copyToClipboard(issuedFounder.code, `issued-${issuedFounder.number}`)
                  }
                >
                  Copiar
                </CeoButton>
                <a
                  href={buildFounderWhatsAppUrl(issuedFounder.code, issuedFounder.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-500"
                >
                  <Send size={12} /> WhatsApp
                </a>
              </div>
            </div>
            <p className="rounded-lg border border-amber-500/20 bg-black/40 py-2 text-center font-mono text-xl font-bold tracking-wider text-amber-400">
              {issuedFounder.code}
            </p>
          </div>
        ) : null}
      </CeoSection>

      <CeoSection
        icon={<Users size={16} />}
        tone="amber"
        title="REGISTRO DE FUNDADORES"
        subtitle="Busca, filtra y gestiona cada pase y sus invitaciones."
        action={
          <div className="flex items-center gap-2">
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<Download size={13} />}
              onClick={handleExport}
              disabled={filteredFounders.length === 0}
            >
              CSV
            </CeoButton>
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={13} className={isLoadingFounders ? "animate-spin" : ""} />}
              onClick={() => fetchFounders()}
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
            placeholder="Buscar por nombre, código o número…"
          />
          <div className="flex flex-wrap gap-1.5">
            <CeoFilterChip
              active={filter === "all"}
              onClick={() => setFilter("all")}
              count={totalFounders}
            >
              Todos
            </CeoFilterChip>
            <CeoFilterChip
              active={filter === "active"}
              onClick={() => setFilter("active")}
              count={activeFounders}
            >
              Activos
            </CeoFilterChip>
            <CeoFilterChip
              active={filter === "pending"}
              onClick={() => setFilter("pending")}
              count={pendingFounders}
            >
              Pendientes
            </CeoFilterChip>
          </div>
        </div>

        {isLoadingFounders ? (
          <div className="space-y-3 py-2" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton-gold h-16 w-full" />
            ))}
          </div>
        ) : filteredFounders.length === 0 ? (
          <CeoEmptyState
            icon={<Search size={22} />}
            title={founders.length === 0 ? "Aún no hay fundadores" : "Sin resultados"}
            text={
              founders.length === 0
                ? "Emite el primer Pase Fundador con el formulario de arriba."
                : "Prueba con otro nombre, código o filtro."
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredFounders.map((founder) => {
              const usedCount = founder.guestPasses.filter(
                (pass) => pass.redeemedAt !== null,
              ).length;
              const isExpanded = expandedFounder === founder.number;

              return (
                <div
                  key={founder.number}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-4 transition hover:border-white/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 font-display text-lg text-amber-400">
                        #{founder.number}
                      </div>
                      <div>
                        <h4 className="font-display text-base text-foreground">{founder.name}</h4>
                        <p className="font-mono text-xs text-amber-400">{founder.code}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Emitido{" "}
                          {formatDateShort(new Date(founder.issuedAt).toISOString().slice(0, 10))} ·{" "}
                          {timeAgo(founder.issuedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <CeoBadge tone={founder.redeemedAt ? "emerald" : "amber"}>
                        {founder.redeemedAt ? "Canjeado (Activo)" : "Esperando canje"}
                      </CeoBadge>

                      {founder.redeemedAt === null ? (
                        <CeoButton
                          variant="success"
                          size="sm"
                          icon={<CheckCircle2 size={12} />}
                          loading={actionLoading === `activate-${founder.number}`}
                          onClick={() => setPendingAction({ action: "activate", founder })}
                        >
                          Confirmar
                        </CeoButton>
                      ) : (
                        <CeoButton
                          variant="secondary"
                          size="sm"
                          icon={<RotateCcw size={12} />}
                          loading={actionLoading === `reset-${founder.number}`}
                          onClick={() => setPendingAction({ action: "reset", founder })}
                        >
                          Liberar
                        </CeoButton>
                      )}

                      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-muted-foreground">
                        {usedCount}/5 pases
                      </span>

                      <CeoIconButton
                        label="Copiar código"
                        onClick={() => copyToClipboard(founder.code, `fndr-${founder.number}`)}
                      >
                        {copiedKey === `fndr-${founder.number}` ? (
                          <Check size={14} className="text-emerald-400" />
                        ) : (
                          <Copy size={14} />
                        )}
                      </CeoIconButton>

                      <a
                        href={buildFounderWhatsAppUrl(founder.code, founder.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Enviar por WhatsApp"
                        aria-label="Enviar por WhatsApp"
                        className="rounded-lg border border-emerald-500/30 bg-emerald-600/20 p-1.5 text-emerald-400 transition hover:bg-emerald-600/30"
                      >
                        <Send size={14} />
                      </a>

                      <CeoIconButton
                        label="Eliminar fundador"
                        tone="rose"
                        onClick={() => setPendingAction({ action: "delete", founder })}
                      >
                        <Trash2 size={14} />
                      </CeoIconButton>

                      <CeoIconButton
                        label={isExpanded ? "Ocultar pases" : "Ver pases"}
                        onClick={() => setExpandedFounder(isExpanded ? null : founder.number)}
                      >
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </CeoIconButton>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        5 pases de invitación de 24h de {founder.name}:
                      </span>
                      <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {founder.guestPasses.map((pass) => (
                          <div
                            key={pass.passIndex}
                            className="flex items-center justify-between rounded-lg border border-white/10 bg-black/30 p-2.5 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-display text-muted-foreground">
                                  Pase #{pass.passIndex}:
                                </span>
                                <span className="font-mono font-semibold text-foreground">
                                  {pass.code}
                                </span>
                              </div>
                              <span
                                className={`mt-0.5 block text-[10px] font-medium ${
                                  pass.redeemedAt !== null
                                    ? "text-emerald-400"
                                    : "text-amber-400/80"
                                }`}
                              >
                                {pass.redeemedAt !== null
                                  ? `Canjeado (${pass.redeemedBy || "Invitado"})`
                                  : "Disponible"}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <CeoIconButton
                                label="Copiar pase"
                                onClick={() =>
                                  copyToClipboard(
                                    pass.code,
                                    `pass-${founder.number}-${pass.passIndex}`,
                                  )
                                }
                              >
                                {copiedKey === `pass-${founder.number}-${pass.passIndex}` ? (
                                  <Check size={12} className="text-emerald-400" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </CeoIconButton>
                              <a
                                href={buildGuestPassWhatsAppUrl(pass.code, founder.name)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Enviar pase por WhatsApp"
                                aria-label="Enviar pase por WhatsApp"
                                className="rounded-lg border border-emerald-500/30 bg-emerald-600/20 p-1.5 text-emerald-400 transition hover:bg-emerald-600/30"
                              >
                                <Send size={12} />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CeoSection>

      <CeoConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTION_COPY[pendingAction.action].title : ""}
        description={
          pendingAction ? (
            <span>
              {ACTION_COPY[pendingAction.action].description}
              <br />
              <strong className="text-foreground">
                Fundador #{pendingAction.founder.number} · {pendingAction.founder.name}
              </strong>
            </span>
          ) : null
        }
        confirmLabel={pendingAction ? ACTION_COPY[pendingAction.action].confirm : "Confirmar"}
        requireText={
          pendingAction?.action === "delete" ? ACTION_COPY.delete.requireText : undefined
        }
        loading={Boolean(
          pendingAction &&
          actionLoading === `${pendingAction.action}-${pendingAction.founder.number}`,
        )}
        onConfirm={() => {
          if (!pendingAction) return;
          void runFounderAction(pendingAction.founder, pendingAction.action);
        }}
        onClose={() => setPendingAction(null)}
      />
    </section>
  );
}
