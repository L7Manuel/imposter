import { Megaphone } from "lucide-react";
import { getActiveAd, type AdSlotName } from "@/data/ads";

export interface AdSlotProps {
  slot: AdSlotName;
  /** Party Pass PRO oculta toda la publicidad. */
  hidden?: boolean;
  className?: string;
}

export function AdSlot({ slot, hidden, className = "" }: AdSlotProps) {
  if (hidden) return null;
  const ad = getActiveAd(slot);
  if (!ad) return null;

  return (
    <div
      aria-label="Publicidad"
      className={`flex w-full max-w-[280px] items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-left ${className}`}
    >
      <Megaphone size={12} className="shrink-0 text-muted-foreground/70" />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
          {ad.title}
        </span>
        <span className="block truncate text-[10px] text-muted-foreground/70">{ad.text}</span>
      </span>
    </div>
  );
}
