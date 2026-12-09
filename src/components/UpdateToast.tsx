import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export const UPDATE_READY_EVENT = "impostor:update-ready";

export function UpdateToast() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onReady = () => setVisible(true);
    window.addEventListener(UPDATE_READY_EVENT, onReady);
    return () => window.removeEventListener(UPDATE_READY_EVENT, onReady);
  }, []);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-2xl border-2 border-accent/60 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
        <RefreshCw size={16} className="shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-xs font-semibold leading-snug text-white">
          Hay una nueva versión disponible.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-9 shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:brightness-110 active:scale-95 cursor-pointer"
        >
          Recargar
        </button>
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="min-h-9 shrink-0 rounded-lg border border-white/30 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/25 active:scale-95 cursor-pointer"
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
