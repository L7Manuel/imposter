import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Edit3,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Ticket,
  Trash2,
} from "lucide-react";
import { VIP_COUPON_HASHES_ORDERED, STORAGE_KEYS } from "@/lib/security";
import {
  consumeSingleUseCouponServerFn,
  deleteCustomCouponServerFn,
  generateTesterCouponsServerFn,
} from "@/lib/coupon-server";
import {
  CeoBadge,
  CeoButton,
  CeoConfirmDialog,
  CeoEmptyState,
  CeoFeedbackBanner,
  CeoFilterChip,
  CeoIconButton,
  CeoKpi,
  CeoSearchInput,
  CeoSection,
  type CeoFeedbackState,
} from "./ui";
import { downloadCsv, formatDateTime } from "./ceo-utils";
import type { CeoCustomCoupon } from "./types";

export interface CeoTestersTabProps {
  token: string | null;
  decryptedCodes: string[];
  usedCoupons: string[];
  couponNames: Record<number, string>;
  setCouponNames: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  fetchTesterStatuses: () => Promise<void>;
  copiedKey: string | null;
  copyToClipboard: (text: string, key: string) => void;
  customCoupons: CeoCustomCoupon[];
  isLoadingCoupons: boolean;
  refreshCoupons: (silent?: boolean) => Promise<void>;
  onChanged?: () => void;
}

type CouponFilter = "all" | "available" | "used";

interface CouponAction {
  kind: "delete" | "reset";
  coupon: CeoCustomCoupon;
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
  customCoupons,
  isLoadingCoupons,
  refreshCoupons,
  onChanged,
}: CeoTestersTabProps) {
  const [editingCouponIdx, setEditingCouponIdx] = useState<number | null>(null);
  const [editingNameInput, setEditingNameInput] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CeoFeedbackState>(null);

  const [batchQuantity, setBatchQuantity] = useState<number>(10);
  const [batchDuration, setBatchDuration] = useState<number>(48);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [lastGenerated, setLastGenerated] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CouponFilter>("all");
  const [openCoupon, setOpenCoupon] = useState<string | null>(null);
  const [pendingCouponAction, setPendingCouponAction] = useState<CouponAction | null>(null);
  const [isResetAllOpen, setIsResetAllOpen] = useState(false);

  const availableCount = customCoupons.filter((coupon) => coupon.activatedAt === null).length;
  const usedCount = customCoupons.length - availableCount;
  const factoryUsed = usedCoupons.length;

  const filteredCoupons = useMemo(() => {
    const term = search.trim().toLowerCase();
    return customCoupons.filter((coupon) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "available" && coupon.activatedAt === null) ||
        (filter === "used" && coupon.activatedAt !== null);
      const matchesSearch =
        !term ||
        coupon.code.toLowerCase().includes(term) ||
        coupon.label.toLowerCase().includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [customCoupons, filter, search]);

  const handleGenerateBatch = async () => {
    setIsGenerating(true);
    setFeedback(null);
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
        setFeedback({
          type: "success",
          text: `Lote generado: ${res.codes.length} cupones de ${res.durationHours}h listos para repartir.`,
        });
        await refreshCoupons(true);
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: res.error || "No se pudo generar el lote." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al generar el lote." });
    } finally {
      setIsGenerating(false);
    }
  };

  const runCouponAction = async () => {
    if (!pendingCouponAction) return;
    const { kind, coupon } = pendingCouponAction;
    setActionLoading(`${kind}-${coupon.hash}`);
    setFeedback(null);
    try {
      if (kind === "delete") {
        const res = await deleteCustomCouponServerFn({
          data: { ceoToken: token ?? undefined, hash: coupon.hash },
        });
        if (res.success) {
          setFeedback({ type: "success", text: `Cupón ${coupon.code} eliminado del registro.` });
        } else {
          setFeedback({ type: "error", text: res.error || "No se pudo eliminar el cupón." });
        }
      } else {
        const res = await consumeSingleUseCouponServerFn({
          data: { couponIdHash: coupon.hash, action: "reset", ceoToken: token ?? "" },
        });
        if (res.allowed) {
          setFeedback({ type: "success", text: `Cupón ${coupon.code} liberado para reuso.` });
        } else {
          setFeedback({ type: "error", text: "No se pudo liberar el cupón." });
        }
      }
      await Promise.all([refreshCoupons(true), fetchTesterStatuses()]);
      onChanged?.();
    } catch {
      setFeedback({ type: "error", text: "Error de red al actualizar el cupón." });
    } finally {
      setActionLoading(null);
      setPendingCouponAction(null);
    }
  };

  const handleResetSlot = async (hash: string) => {
    setActionLoading(`slot-${hash}`);
    setFeedback(null);
    try {
      const res = await consumeSingleUseCouponServerFn({
        data: { couponIdHash: hash, action: "reset", ceoToken: token ?? "" },
      });
      if (res.allowed) {
        setFeedback({ type: "success", text: "Cupón de fábrica liberado para reuso." });
        await fetchTesterStatuses();
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: "No se pudo liberar el cupón de fábrica." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al liberar el cupón." });
    } finally {
      setActionLoading(null);
    }
  };

  const handleResetAllFactory = async () => {
    setActionLoading("reset-all");
    setFeedback(null);
    try {
      const res = await consumeSingleUseCouponServerFn({
        data: { couponIdHash: "", action: "reset", ceoToken: token ?? "" },
      });
      if (res.allowed) {
        setFeedback({ type: "success", text: "Los 10 cupones de fábrica quedaron disponibles." });
        await fetchTesterStatuses();
        onChanged?.();
      } else {
        setFeedback({ type: "error", text: "No se pudieron liberar los cupones de fábrica." });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de red al liberar los cupones." });
    } finally {
      setActionLoading(null);
      setIsResetAllOpen(false);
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

  const handleExportCustom = () => {
    downloadCsv(
      `cupones-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Codigo", "Etiqueta", "Duracion horas", "Estado", "Creado", "Canjeado"],
      filteredCoupons.map((coupon) => [
        coupon.code,
        coupon.label,
        coupon.durationHours,
        coupon.activatedAt === null ? "Disponible" : "Consumido",
        new Date(coupon.createdAt).toISOString(),
        coupon.activatedAt ? new Date(coupon.activatedAt).toISOString() : "",
      ]),
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CeoKpi
          label="Cupones dinámicos"
          value={customCoupons.length}
          hint={`${availableCount} disponibles · ${usedCount} consumidos`}
          icon={<Ticket size={15} />}
          tone="blue"
        />
        <CeoKpi
          label="Disponibles"
          value={availableCount}
          hint="Listos para repartir"
          icon={<Sparkles size={15} />}
          tone="emerald"
        />
        <CeoKpi
          label="Consumidos"
          value={usedCount}
          hint="Ya canjeados por testers"
          icon={<RotateCcw size={15} />}
          tone="amber"
        />
        <CeoKpi
          label="Ranuras de fábrica"
          value={`${factoryUsed}/${decryptedCodes.length || 10}`}
          hint="Cupones originales en uso"
          icon={<Ticket size={15} />}
          tone="purple"
        />
      </div>

      <CeoFeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <CeoSection
        icon={<Sparkles size={16} />}
        tone="blue"
        title="GENERADOR DE CUPONES VIP"
        subtitle="Crea lotes nuevos sin tocar código. La validez vive en la bóveda del servidor."
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <select
            value={batchQuantity}
            onChange={(event) => setBatchQuantity(Number(event.target.value))}
            className="cursor-pointer rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-foreground outline-none focus:border-primary"
            title="Cantidad de cupones"
          >
            {[5, 10, 15, 20].map((quantity) => (
              <option key={quantity} value={quantity} className="bg-slate-900">
                {quantity} cupones
              </option>
            ))}
          </select>
          <select
            value={batchDuration}
            onChange={(event) => setBatchDuration(Number(event.target.value))}
            className="cursor-pointer rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-foreground outline-none focus:border-primary"
            title="Duración de cada cupón"
          >
            {[
              { value: 24, label: "24 horas" },
              { value: 48, label: "48 horas" },
              { value: 72, label: "72 horas" },
              { value: 168, label: "7 días" },
            ].map((option) => (
              <option key={option.value} value={option.value} className="bg-slate-900">
                {option.label}
              </option>
            ))}
          </select>
          <CeoButton
            variant="primary"
            icon={<Sparkles size={14} />}
            loading={isGenerating}
            onClick={handleGenerateBatch}
          >
            Generar Lote
          </CeoButton>
        </div>

        {lastGenerated.length > 0 ? (
          <div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-primary">
              Cupones recién generados (cópialos ya)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {lastGenerated.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => copyToClipboard(code, `new-${code}`)}
                  className="cursor-pointer rounded-lg border border-primary/30 bg-black/40 px-2 py-1 font-mono text-[11px] font-bold text-foreground transition hover:border-primary"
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
        ) : null}
      </CeoSection>

      <CeoSection
        icon={<Ticket size={16} />}
        tone="amber"
        title="REGISTRO DE CUPONES DINÁMICOS"
        subtitle="Busca, filtra, libera o elimina cupones del registro."
        action={
          <div className="flex items-center gap-2">
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<Download size={13} />}
              onClick={handleExportCustom}
              disabled={filteredCoupons.length === 0}
            >
              CSV
            </CeoButton>
            <CeoButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={13} className={isLoadingCoupons ? "animate-spin" : ""} />}
              onClick={() => void refreshCoupons()}
            >
              Sincronizar
            </CeoButton>
          </div>
        }
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <CeoSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar cupón o etiqueta…"
          />
          <div className="flex flex-wrap gap-1.5">
            <CeoFilterChip
              active={filter === "all"}
              onClick={() => setFilter("all")}
              count={customCoupons.length}
            >
              Todos
            </CeoFilterChip>
            <CeoFilterChip
              active={filter === "available"}
              onClick={() => setFilter("available")}
              count={availableCount}
            >
              Disponibles
            </CeoFilterChip>
            <CeoFilterChip
              active={filter === "used"}
              onClick={() => setFilter("used")}
              count={usedCount}
            >
              Consumidos
            </CeoFilterChip>
          </div>
        </div>

        {isLoadingCoupons ? (
          <div className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton-gold h-12 w-full" />
            ))}
          </div>
        ) : filteredCoupons.length === 0 ? (
          <CeoEmptyState
            icon={<Search size={22} />}
            title={customCoupons.length === 0 ? "Aún no hay cupones propios" : "Sin resultados"}
            text={
              customCoupons.length === 0
                ? "Genera tu primer lote con el botón de arriba."
                : "Prueba con otro término o cambia el filtro."
            }
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            {filteredCoupons.map((coupon) => {
              const isUsed = coupon.activatedAt !== null;
              const isOpenRow = openCoupon === coupon.hash;
              return (
                <div
                  key={coupon.hash}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenCoupon(isOpenRow ? null : coupon.hash)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                    title={isUsed ? "Consumido — clic para ver detalles" : "Clic para gestionar"}
                  >
                    <span className="font-mono font-bold text-foreground">{coupon.code}</span>
                    <span className="ml-2 text-[10px] text-muted-foreground">
                      {coupon.durationHours}h
                    </span>
                    <span
                      className={`ml-2 text-[10px] font-bold ${
                        isUsed ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isUsed ? "Consumido" : "Disponible"}
                    </span>
                    <span className="ml-2 hidden text-[10px] text-muted-foreground sm:inline">
                      {coupon.label}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isUsed ? (
                      <CeoButton
                        variant="secondary"
                        size="sm"
                        icon={<RotateCcw size={10} />}
                        loading={actionLoading === `reset-${coupon.hash}`}
                        onClick={() => setPendingCouponAction({ kind: "reset", coupon })}
                      >
                        Liberar
                      </CeoButton>
                    ) : null}
                    <a
                      href={buildTesterWhatsAppUrl(coupon.code, coupon.label, coupon.durationHours)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-400 transition hover:bg-emerald-500/20"
                      title="Enviar por WhatsApp"
                    >
                      <MessageCircle size={13} />
                    </a>
                    <CeoIconButton
                      label="Eliminar cupón"
                      tone="rose"
                      disabled={actionLoading !== null}
                      onClick={() => setPendingCouponAction({ kind: "delete", coupon })}
                    >
                      <Trash2 size={13} />
                    </CeoIconButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CeoSection>

      <CeoSection
        icon={<Ticket size={16} />}
        tone="emerald"
        title="10 RANURAS RECARGABLES DE FÁBRICA"
        subtitle="Las llaves originales del juego. Libera una ranura para reutilizarla."
        action={
          <CeoButton
            variant="danger"
            size="sm"
            icon={<RotateCcw size={13} />}
            onClick={() => setIsResetAllOpen(true)}
            disabled={actionLoading !== null}
          >
            Liberar las 10
          </CeoButton>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {decryptedCodes.map((code, idx) => {
            const num = idx + 1;
            const hash = VIP_COUPON_HASHES_ORDERED[idx] || "";
            const isUsed = usedCoupons.includes(hash);
            const assignedName = couponNames[num] || (num === 1 ? "Ivana" : `Tester #${num}`);
            const isEditing = editingCouponIdx === num;

            return (
              <div
                key={num}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-muted-foreground">#{num}:</span>
                    <span className="font-mono font-bold text-foreground">{code}</span>
                  </div>

                  {isEditing ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingNameInput}
                        onChange={(event) => setEditingNameInput(event.target.value)}
                        placeholder="Nombre..."
                        className="w-28 rounded-lg border border-white/20 bg-white/10 px-2 py-0.5 text-xs text-foreground focus:border-primary focus:outline-none"
                        autoFocus
                        onKeyDown={(event) => {
                          if (event.key === "Enter") handleSaveTesterName(num);
                          if (event.key === "Escape") setEditingCouponIdx(null);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveTesterName(num)}
                        className="cursor-pointer rounded-md bg-primary p-1 text-primary-foreground hover:brightness-110"
                        title="Guardar nombre"
                      >
                        <Save size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>
                        Asignado: <strong>{assignedName}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCouponIdx(num);
                          setEditingNameInput(assignedName);
                        }}
                        className="cursor-pointer rounded p-0.5 text-muted-foreground transition hover:text-foreground"
                        title="Editar nombre"
                      >
                        <Edit3 size={11} />
                      </button>
                    </div>
                  )}

                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`inline-block text-[10px] font-semibold ${
                        isUsed ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isUsed ? "Consumido" : "Disponible"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleResetSlot(hash)}
                      disabled={actionLoading !== null || !hash}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold transition disabled:opacity-40 ${
                        isUsed
                          ? "border-amber-500/40 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
                          : "border-white/15 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                      }`}
                      title="Liberar / Recargar este cupón para nuevo uso"
                    >
                      <RotateCcw size={10} /> Liberar
                    </button>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={buildTesterWhatsAppUrl(code, assignedName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                    title="Enviar cupón por WhatsApp"
                  >
                    <MessageCircle size={14} />
                    <span className="hidden text-[11px] font-semibold md:inline">WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => copyToClipboard(code, `tester-${num}`)}
                    className="cursor-pointer rounded-lg bg-white/5 p-1.5 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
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
      </CeoSection>

      <CeoConfirmDialog
        open={Boolean(pendingCouponAction)}
        title={pendingCouponAction?.kind === "delete" ? "Eliminar cupón" : "Liberar cupón"}
        tone={pendingCouponAction?.kind === "delete" ? "danger" : "primary"}
        confirmLabel={
          pendingCouponAction?.kind === "delete" ? "Eliminar definitivamente" : "Liberar cupón"
        }
        requireText={pendingCouponAction?.kind === "delete" ? "ELIMINAR" : undefined}
        loading={Boolean(
          pendingCouponAction &&
          actionLoading === `${pendingCouponAction.kind}-${pendingCouponAction.coupon.hash}`,
        )}
        description={
          pendingCouponAction ? (
            <span>
              {pendingCouponAction.kind === "delete"
                ? "El cupón dejará de ser canjeable de forma permanente."
                : "El cupón volverá a estar disponible para otro tester."}
              <br />
              <strong className="font-mono text-foreground">
                {pendingCouponAction.coupon.code}
              </strong>{" "}
              · {pendingCouponAction.coupon.durationHours}h ·{" "}
              {formatDateTime(pendingCouponAction.coupon.createdAt)}
            </span>
          ) : null
        }
        onConfirm={() => void runCouponAction()}
        onClose={() => setPendingCouponAction(null)}
      />

      <CeoConfirmDialog
        open={isResetAllOpen}
        title="Liberar las 10 ranuras de fábrica"
        tone="primary"
        confirmLabel="Liberar todas"
        requireText="LIBERAR"
        loading={actionLoading === "reset-all"}
        description="Todos los cupones de fábrica canjeados volverán a estar disponibles para nuevos testers."
        onConfirm={() => void handleResetAllFactory()}
        onClose={() => setIsResetAllOpen(false)}
      />
    </section>
  );
}
