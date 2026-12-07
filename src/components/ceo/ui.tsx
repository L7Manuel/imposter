import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Crown,
  Info,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { CeoAuditEntry } from "@/lib/ceo-audit.server";
import { AUDIT_ACTION_LABELS, auditActionTone, formatDateTime } from "./ceo-utils";

export type CeoTone = "amber" | "emerald" | "rose" | "blue" | "purple" | "neutral";
export type CeoFeedbackState = { type: "success" | "error" | "info"; text: string } | null;

const TONE_TEXT: Record<CeoTone, string> = {
  amber: "text-amber-300",
  emerald: "text-emerald-300",
  rose: "text-rose-300",
  blue: "text-blue-300",
  purple: "text-purple-300",
  neutral: "text-muted-foreground",
};

const TONE_BG: Record<CeoTone, string> = {
  amber: "bg-amber-500/10 border-amber-500/30",
  emerald: "bg-emerald-500/10 border-emerald-500/30",
  rose: "bg-rose-500/10 border-rose-500/30",
  blue: "bg-blue-500/10 border-blue-500/30",
  purple: "bg-purple-500/10 border-purple-500/30",
  neutral: "bg-white/5 border-white/10",
};

export function CeoSection({
  icon,
  title,
  subtitle,
  action,
  children,
  className,
  tone = "neutral",
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: CeoTone;
}) {
  return (
    <section className={cn("rounded-2xl glass-panel border border-white/10 p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {icon ? (
            <span className={cn("mt-0.5 rounded-xl border p-2", TONE_BG[tone], TONE_TEXT[tone])}>
              {icon}
            </span>
          ) : null}
          <div>
            <h3 className="font-display text-base text-foreground tracking-wide">{title}</h3>
            {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>
        {action ? <div className="flex items-center gap-2">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function CeoKpi({
  label,
  value,
  hint,
  icon,
  tone = "amber",
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: CeoTone;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs leading-snug text-muted-foreground">{label}</span>
        {icon ? (
          <span className={cn("rounded-lg border p-1.5", TONE_BG[tone], TONE_TEXT[tone])}>
            {icon}
          </span>
        ) : null}
      </div>
      <span className={cn("mt-2 block font-display text-2xl", TONE_TEXT[tone])}>{value}</span>
      {hint ? <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-2xl glass-panel border border-white/10 p-4 text-left transition hover:border-white/25 hover:bg-white/[0.04] cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return <div className="rounded-2xl glass-panel border border-white/10 p-4">{content}</div>;
}

type ButtonVariant = "primary" | "secondary" | "success" | "danger" | "ghost";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-amber-400 text-slate-950 hover:bg-amber-300 border border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.2)]",
  secondary: "bg-white/5 text-foreground hover:bg-white/10 border border-white/15",
  success: "bg-emerald-600 text-white hover:bg-emerald-500 border border-emerald-500/40",
  danger: "bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 border border-rose-500/30",
  ghost:
    "bg-transparent text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent",
};

export function CeoButton({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  children,
  className,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  loading?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer",
        size === "sm" ? "px-2.5 py-1.5 text-[11px]" : "px-4 py-2.5 text-xs",
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function CeoBadge({
  tone = "neutral",
  children,
  icon,
}: {
  tone?: CeoTone;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        TONE_BG[tone],
        TONE_TEXT[tone],
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function CeoFeedbackBanner({
  feedback,
  onDismiss,
}: {
  feedback: CeoFeedbackState;
  onDismiss?: () => void;
}) {
  if (!feedback) return null;
  const tone =
    feedback.type === "success" ? "emerald" : feedback.type === "error" ? "rose" : "blue";
  return (
    <div
      role="status"
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
        TONE_BG[tone],
        TONE_TEXT[tone],
      )}
    >
      <span className="flex items-start gap-2">
        {feedback.type === "success" ? (
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
        ) : feedback.type === "error" ? (
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
        ) : (
          <Info size={15} className="mt-0.5 shrink-0" />
        )}
        {feedback.text}
      </span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="rounded p-0.5 hover:bg-white/10 cursor-pointer"
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}

export function CeoEmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-8 text-center">
      {icon ? <span className="mb-2 text-muted-foreground/70">{icon}</span> : null}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {text ? <p className="mt-1 max-w-sm text-xs text-muted-foreground">{text}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function CeoSearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center">
      <Search size={14} className="pointer-events-none absolute left-3 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-white/15 bg-white/5 py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none"
      />
    </label>
  );
}

export function CeoFilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer",
        active
          ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
          : "border-white/10 bg-white/5 text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
      {typeof count === "number" ? (
        <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function CeoConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "danger",
  requireText,
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  requireText?: string | undefined;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      setTyped("");
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, loading, onClose]);

  if (!open) return null;
  const requiresMatch = Boolean(requireText);
  const matches = !requiresMatch || typed.trim() === requireText;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[oklch(0.18_0.03_250)] p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "rounded-xl border p-2",
              tone === "danger"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300",
            )}
          >
            <AlertTriangle size={20} />
          </span>
          <div className="min-w-0">
            <h3 id={titleId} className="font-display text-base text-foreground">
              {title}
            </h3>
            {description ? (
              <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {description}
              </div>
            ) : null}
          </div>
        </div>

        {requiresMatch ? (
          <div className="mt-4">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Escribe <span className="text-foreground">{requireText}</span> para continuar
            </label>
            <input
              ref={inputRef}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-foreground focus:border-rose-400 focus:outline-none"
              placeholder={requireText}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <CeoButton variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </CeoButton>
          <CeoButton
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={!matches}
            loading={loading}
          >
            {confirmLabel}
          </CeoButton>
        </div>
      </div>
    </div>
  );
}

function AuditIcon({ action }: { action: CeoAuditEntry["action"] }) {
  if (action.startsWith("payment.")) return <CreditCard size={14} />;
  if (action.startsWith("founder.")) return <Crown size={14} />;
  if (action.startsWith("coupon.")) return <Ticket size={14} />;
  if (action.startsWith("key.")) return <KeyRound size={14} />;
  if (action === "metrics.reset") return <RefreshCw size={14} />;
  if (action === "payments.config") return <RotateCcw size={14} />;
  if (action === "founder.delete" || action === "coupon.delete") return <Trash2 size={14} />;
  return <CheckCircle2 size={14} />;
}

const AUDIT_ICON_TONE: Record<string, string> = {
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  rose: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
};

export function CeoAuditList({
  entries,
  limit = 8,
  emptyText = "Sin acciones registradas todavía.",
}: {
  entries: CeoAuditEntry[];
  limit?: number;
  emptyText?: string;
}) {
  if (!entries.length) {
    return <p className="text-xs text-muted-foreground">{emptyText}</p>;
  }
  return (
    <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
      {entries.slice(0, limit).map((entry) => {
        const tone = auditActionTone(entry.action);
        return (
          <div
            key={entry.id}
            className="flex items-start gap-2.5 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2"
          >
            <span className={cn("mt-0.5 rounded-lg border p-1.5", AUDIT_ICON_TONE[tone])}>
              <AuditIcon action={entry.action} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-foreground">
                  {AUDIT_ACTION_LABELS[entry.action]}
                </span>
                <span className="text-[10px] text-muted-foreground">{entry.target}</span>
              </div>
              {entry.detail ? (
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{entry.detail}</p>
              ) : null}
              <div className="mt-0.5 flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
                <span>{formatDateTime(entry.at)}</span>
                <span>·</span>
                <span>{entry.device}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CeoAlertRow({
  icon,
  tone = "amber",
  title,
  detail,
  action,
}: {
  icon?: ReactNode;
  tone?: CeoTone;
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn("mt-0.5 rounded-lg border p-1.5", TONE_BG[tone], TONE_TEXT[tone])}>
          {icon ?? <AlertTriangle size={14} />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-foreground">{title}</p>
          {detail ? <p className="truncate text-[11px] text-muted-foreground">{detail}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CeoInlineLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
    >
      {children}
      <ChevronRight size={12} />
    </button>
  );
}

export function CeoIconButton({
  label,
  children,
  onClick,
  tone = "neutral",
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  tone?: CeoTone;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-lg border p-1.5 transition disabled:opacity-40 cursor-pointer",
        TONE_BG[tone],
        TONE_TEXT[tone],
        "hover:brightness-125",
      )}
    >
      {children}
    </button>
  );
}

export { XCircle };
