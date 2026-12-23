// Zwei Fassungen derselben Strecke zusammenführen, die aus einem gemeinsamen Stand entstanden sind.
// Punkte, Hindernisse und Bahnen haben keine Kennung, darum wird über ihre Stelle in der Liste verglichen.

export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Was sich zwischen zwei Listen geändert hat: from..to wurde durch put ersetzt */
function splice(a: unknown[], b: unknown[]) {
  const min = Math.min(a.length, b.length);
  let head = 0;
  while (head < min && same(a[head], b[head])) head++;
  let tail = 0;
  while (tail < min - head && same(a[a.length - 1 - tail], b[b.length - 1 - tail])) tail++;
  return { from: head, to: a.length - tail, put: b.slice(head, b.length - tail) };
}

/** Stelle eines Eintrags nach einer Änderung der Liste, -1 = gibt es nicht mehr */
export function moved(before: unknown[], after: unknown[], i: number): number {
  if (before.length === after.length) return i;
  const s = splice(before, after);
  return i < s.from ? i : i >= s.to ? i + after.length - before.length : -1;
}

/**
 * Änderungen von a und b gegenüber base zusammen. Haben beide dasselbe geändert, gilt b (oder a, wenn keepA).
 */
export function merge3<T>(base: T, a: T, b: T, keepA = false): T {
  if (same(a, b) || same(base, b)) return a;
  if (same(base, a)) return b;
  if (Array.isArray(base) && Array.isArray(a) && Array.isArray(b)) {
    if (a.length === base.length && b.length === base.length) return base.map((x, i) => merge3(x, a[i], b[i], keepA)) as T;
    const [x, y] = [splice(base, a), splice(base, b)];
    const [first, second] = x.to <= y.from ? [x, y] : [y, x];
    if (first.to <= second.from) return [...base.slice(0, first.from), ...first.put, ...base.slice(first.to, second.from), ...second.put, ...base.slice(second.to)] as T;
  } else if (isObj(base) && isObj(a) && isObj(b)) {
    const out: Obj = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const v = merge3(base[k], a[k], b[k], keepA);
      if (v !== undefined) out[k] = v;
    }
    return out as T;
  }
  return keepA ? a : b;
}
