/**
 * Ejecuta el trabajo cuando el navegador queda libre (tras el primer paint),
 * con respaldo por timeout en navegadores sin `requestIdleCallback` (Safari).
 * Devuelve una función para cancelarlo.
 */
export function whenIdle(callback: () => void, timeout = 2000): () => void {
  if (typeof window === "undefined") return () => {};
  const requestIdle = window.requestIdleCallback;
  if (typeof requestIdle === "function") {
    const id = requestIdle(callback, { timeout });
    return () => window.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(callback, 200);
  return () => window.clearTimeout(timer);
}
