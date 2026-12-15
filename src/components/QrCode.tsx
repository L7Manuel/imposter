import { useMemo } from "react";

import { encodeQr } from "@/lib/qr";

export interface QrCodeProps {
  /** Texto a codificar (enlace, código de sala, etc.). */
  value: string;
  /** Lado en píxeles del cuadrado renderizado. */
  size?: number;
  /** Módulos de margen en blanco alrededor (norma: 4). */
  margin?: number;
  className?: string;
  /** Etiqueta accesible; por defecto describe el valor codificado. */
  label?: string;
}

/**
 * QR generado localmente (SVG nítido, sin red). Si el texto excede la
 * capacidad soportada, no dibuja nada: el contenedor debe mostrar el código
 * o enlace como respaldo.
 */
export function QrCode({ value, size = 180, margin = 4, className, label }: QrCodeProps) {
  const qr = useMemo(() => {
    try {
      return encodeQr(value);
    } catch {
      return null;
    }
  }, [value]);

  if (!qr) return null;

  const dimension = qr.size + margin * 2;
  let path = "";
  for (let y = 0; y < qr.size; y += 1) {
    for (let x = 0; x < qr.size; x += 1) {
      if (!qr.modules[y]![x]) continue;
      path += `M${x + margin} ${y + margin}h1v1h-1z`;
    }
  }

  return (
    <svg
      viewBox={`0 0 ${dimension} ${dimension}`}
      width={size}
      height={size}
      className={className}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? `Código QR: ${value}`}
    >
      <rect width={dimension} height={dimension} fill="#ffffff" />
      <path d={path} fill="#0f172a" />
    </svg>
  );
}
