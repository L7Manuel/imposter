export type CeoTabId = "resumen" | "cobros" | "fundadores" | "cupones" | "metricas" | "seguridad";

export interface CeoCustomCoupon {
  code: string;
  hash: string;
  durationHours: number;
  label: string;
  createdAt: number;
  activatedAt: number | null;
}

export interface CeoKeyMeta {
  keyVersion: number;
  rotatedAt: number | null;
  maskedPreview: string;
}
