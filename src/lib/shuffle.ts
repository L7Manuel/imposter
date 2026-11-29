/**
 * Barajado Fisher-Yates (P2-18): reparto uniforme y sin sesgo.
 * El `sort(() => Math.random() - 0.5)` anterior NO produce una permutación
 * uniforme (sesga los extremos y depende del algoritmo de orden interno).
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = a;
  }
  return arr;
}
