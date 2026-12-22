/**
 * Schilder auf einer Achse auseinanderschieben: mindestens gap Abstand, alle zwischen min und max.
 * Die Reihenfolge der Eingabe (aufsteigend sortiert) bleibt erhalten.
 */
export function spread(values: number[], gap: number, min: number, max: number): number[] {
  const out = [...values];
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], i ? out[i - 1] + gap : min);
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i < out.length - 1 ? out[i + 1] - gap : max);
  return out;
}
