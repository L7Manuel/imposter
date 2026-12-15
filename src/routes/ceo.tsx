import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import {
  Crown,
  CreditCard,
  Ticket,
  BarChart3,
  ArrowLeft,
  KeyRound,
  RefreshCw,
  LayoutDashboard,
} from "lucide-react";
import { STORAGE_KEYS } from "@/lib/security";
import {
  checkCeoAuthServerFn,
  verifyCeoLoginServerFn,
  rotateCeoMasterKeyServerFn,
  getFoundersDataServerFn,
  FounderRecord,
  getPendingPaymentsServerFn,
  getPaymentConfigServerFn,
  generateCeoCandidateKeyServerFn,
  getCeoAdminOverviewServerFn,
} from "@/lib/coupon-server";
import { getGlobalMetricsServerFn, GlobalMetrics } from "@/lib/telemetry-server";
import {
  PaymentConfig,
  DEFAULT_PAYMENT_CONFIG,
  PendingPayment,
  sanitizePaymentConfig,
} from "@/lib/payment-config";
import type { CeoAuditEntry } from "@/lib/ceo-audit.server";
import {
  CeoFoundersTab,
  CeoPaymentsTab,
  CeoTestersTab,
  CeoMetricsTab,
  CeoOverviewTab,
  CeoSecurityTab,
} from "@/components/ceo";
import { CeoButton } from "@/components/ceo/ui";
import type { CeoCustomCoupon, CeoTabId } from "@/components/ceo/types";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/ceo")({
  loader: async () => {
    let clientToken: string | undefined;
    if (typeof window !== "undefined") {
      try {
        clientToken = localStorage.getItem(STORAGE_KEYS.CEO_TOKEN) || undefined;
      } catch {
        /* ignore */
      }
    }
    return await checkCeoAuthServerFn(clientToken ? { data: { clientToken } } : undefined);
  },
  component: CeoPage,
});

export function CeoPage() {
  const loaderData = Route.useLoaderData();
  const [token, setToken] = useState<string | null>(() => {
    if (loaderData?.token) return loaderData.token;
    if (typeof window !== "undefined") {
      return localStorage.getItem(STORAGE_KEYS.CEO_TOKEN);
    }
    return null;
  });
  const [isAuthorized, setIsAuthorized] = useState<boolean>(() => {
    if (loaderData?.isAuthorized) return true;
    if (typeof window !== "undefined") {
      return Boolean(localStorage.getItem(STORAGE_KEYS.CEO_TOKEN));
    }
    return false;
  });
  const [activeTab, setActiveTab] = useState<CeoTabId>("resumen");

  // Forzar tema claro a nivel <html> para que las variables CSS y el fondo del body
  // se apliquen correctamente (el CEO es light-only).
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", "light");
    return () => {
      if (prev) document.documentElement.setAttribute("data-theme", prev);
      else document.documentElement.removeAttribute("data-theme");
    };
  }, []);

  const [loginInput, setLoginInput] = useState("");
  const [loginError, setLoginError] = useState("");

  const [keyVersion, setKeyVersion] = useState<number>(loaderData?.keyVersion ?? 1);
  const [maskedKeyPreview, setMaskedKeyPreview] = useState<string>(
    loaderData?.maskedPreview ?? "CEO-••••-2026 (Fábrica)",
  );
  const [rotatedAt, setRotatedAt] = useState<number | null>(loaderData?.rotatedAt ?? null);
  const [candidateMasterKey, setCandidateMasterKey] = useState<string>(
    () => loaderData?.candidateKey ?? "",
  );
  const [hasCopiedCandidate, setHasCopiedCandidate] = useState<boolean>(false);
  const [isRotatingKey, setIsRotatingKey] = useState<boolean>(false);
  const [keyVaultFeedback, setKeyVaultFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const [founders, setFounders] = useState<FounderRecord[]>(
    () => loaderData?.initialFounders ?? [],
  );
  const [isLoadingFounders, setIsLoadingFounders] = useState(false);

  const [payments, setPayments] = useState<PendingPayment[]>(
    () => loaderData?.initialPayments ?? [],
  );
  const [isLoadingPayments, setIsLoadingPayments] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(
    () => loaderData?.initialPaymentConfig ?? DEFAULT_PAYMENT_CONFIG,
  );

  const [decryptedCodes, setDecryptedCodes] = useState<string[]>(() => loaderData?.codes ?? []);
  const [couponNames, setCouponNames] = useState<Record<number, string>>({});
  const [usedCoupons, setUsedCoupons] = useState<string[]>(
    () => loaderData?.initialUsedCoupons ?? [],
  );
  const [customCoupons, setCustomCoupons] = useState<CeoCustomCoupon[]>([]);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);

  const [metrics, setMetrics] = useState<GlobalMetrics>({
    totalRoundsStarted: 0,
    totalRoundsCompleted: 0,
    totalPaywallViews: 0,
    totalPwaInstalls: 0,
    categoryCounts: {},
    deviceCounts: { android: 0, ios: 0, desktop: 0 },
    recentEvents: [],
    lastUpdated: Date.now(),
    auditLog: [],
    history: [],
  });
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);
  const [auditLog, setAuditLog] = useState<CeoAuditEntry[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const refreshOverviewData = useCallback(
    async (curToken = token, silent = false) => {
      if (!curToken) return;
      if (!silent) {
        setIsLoadingFounders(true);
        setIsLoadingPayments(true);
        setIsLoadingMetrics(true);
        setIsLoadingCoupons(true);
      }
      try {
        const [overviewRes, metricsRes] = await Promise.all([
          getCeoAdminOverviewServerFn({ data: { ceoToken: curToken } }),
          getGlobalMetricsServerFn({ data: { ceoToken: curToken } }),
        ]);
        if (overviewRes.success) {
          setFounders(overviewRes.founders);
          setPayments(overviewRes.payments);
          setPaymentConfig(overviewRes.paymentConfig);
          setCustomCoupons(overviewRes.customCoupons);
          setUsedCoupons(overviewRes.usedCoupons);
          setAuditLog(overviewRes.auditLog);
          setKeyVersion(overviewRes.keyMeta.keyVersion);
          setRotatedAt(overviewRes.keyMeta.rotatedAt);
          setMaskedKeyPreview(overviewRes.keyMeta.maskedPreview);
        }
        if (metricsRes && typeof metricsRes === "object" && "totalRoundsStarted" in metricsRes) {
          setMetrics(metricsRes as GlobalMetrics);
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) {
          setIsLoadingFounders(false);
          setIsLoadingPayments(false);
          setIsLoadingMetrics(false);
          setIsLoadingCoupons(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (loaderData?.activeVerifyHash) {
      localStorage.setItem(STORAGE_KEYS.CEO_ACTIVE_HASH, loaderData.activeVerifyHash);
    } else if (loaderData && loaderData.activeVerifyHash === null) {
      localStorage.removeItem(STORAGE_KEYS.CEO_ACTIVE_HASH);
    }

    const stored = localStorage.getItem(STORAGE_KEYS.CEO_TOKEN);
    if (stored) {
      setToken(stored);
      setIsAuthorized(true);
      document.cookie = `${STORAGE_KEYS.CEO_TOKEN}=${stored}; path=/; max-age=31536000; SameSite=Lax`;
      if (loaderData?.codes?.length) setDecryptedCodes(loaderData.codes);
    } else if (loaderData?.isAuthorized && loaderData?.token) {
      localStorage.setItem(STORAGE_KEYS.CEO_TOKEN, loaderData.token);
      if (loaderData.codes?.length) setDecryptedCodes(loaderData.codes);
    } else if (stored === null && loaderData && !loaderData.isAuthorized) {
      setToken(null);
      setIsAuthorized(false);
    }

    if (stored) {
      void refreshOverviewData(stored, true);
    }

    try {
      const storedNames = localStorage.getItem(STORAGE_KEYS.COUPON_NAMES);
      if (storedNames) setCouponNames(JSON.parse(storedNames));
    } catch {
      /* ignore */
    }
  }, [loaderData, refreshOverviewData]);

  const fetchFounders = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setIsLoadingFounders(true);
      try {
        const res = await getFoundersDataServerFn({ data: { ceoToken: token } });
        if (res.success && res.founders) {
          setFounders(res.founders);
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) setIsLoadingFounders(false);
      }
    },
    [token],
  );

  const fetchPayments = useCallback(
    async (curToken?: string | null, fetchConfig = true, silent = false) => {
      const tokenToUse = curToken || token;
      if (!tokenToUse) return;
      if (!silent) setIsLoadingPayments(true);
      try {
        const res = await getPendingPaymentsServerFn({ data: { ceoToken: tokenToUse } });
        if (res.success && res.payments) {
          setPayments(res.payments);
        }
        if (fetchConfig) {
          let fallback: PaymentConfig | undefined;
          if (typeof window !== "undefined") {
            const savedPay = localStorage.getItem(STORAGE_KEYS.PAYMENT_CONFIG);
            if (savedPay) {
              try {
                fallback = sanitizePaymentConfig(JSON.parse(savedPay));
              } catch {
                /* ignore */
              }
            }
          }
          const cfgRes = await getPaymentConfigServerFn({
            data: { defaultFallback: fallback },
          });
          if (cfgRes?.config) {
            setPaymentConfig(cfgRes.config);
          }
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) setIsLoadingPayments(false);
      }
    },
    [token],
  );

  const fetchMetrics = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setIsLoadingMetrics(true);
      try {
        const res = await getGlobalMetricsServerFn({ data: { ceoToken: token } });
        if (res && typeof res === "object" && "totalRoundsStarted" in res) {
          setMetrics(res as GlobalMetrics);
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) setIsLoadingMetrics(false);
      }
    },
    [token],
  );

  const refreshCustomCoupons = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setIsLoadingCoupons(true);
      try {
        const overview = await getCeoAdminOverviewServerFn({ data: { ceoToken: token } });
        if (overview.success) {
          setCustomCoupons(overview.customCoupons);
          setUsedCoupons(overview.usedCoupons);
          setAuditLog(overview.auditLog);
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) setIsLoadingCoupons(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!isAuthorized || !token) return;
    void refreshOverviewData(token, true);
  }, [isAuthorized, token, refreshOverviewData]);

  // Polling periódico (cada 15s si la pestaña está activa)
  useEffect(() => {
    if (!isAuthorized || !token) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void refreshOverviewData(token, true);
    }, 15000);
    return () => clearInterval(timer);
  }, [isAuthorized, token, refreshOverviewData]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError("");
    try {
      const srv = await verifyCeoLoginServerFn({ data: { rawKey: loginInput } });
      if (srv.authorized && srv.token) {
        if (typeof window !== "undefined") {
          if (srv.activeVerifyHash) {
            localStorage.setItem(STORAGE_KEYS.CEO_ACTIVE_HASH, srv.activeVerifyHash);
          } else {
            localStorage.removeItem(STORAGE_KEYS.CEO_ACTIVE_HASH);
          }
          localStorage.setItem(STORAGE_KEYS.CEO_TOKEN, srv.token);
          document.cookie = `${STORAGE_KEYS.CEO_TOKEN}=${srv.token}; path=/; max-age=31536000; SameSite=Lax`;
        }
        setToken(srv.token);
        setIsAuthorized(true);
        if (srv.keyVersion) setKeyVersion(srv.keyVersion);
        if (srv.maskedPreview) setMaskedKeyPreview(srv.maskedPreview);
        if (srv.rotatedAt !== undefined) setRotatedAt(srv.rotatedAt);
        if (srv.codes?.length) setDecryptedCodes(srv.codes);
        void refreshOverviewData(srv.token);
        return;
      } else if (srv.error) {
        setLoginError(srv.error);
        return;
      }
    } catch {
      setLoginError("Error de conexión con el servidor. Inténtalo de nuevo.");
      return;
    }

    setLoginError("Clave no autorizada o revocada. Acceso denegado.");
  };

  const handleActivateNewMasterKey = async () => {
    if (!token) return;
    setIsRotatingKey(true);
    setKeyVaultFeedback(null);
    try {
      const res = await rotateCeoMasterKeyServerFn({
        data: {
          currentCeoToken: token,
          action: "rotate",
          newKey: candidateMasterKey,
        },
      });
      if (res.success && res.token) {
        if (typeof window !== "undefined") {
          if (res.activeVerifyHash) {
            localStorage.setItem(STORAGE_KEYS.CEO_ACTIVE_HASH, res.activeVerifyHash);
          }
          localStorage.setItem(STORAGE_KEYS.CEO_TOKEN, res.token);
          document.cookie = `${STORAGE_KEYS.CEO_TOKEN}=${res.token}; path=/; max-age=31536000; SameSite=Lax`;
        }
        setToken(res.token);
        setKeyVersion(res.keyVersion);
        setRotatedAt(res.rotatedAt);
        setMaskedKeyPreview(res.maskedPreview);
        setDecryptedCodes(res.codes ?? []);
        setCandidateMasterKey(res.nextCandidate ?? "");
        setKeyVaultFeedback({
          type: "success",
          text: `¡Nueva Llave Maestra (${res.normalizedKey}) activada! Otros dispositivos fueron desconectados y se envió respaldo a Discord.`,
        });
        void refreshOverviewData(res.token, true);
      } else {
        setKeyVaultFeedback({
          type: "error",
          text: res.error || "No se pudo rotar la llave maestra.",
        });
      }
    } catch {
      setKeyVaultFeedback({
        type: "error",
        text: "Error de red al rotar la llave maestra.",
      });
    } finally {
      setIsRotatingKey(false);
    }
  };

  const handleResetFactoryMasterKey = async () => {
    if (!token) return;
    setIsRotatingKey(true);
    setKeyVaultFeedback(null);
    try {
      const res = await rotateCeoMasterKeyServerFn({
        data: {
          currentCeoToken: token,
          action: "reset_factory",
        },
      });
      if (res.success && res.token) {
        if (typeof window !== "undefined") {
          localStorage.removeItem(STORAGE_KEYS.CEO_ACTIVE_HASH);
          localStorage.setItem(STORAGE_KEYS.CEO_TOKEN, res.token);
          document.cookie = `${STORAGE_KEYS.CEO_TOKEN}=${res.token}; path=/; max-age=31536000; SameSite=Lax`;
        }
        setToken(res.token);
        setKeyVersion(res.keyVersion);
        setRotatedAt(res.rotatedAt);
        setMaskedKeyPreview(res.maskedPreview);
        setDecryptedCodes(res.codes ?? []);
        setCandidateMasterKey(res.nextCandidate ?? "");
        setKeyVaultFeedback({
          type: "success",
          text: "Llave Maestra restaurada al valor original de fábrica.",
        });
        void refreshOverviewData(res.token, true);
      }
    } catch {
      setKeyVaultFeedback({
        type: "error",
        text: "Error al restaurar la llave de fábrica.",
      });
    } finally {
      setIsRotatingKey(false);
    }
  };

  const handleLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(STORAGE_KEYS.CEO_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.PRO_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.PRO_EXPIRES);
      localStorage.removeItem(STORAGE_KEYS.FOUNDER_NUMBER);
      localStorage.removeItem(STORAGE_KEYS.FOUNDER_CODE);
      localStorage.removeItem("impostor-pro-unlocked");
      localStorage.removeItem("impostor-ceo-admin");
      localStorage.setItem("impostor-events", "false");
      localStorage.setItem("impostor-jester", "false");
      document.cookie = `${STORAGE_KEYS.CEO_TOKEN}=; path=/; max-age=0; SameSite=Lax`;
    }
    setToken(null);
    setIsAuthorized(false);
    setLoginInput("");
  };

  const copyToClipboard = (text: string, key: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  if (!isAuthorized) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-slate-100 p-4 select-none">
        <div className="w-full max-w-sm rounded-3xl border-2 border-slate-900 bg-white p-6 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/20 text-primary">
            <KeyRound size={28} />
          </div>
          <h1 className="font-display text-2xl tracking-wide text-slate-950">
            TERMINAL EJECUTIVA CEO
          </h1>
          <p className="mt-1 mb-5 text-xs text-slate-700">
            Ingresa tu clave maestra para acceder al Centro de Mando de Imposter.
          </p>

          <form onSubmit={handleLogin} className="flex flex-col gap-3">
            <input
              type="password"
              placeholder="Clave Maestra CEO..."
              value={loginInput}
              onChange={(event) => setLoginInput(event.target.value)}
              className="w-full rounded-xl border-2 border-slate-900 bg-white px-3.5 py-3 text-center text-sm text-slate-950 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
            />
            {loginError ? <p className="text-xs text-destructive">{loginError}</p> : null}
            <button
              type="submit"
              className="glow-primary w-full cursor-pointer rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 active:scale-95"
            >
              Acceder a Terminal
            </button>
          </form>

          <div className="mt-6 border-t border-slate-300 pt-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 transition hover:text-slate-950"
            >
              <ArrowLeft size={13} /> Volver al Juego
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const pendingPaymentsCount = payments.filter((payment) => payment.status === "pending").length;

  const NAV_ITEMS: Array<{ id: CeoTabId; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "resumen", label: "Resumen", icon: <LayoutDashboard size={15} /> },
    { id: "cobros", label: "Cobros", icon: <CreditCard size={15} />, badge: pendingPaymentsCount },
    { id: "fundadores", label: "Fundadores", icon: <Crown size={15} />, badge: founders.length },
    { id: "cupones", label: "Cupones", icon: <Ticket size={15} /> },
    { id: "metricas", label: "Métricas", icon: <BarChart3 size={15} /> },
    { id: "seguridad", label: "Seguridad", icon: <KeyRound size={15} /> },
  ];

  return (
    <main data-theme="light" className="min-h-screen w-full bg-slate-100 p-4 sm:p-6 select-none">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-5 flex flex-col gap-3 rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-xl sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              to="/"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-900 bg-slate-900 text-white transition hover:bg-slate-800"
              title="Volver al juego"
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <Crown size={18} className="shrink-0 text-amber-600 sm:size-5" />
                <h1 className="break-words font-display text-base leading-tight tracking-wide text-slate-950 sm:text-2xl sm:tracking-wider">
                  CENTRO DE MANDO EJECUTIVO
                </h1>
              </div>
              <p className="text-[11px] leading-snug text-slate-700 sm:text-xs">
                Operaciones, finanzas, bóveda y telemetría de Imposter
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="min-h-9 rounded-xl border-2 border-slate-900 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-slate-200"
            >
              Ir a Jugar
            </Link>
            <CeoButton variant="danger" size="sm" onClick={handleLogout}>
              Salir Modo CEO
            </CeoButton>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <aside className="-mx-1 flex flex-row gap-1.5 overflow-x-auto px-1 pb-2 smooth-scroll lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer lg:w-full lg:py-3",
                    isActive
                      ? "on-dark border-2 border-slate-900 bg-slate-900 text-amber-100 font-bold shadow-lg"
                      : "border-2 border-slate-300 bg-white text-slate-900 hover:border-slate-900 hover:bg-slate-50",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && item.badge > 0 ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        isActive
                          ? "bg-amber-400 text-slate-950"
                          : "bg-amber-100 text-amber-800 border border-amber-300",
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </aside>

          <div className="min-w-0 flex-1">
            {activeTab === "resumen" && (
              <CeoOverviewTab
                metrics={metrics}
                payments={payments}
                founders={founders}
                customCoupons={customCoupons}
                usedCoupons={usedCoupons}
                auditLog={auditLog}
                keyMeta={{ keyVersion, rotatedAt, maskedPreview: maskedKeyPreview }}
                isLoading={isLoadingFounders || isLoadingPayments || isLoadingMetrics}
                onRefresh={() => void refreshOverviewData(token, false)}
                onNavigate={(tab: CeoTabId) => setActiveTab(tab)}
              />
            )}

            {activeTab === "fundadores" && (
              <CeoFoundersTab
                token={token}
                founders={founders}
                setFounders={setFounders}
                isLoadingFounders={isLoadingFounders}
                fetchFounders={fetchFounders}
                copiedKey={copiedKey}
                copyToClipboard={copyToClipboard}
                onChanged={() => void refreshOverviewData(token, true)}
              />
            )}

            {activeTab === "cobros" && (
              <CeoPaymentsTab
                token={token}
                payments={payments}
                setPayments={setPayments}
                isLoadingPayments={isLoadingPayments}
                fetchPayments={fetchPayments}
                paymentConfig={paymentConfig}
                setPaymentConfig={setPaymentConfig}
                onChanged={() => void refreshOverviewData(token, true)}
              />
            )}

            {activeTab === "cupones" && (
              <CeoTestersTab
                token={token}
                decryptedCodes={decryptedCodes}
                usedCoupons={usedCoupons}
                couponNames={couponNames}
                setCouponNames={setCouponNames}
                fetchTesterStatuses={async () => {
                  await fetchPayments(token, false, true);
                }}
                copiedKey={copiedKey}
                copyToClipboard={copyToClipboard}
                customCoupons={customCoupons}
                isLoadingCoupons={isLoadingCoupons}
                refreshCoupons={refreshCustomCoupons}
                onChanged={() => void refreshOverviewData(token, true)}
              />
            )}

            {activeTab === "metricas" && (
              <CeoMetricsTab
                token={token}
                metrics={metrics}
                isLoadingMetrics={isLoadingMetrics}
                fetchMetrics={fetchMetrics}
              />
            )}

            {activeTab === "seguridad" && (
              <CeoSecurityTab
                token={token}
                keyVersion={keyVersion}
                maskedKeyPreview={maskedKeyPreview}
                rotatedAt={rotatedAt}
                decryptedCodes={decryptedCodes}
                candidateMasterKey={candidateMasterKey}
                setCandidateMasterKey={setCandidateMasterKey}
                hasCopiedCandidate={hasCopiedCandidate}
                setHasCopiedCandidate={setHasCopiedCandidate}
                isRotatingKey={isRotatingKey}
                keyVaultFeedback={keyVaultFeedback}
                setKeyVaultFeedback={setKeyVaultFeedback}
                copiedKey={copiedKey}
                copyToClipboard={copyToClipboard}
                auditLog={auditLog}
                onGenerateCandidate={async () => {
                  try {
                    const res = await generateCeoCandidateKeyServerFn({
                      data: { ceoToken: token ?? undefined },
                    });
                    if (res.success && res.key) setCandidateMasterKey(res.key);
                  } catch {
                    /* ignore */
                  }
                }}
                onActivate={handleActivateNewMasterKey}
                onResetFactory={handleResetFactoryMasterKey}
                onLogout={handleLogout}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
