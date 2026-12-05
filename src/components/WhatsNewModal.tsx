import { useEffect, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { APP_VERSION, CHANGELOG, type ChangelogEntry } from "@/data/changelog";

export const WHATS_NEW_STORAGE_KEY = "impostor-last-seen-version";

export function WhatsNewModal() {
  const [entry, setEntry] = useState<ChangelogEntry | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/") return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(WHATS_NEW_STORAGE_KEY);
    } catch {
      /* storage bloqueado: mostrar solo en esta visita */
    }
    if (seen === APP_VERSION) return;
    const latest = CHANGELOG[0];
    if (!latest) return;
    const t = setTimeout(() => setEntry(latest), 700);
    return () => clearTimeout(t);
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_VERSION);
    } catch {
      /* ignore */
    }
    setEntry(null);
  };

  if (!entry) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novedades"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 sm:backdrop-blur-md p-4 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-sm rounded-2xl glass-panel glass-noise border border-white/10 p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
            <Sparkles size={13} /> Novedades
          </span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Cerrar novedades"
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>

        <h2 className="mt-1 font-display text-lg tracking-wider text-foreground">{entry.title}</h2>
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Versión {entry.version} · {entry.date}
        </p>

        <ul className="mt-3 space-y-1.5">
          {entry.items.map((item) => (
            <li
              key={item}
              className="flex items-start gap-1.5 text-[12px] leading-relaxed text-foreground/85"
            >
              <Check size={13} className="mt-0.5 shrink-0 text-emerald-400" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={dismiss}
          className="mt-4 w-full rounded-xl bg-primary py-2.5 text-xs font-extrabold uppercase tracking-wider text-primary-foreground transition hover:brightness-110 active:scale-95 cursor-pointer"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
