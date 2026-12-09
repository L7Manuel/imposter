import { useState } from "react";
import {
  Check,
  Copy,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { CeoAuditEntry } from "@/lib/ceo-audit.server";
import {
  CeoAuditList,
  CeoBadge,
  CeoButton,
  CeoConfirmDialog,
  CeoFeedbackBanner,
  CeoSection,
  CeoTone,
  type CeoFeedbackState,
} from "./ui";
import { formatDateTime, timeAgo } from "./ceo-utils";

export interface CeoSecurityTabProps {
  token: string | null;
  keyVersion: number;
  maskedKeyPreview: string;
  rotatedAt: number | null;
  decryptedCodes: string[];
  candidateMasterKey: string;
  setCandidateMasterKey: (value: string) => void;
  hasCopiedCandidate: boolean;
  setHasCopiedCandidate: (value: boolean) => void;
  isRotatingKey: boolean;
  keyVaultFeedback: CeoFeedbackState;
  setKeyVaultFeedback: (value: CeoFeedbackState) => void;
  copiedKey: string | null;
  copyToClipboard: (text: string, key: string) => void;
  auditLog: CeoAuditEntry[];
  onGenerateCandidate: () => Promise<void>;
  onActivate: () => Promise<void>;
  onResetFactory: () => Promise<void>;
  onLogout: () => void;
}

const STAT_CARDS: Array<{ label: string; tone: CeoTone }> = [
  { label: "Estado", tone: "emerald" },
  { label: "Llave", tone: "amber" },
  { label: "Cupones", tone: "blue" },
];

export function CeoSecurityTab({
  token,
  keyVersion,
  maskedKeyPreview,
  rotatedAt,
  decryptedCodes,
  candidateMasterKey,
  setCandidateMasterKey,
  hasCopiedCandidate,
  setHasCopiedCandidate,
  isRotatingKey,
  keyVaultFeedback,
  setKeyVaultFeedback,
  copiedKey,
  copyToClipboard,
  auditLog,
  onGenerateCandidate,
  onActivate,
  onResetFactory,
  onLogout,
}: CeoSecurityTabProps) {
  const [confirmActivate, setConfirmActivate] = useState(false);
  const [confirmFactory, setConfirmFactory] = useState(false);

  const runActivate = async () => {
    await onActivate();
    setConfirmActivate(false);
  };

  const runResetFactory = async () => {
    await onResetFactory();
    setConfirmFactory(false);
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl tracking-wide text-slate-950">SEGURIDAD Y LLAVE</h2>
          <p className="text-xs text-slate-700">
            Bóveda criptográfica, rotación de la llave maestra y auditoría del panel.
          </p>
        </div>
        <CeoButton variant="danger" size="sm" icon={<Trash2 size={13} />} onClick={onLogout}>
          Salir Modo CEO
        </CeoButton>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white shadow-sm border border-emerald-500/30 bg-emerald-500/[0.06] p-4">
          <span className="block text-xs text-slate-700">{STAT_CARDS[0]!.label} de bóveda</span>
          <div className="mt-2 flex items-center gap-2">
            <ShieldCheck size={20} className="text-emerald-400" />
            <span className="font-display text-xl tracking-wide text-emerald-400">
              BLINDAJE ACTIVO
            </span>
          </div>
          <span className="mt-1 block text-[11px] text-slate-700">
            Versión de seguridad: <strong className="text-slate-950">v{keyVersion}.0</strong>
          </span>
        </div>

        <div className="rounded-2xl bg-white shadow-sm border border-amber-400/30 bg-amber-500/[0.05] p-4">
          <span className="block text-xs text-slate-700">Llave maestra en vigor</span>
          <span className="mt-2 block break-all font-mono text-lg font-bold text-amber-300">
            {maskedKeyPreview}
          </span>
          <span className="mt-1 block text-[11px] text-slate-700">
            {rotatedAt ? `Rotada ${timeAgo(rotatedAt)}` : "Configuración inicial de fábrica"}
          </span>
        </div>

        <div className="rounded-2xl bg-white shadow-sm border border-sky-400/25 bg-sky-500/[0.05] p-4">
          <span className="block text-xs text-slate-700">Bóveda de cupones VIP</span>
          <span className="mt-2 block font-display text-xl text-sky-300">
            {decryptedCodes.length} / 10 descifrados
          </span>
          <span className="mt-1 block text-[11px] text-slate-700">
            Aislada contra rotación de clave
          </span>
        </div>
      </div>

      <CeoFeedbackBanner feedback={keyVaultFeedback} onDismiss={() => setKeyVaultFeedback(null)} />

      <div className="rounded-3xl bg-white shadow-sm border-2 border-amber-400/35 bg-gradient-to-br from-amber-500/10 via-background to-emerald-500/5 p-6 shadow-2xl">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/20 text-amber-300 shadow-lg">
              <KeyRound size={24} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Rotación criptográfica SHA-256 en caliente
              </span>
              <h3 className="font-display text-2xl tracking-wide text-slate-950">
                GENERADOR DE LLAVE MAESTRA
              </h3>
            </div>
          </div>
          <CeoBadge tone="emerald">Respaldo automático en Discord</CeoBadge>
        </div>

        <p className="text-xs leading-relaxed text-slate-700">
          Genera una nueva llave firmada o escribe una personalizada. Al activarla,{" "}
          <strong className="text-slate-950">tu sesión se actualiza sin interrupción</strong>, los
          demás dispositivos con la llave anterior quedan desconectados al instante y el bot Atlas
          envía una copia de seguridad a tu canal privado de Discord.
        </p>

        <div className="mt-4 space-y-3 rounded-2xl border-2 border-slate-900 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="rounded-lg border-2 border-amber-500 bg-amber-100 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900">
              Nueva llave maestra candidata
            </label>
            <CeoButton
              variant="secondary"
              size="sm"
              className=""
              icon={<RefreshCw size={12} />}
              onClick={() => void onGenerateCandidate()}
              disabled={isRotatingKey}
            >
              Generar otra
            </CeoButton>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={candidateMasterKey}
              onChange={(event) => {
                setCandidateMasterKey(event.target.value.toUpperCase());
                setHasCopiedCandidate(false);
              }}
              placeholder="CEO-XXXX-YYYY"
              maxLength={32}
              className="min-w-0 flex-1 rounded-xl border-2 border-slate-900 bg-white px-3 py-3 text-center font-mono text-lg font-extrabold tracking-[0.14em] text-slate-950 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-300/40 sm:px-4 sm:text-xl"
            />
            <CeoButton
              variant={
                copiedKey === "candidate-ceo-key" || hasCopiedCandidate ? "success" : "secondary"
              }
              icon={
                copiedKey === "candidate-ceo-key" || hasCopiedCandidate ? (
                  <Check size={15} />
                ) : (
                  <Copy size={15} />
                )
              }
              onClick={() => {
                copyToClipboard(candidateMasterKey, "candidate-ceo-key");
                setHasCopiedCandidate(true);
              }}
              className={
                copiedKey === "candidate-ceo-key" || hasCopiedCandidate
                  ? "justify-center"
                  : "justify-center"
              }
            >
              {copiedKey === "candidate-ceo-key" || hasCopiedCandidate
                ? "¡Llave copiada!"
                : "1. Copiar llave"}
            </CeoButton>
          </div>
          <p className="text-[11px] leading-snug text-slate-800">
            Mínimo 6 caracteres. Cópiala antes de activarla: al confirmar, los demás dispositivos
            quedan desconectados al instante.
          </p>
        </div>

        <div className="mt-4 flex flex-col items-center gap-3 pt-2 sm:flex-row">
          <CeoButton
            variant="primary"
            icon={<Sparkles size={16} />}
            loading={isRotatingKey}
            disabled={!token || candidateMasterKey.trim().length < 6}
            onClick={() => setConfirmActivate(true)}
            className="w-full flex-1 py-3.5 text-sm sm:w-auto"
          >
            2. Activar nueva llave y revocar anterior
          </CeoButton>

          <CeoButton
            variant="contrast"
            icon={<RotateCcw size={14} />}
            disabled={isRotatingKey || !token}
            onClick={() => setConfirmFactory(true)}
            className="w-full py-3.5 sm:w-auto"
          >
            Restaurar llave de fábrica
          </CeoButton>
        </div>
      </div>

      <CeoSection
        icon={<History size={16} />}
        tone="emerald"
        title="AUDITORÍA UNIFICADA"
        subtitle="Cobros, fundadores, cupones, llave y métricas en un solo registro."
        action={
          <span className="text-[11px] text-slate-700">
            {auditLog.length} entradas · última {auditLog[0] ? formatDateTime(auditLog[0].at) : "—"}
          </span>
        }
      >
        <CeoAuditList entries={auditLog} limit={40} emptyText="Aún no hay acciones registradas." />
      </CeoSection>

      <CeoConfirmDialog
        open={confirmActivate}
        title="Activar nueva llave maestra"
        tone="primary"
        confirmLabel="Activar y revocar"
        loading={isRotatingKey}
        description={
          <span>
            Se activará la llave candidata y se revocarán las sesiones de todos los demás
            dispositivos. Asegúrate de haberla copiado.
            <br />
            <strong className="mt-1 block font-mono text-slate-950">
              {candidateMasterKey || "—"}
            </strong>
          </span>
        }
        onConfirm={() => void runActivate()}
        onClose={() => setConfirmActivate(false)}
      />

      <CeoConfirmDialog
        open={confirmFactory}
        title="Restaurar llave de fábrica"
        tone="danger"
        confirmLabel="Restaurar de fábrica"
        requireText="RESTAURAR"
        loading={isRotatingKey}
        description="Se restaurará la llave original de fábrica y se revocarán las sesiones actuales. Tendrás que volver a iniciar sesión con la clave de fábrica."
        onConfirm={() => void runResetFactory()}
        onClose={() => setConfirmFactory(false)}
      />
    </section>
  );
}
