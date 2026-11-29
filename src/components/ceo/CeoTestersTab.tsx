import { useEffect, useState } from "react";
import {
  RefreshCw,
  Edit3,
  Save,
  MessageCircle,
  Check,
  Copy,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { VIP_COUPON_HASHES_ORDERED, STORAGE_KEYS } from "@/lib/security";
import {
  consumeSingleUseCouponServerFn,
  generateTesterCouponsServerFn,
  getCustomCouponsServerFn,
  deleteCustomCouponServerFn,
} from "@/lib/coupon-server";

interface CustomCouponView {
  code: string;
  hash: string;
  durationHours: number;
  label: string;
  createdAt: number;
  activatedAt: number | null;
}

export interface CeoTestersTabProps {
  token: string | null;
  decryptedCodes: string[];
  usedCoupons: string[];
  couponNames: Record<number, string>;
  setCouponNames: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  fetchTesterStatuses: () => Promise<void>;
  copiedKey: string | null;
  copyToClipboard: (text: string, key: string) => void;
}

export function CeoTestersTab({
  token,
  decryptedCodes,
  usedCoupons,
  couponNames,
  setCouponNames,
  fetchTesterStatuses,
  copiedKey,
  copyToClipboard,
}: CeoTestersTabProps) {
  const [editingCouponIdx, setEditingCouponIdx] = useState<number | null>(null);
  const [editingNameInput, setEditingNameInput] = useState("");
  const [isResettingHash, setIsResettingHash] = useState<string | null>(null);

  // Generador de lotes dinámicos (Bloque 8)
  const [batchQuantity, setBatchQuantity] = useState<number>(10);
  const [batchDuration, setBatchDuration] = useState<number>(48);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generateFeedback, setGenerateFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [lastGenerated, setLastGenerated] = useState<string[]>([]);
  const [customCoupons, setCustomCoupons] = useState<CustomCouponView[]>([]);
  const [isLoadingCustom, setIsLoadingCustom] = useState<boolean>(false);
  const [openCoupon, setOpenCoupon] = useState<string | null>(null);

  // Cargar el registro de cupones dinámicos al abrir el tab (y si cambia el token).
  useEffect(() => {
    if (token) void fetchCustomCoupons(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo reacciona al token
  }, [token]);

  const fetchCustomCoupons = async (silent = false) => {
    if (!silent) setIsLoadingCustom(true);
    try {
      const res = await getCustomCouponsServerFn({ data: { ceoToken: token ?? undefined } });
      if (res.success && Array.isArray(res.coupons)) {
        setCustomCoupons(res.coupons);
      }
    } catch {
      /* ignore */
    } finally {
      if (!silent) setIsLoadingCustom(false);
    }
  };

  const handleGenerateBatch = async () => {
    setIsGenerating(true);
    setGenerateFeedback(null);
    setLastGenerated([]);
    try {
      const res = await generateTesterCouponsServerFn({
        data: {
          ceoToken: token ?? undefined,
          quantity: batchQuantity,
          durationHours: batchDuration,
        },
      });
      if (res.success && res.codes.length > 0) {
        setLastGenerated(res.codes);
        setGenerateFeedback({
          type: "success",
          text: `¡Lote generado! ${res.codes.length} cupones de ${res.durationHours}h listos para repartir.`,
        });
        await fetchCustomCoupons(true);
      } else {
        setGenerateFeedback({ type: "error", text: res.error || "No se pudo generar el lote." });
      }
    } catch {
      setGenerateFeedback({ type: "error", text: "Error de red al generar el lote." });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteCustom = async (hash: string) => {
    setIsResettingHash(hash);
    try {
      await deleteCustomCouponServerFn({ data: { ceoToken: token ?? undefined, hash } });
      await fetchCustomCoupons(true);
    } catch {
      /* ignore */
    } finally {
      setIsResettingHash(null);
    }
  };

  const handleResetCoupon = async (couponIdHash: string) => {
    setIsResettingHash(couponIdHash || "ALL");
    try {
      await consumeSingleUseCouponServerFn({
        data: {
          couponIdHash,
          action: "reset",
          ceoToken: token ?? "",
        },
      });
      await Promise.all([fetchTesterStatuses(), fetchCustomCoupons(true)]);
    } catch {
      /* ignore */
    } finally {
      setIsResettingHash(null);
    }
  };

  const handleSaveTesterName = (num: number) => {
    const clean = editingNameInput.trim() || (num === 1 ? "Ivana" : `Tester #${num}`);
    const updated = { ...couponNames, [num]: clean };
    setCouponNames(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.COUPON_NAMES, JSON.stringify(updated));
    }
    setEditingCouponIdx(null);
    setEditingNameInput("");
  };

  const buildTesterWhatsAppUrl = (code: string, testerName: string, hours = 48) => {
    const name = testerName?.trim() || "Tester VIP";
    const directUrl = `https://imposter.manu-07games.workers.dev/?code=${code}`;
    const text = `¡Hola ${name}! 🧪 Aquí tienes tu cupón exclusivo de Tester VIP para Imposter (${hours} horas de acceso PRO gratuito).

🔑 Tu Cupón: ${code}
📲 Activa en 1 toque aquí: ${directUrl}

Al tocar el enlace, se abrirá el juego y tu pase VIP de ${hours} horas quedará listo para activar con todas las categorías y modos desbloqueados. ¡Que empiece la fiesta!`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <section className="flex flex-col gap-6">
      {/* GENERADOR DE LOTES DINÁMICOS (Bloque 8) */}
      <div className="rounded-2xl glass-panel p-5 border border-primary/30 bg-primary/[0.04]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-lg text-foreground mb-1 flex items-center gap-2">
              <Sparkles size={18} className="text-primary" />
              GENERADOR DE CUPONES VIP
            </h3>
            <p className="text-xs text-muted-foreground">
              Crea lotes nuevos de cupones de prueba sin tocar código. La validez vive en la bóveda
              del servidor y los códigos se pueden <strong>Liberar</strong> o{" "}
              <strong>Eliminar</strong> cuando quieras.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2">
            <select
              value={batchQuantity}
              onChange={(e) => setBatchQuantity(Number(e.target.value))}
              className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-xs font-bold text-foreground outline-none focus:border-primary cursor-pointer"
              title="Cantidad de cupones"
            >
              {[5, 10, 15, 20].map((n) => (
                <option key={n} value={n} className="bg-slate-900">
                  {n} cupones
                </option>
              ))}
            </select>
            <select
              value={batchDuration}
              onChange={(e) => setBatchDuration(Number(e.target.value))}
              className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-xs font-bold text-foreground outline-none focus:border-primary cursor-pointer"
              title="Duración de cada cupón"
            >
              <option value={24} className="bg-slate-900">
                24 horas
              </option>
              <option value={48} className="bg-slate-900">
                48 horas
              </option>
              <option value={72} className="bg-slate-900">
                72 horas
              </option>
              <option value={168} className="bg-slate-900">
                7 días
              </option>
            </select>
            <button
              onClick={handleGenerateBatch}
              disabled={isGenerating}
              className="flex items-center shrink-0 gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles size={13} />
              {isGenerating ? "Generando…" : "Generar Lote"}
            </button>
          </div>
        </div>

        {generateFeedback && (
          <p
            className={`mb-3 rounded-xl px-3 py-2 text-xs font-bold ${
              generateFeedback.type === "success"
                ? "bg-emerald-500/15 border border-emerald-400/30 text-emerald-300"
                : "bg-destructive/15 border border-destructive/30 text-destructive"
            }`}
          >
            {generateFeedback.text}
          </p>
        )}

        {lastGenerated.length > 0 && (
          <div className="mb-3 rounded-xl bg-primary/10 border border-primary/30 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-2">
              Cupones recién generados (cópialos ya)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {lastGenerated.map((code) => (
                <button
                  key={code}
                  onClick={() => copyToClipboard(code, `new-${code}`)}
                  className="rounded-lg bg-black/40 border border-primary/30 px-2 py-1 font-mono text-[11px] font-bold text-foreground hover:border-primary transition cursor-pointer"
                  title="Copiar"
                >
                  {copiedKey === `new-${code}` ? (
                    <Check size={11} className="inline text-emerald-400" />
                  ) : (
                    code
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Lista de cupones dinámicos */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Cupones dinámicos ({customCoupons.filter((c) => c.activatedAt === null).length}/
            {customCoupons.length} disponibles)
          </span>
          <button
            onClick={() => void fetchCustomCoupons()}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <RefreshCw size={12} className={isLoadingCustom ? "animate-spin" : ""} /> Sincronizar
          </button>
        </div>

        {customCoupons.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 border border-dashed border-white/15 rounded-xl">
            Aún no generas lotes propios. Usa el botón de arriba para crear tu primer lote.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {customCoupons.map((c) => {
              const isUsed = c.activatedAt !== null;
              const isOpenRow = openCoupon === c.hash;
              return (
                <div
                  key={c.hash}
                  className="flex items-center justify-between rounded-xl bg-white/[0.02] border border-white/10 px-3 py-2 text-xs gap-2"
                >
                  <button
                    onClick={() => setOpenCoupon(isOpenRow ? null : c.hash)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                    title={isUsed ? "Consumido — clic para ver detalles" : "Clic para gestionar"}
                  >
                    <span className="font-mono font-bold text-foreground">{c.code}</span>
                    <span className="ml-2 text-[10px] text-muted-foreground">
                      {c.durationHours}h
                    </span>
                    <span
                      className={`ml-2 text-[10px] font-bold ${
                        isUsed ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isUsed ? "Consumido" : "Disponible"}
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isUsed && (
                      <button
                        type="button"
                        onClick={() => handleResetCoupon(c.hash)}
                        disabled={isResettingHash !== null}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 transition cursor-pointer"
                        title="Liberar para reuso"
                      >
                        <RotateCcw size={10} /> Liberar
                      </button>
                    )}
                    <a
                      href={buildTesterWhatsAppUrl(c.code, c.label, c.durationHours)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-1 transition"
                      title="Enviar por WhatsApp"
                    >
                      <MessageCircle size={13} />
                    </a>
                    {isOpenRow && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(c.hash)}
                        disabled={isResettingHash !== null}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-destructive/20 hover:bg-destructive/30 border border-destructive/40 text-destructive transition cursor-pointer"
                        title="Eliminar del registro (deja de ser canjeable)"
                      >
                        <Trash2 size={10} /> Eliminar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 10 RANURAS FIJAS DE FÁBRICA */}
      <div className="rounded-2xl glass-panel p-5 border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-lg text-foreground mb-1">
              10 RANURAS RECARGABLES DE FÁBRICA (48 HORAS)
            </h3>
            <p className="text-xs text-muted-foreground">
              Las llaves originales del juego. Cuando un tester consume una, pulsa{" "}
              <strong>Liberar</strong> para recargarla y volver a usarla con otra persona.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2">
            <button
              onClick={() => handleResetCoupon("")}
              disabled={isResettingHash !== null}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 px-3 py-1.5 text-xs font-bold text-amber-300 transition cursor-pointer"
              title="Liberar y recargar los 10 cupones de fábrica"
            >
              <RotateCcw size={13} /> Liberar los 10 Cupones
            </button>
            <button
              onClick={() => fetchTesterStatuses()}
              className="flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <RefreshCw size={13} /> Sincronizar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {decryptedCodes.map((code, idx) => {
            const num = idx + 1;
            const hash = VIP_COUPON_HASHES_ORDERED[idx] || "";
            const isUsed = usedCoupons.includes(hash);
            const assignedName = couponNames[num] || (num === 1 ? "Ivana" : `Tester #${num}`);
            const isEditing = editingCouponIdx === num;

            return (
              <div
                key={num}
                className="flex items-center justify-between rounded-xl bg-white/[0.02] border border-white/10 p-3 text-xs gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-muted-foreground">#{num}:</span>
                    <span className="font-mono font-bold text-foreground">{code}</span>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-1.5 mt-1">
                      <input
                        type="text"
                        value={editingNameInput}
                        onChange={(e) => setEditingNameInput(e.target.value)}
                        placeholder="Nombre..."
                        className="rounded-lg bg-white/10 border border-white/20 px-2 py-0.5 text-xs text-foreground focus:outline-none focus:border-primary w-28"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveTesterName(num);
                          if (e.key === "Escape") setEditingCouponIdx(null);
                        }}
                      />
                      <button
                        onClick={() => handleSaveTesterName(num)}
                        className="rounded-md bg-primary text-primary-foreground p-1 hover:brightness-110 cursor-pointer"
                        title="Guardar nombre"
                      >
                        <Save size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] mt-0.5">
                      <span>
                        Asignado: <strong>{assignedName}</strong>
                      </span>
                      <button
                        onClick={() => {
                          setEditingCouponIdx(num);
                          setEditingNameInput(assignedName);
                        }}
                        className="text-muted-foreground hover:text-foreground transition p-0.5 rounded cursor-pointer"
                        title="Editar nombre"
                      >
                        <Edit3 size={11} />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`text-[10px] font-semibold inline-block ${
                        isUsed ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isUsed ? "Consumido" : "Disponible"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleResetCoupon(hash)}
                      disabled={isResettingHash !== null}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer border ${
                        isUsed
                          ? "bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-300"
                          : "bg-white/5 hover:bg-white/10 border-white/15 text-muted-foreground hover:text-foreground"
                      }`}
                      title="Liberar / Recargar este cupón para nuevo uso"
                    >
                      <RotateCcw size={10} /> Liberar
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={buildTesterWhatsAppUrl(code, assignedName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1.5 flex items-center gap-1 transition"
                    title="Enviar cupón por WhatsApp"
                  >
                    <MessageCircle size={14} />
                    <span className="text-[11px] font-semibold hidden md:inline">WhatsApp</span>
                  </a>

                  <button
                    onClick={() => copyToClipboard(code, `tester-${num}`)}
                    className="rounded-lg bg-white/5 hover:bg-white/10 p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
                    title="Copiar código"
                  >
                    {copiedKey === `tester-${num}` ? (
                      <Check size={14} className="text-emerald-400" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
