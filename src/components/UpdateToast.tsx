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
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-2xl border border-accent/40 bg-black/90 p-2.5 shadow-2xl backdrop-blur">
        <RefreshCw size={15} className="shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-[11px] font-semibold leading-tight text-foreground">
          Hay una nueva versión disponible.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="shrink-0 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:brightness-110 active:scale-95 cursor-pointer"
        >
          Recargar
        </button>
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-muted-foreground transition hover:text-foreground active:scale-95 cursor-pointer"
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
