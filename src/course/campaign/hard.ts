// Schwere Fassung einer Kampagne: dieselben Wege, aber mit mehr Hindernissen, schnelleren Toren und weniger Banden.
// Aus der Beschreibung des normalen Lochs entsteht die schwere von selbst, immer gleich für alle Spieler.
import { hash, mulberry } from '../../scenery/geo';
import type { Step, Thing } from './kit';

export interface HardStyle {
  /** Was auf freien Geraden dazukommt, reihum. Werte in Metern, W = Breite der Bahn */
  extra: ((at: number, side: 1 | -1, W: number) => Thing[])[];
  /** Was rund ums Loch steht. cup = Lage des Lochs auf dem Grün */
  guard: ((cup: [at: number, side: number], side: 1 | -1) => Thing[])[];
  /** Par pro Loch, Schläge des Testspielers + 1, nie unter dem Par der normalen Fassung */
  par: number[];
}

/** Dinge, die den Ball weit tragen: davor und dahinter bleibt die Bahn, wie sie ist */
const CARRY = new Set<Thing['type']>(['booster', 'launchpad', 'trampoline', 'fan', 'finale', 'wrecker', 'tanks']);
/** Freier Platz vor dem Abschlag und zwischen zwei Hindernissen */
const START = 4.2, SPACE = 3.4;

export function harden(name: string, width: number, steps: Step[], style: HardStyle): Step[] {
  const rnd = mulberry(hash(...[...name].map((c) => c.charCodeAt(0))));
  let next = Math.floor(rnd() * style.extra.length);
  const side = (): 1 | -1 => (rnd() < 0.5 ? 1 : -1);
  const carries = (s: Step | undefined) => !!s && (s.k === 'gap' || ((s.k === 'go' || s.k === 'turn') && !!s.o.on?.some((t) => CARRY.has(t.type))));

  // Banden weg: nie am Abschlag, nie rund um Sprünge und nie zweimal hintereinander.
  // `walls: true` in der Beschreibung heißt: Die Bande bleibt auch hier, sonst gäbe es eine Abkürzung.
  const open = new Set<number>();
  const mayOpen = steps.map((s, i) => i > 0 && (s.k === 'go' || s.k === 'turn') && !s.o.pipe && s.o.walls === undefined && !s.o.on?.length && ![steps[i - 1], s, steps[i + 1]].some(carries));
  // Kurven zuerst, sie machen den größten Unterschied
  for (const kind of ['turn', 'go'] as const)
    steps.forEach((s, i) => {
      if (s.k !== kind || !mayOpen[i] || open.has(i - 1) || open.has(i + 1) || open.size >= 2) return;
      open.add(i);
    });

  return steps.map((s, i): Step => {
    if (s.k === 'gap') return s;
    const on = (s.o.on ?? []).map((t) => (t.type === 'mill' || t.type === 'gate' ? { ...t, speed: (t.speed ?? (t.type === 'mill' ? 1.3 : 0.25)) * 1.3 } : t));
    if (s.k === 'room') {
      if (s.cup) on.push(...style.guard[Math.floor(rnd() * style.guard.length)](s.cup, side()));
      // Platz ohne Loch im Boden und ohne Mühle: ein Bumper mehr, wo noch Luft ist
      else if (!s.o.pit && !s.o.inner && !on.some((t) => t.type === 'mill')) {
        const spot = [0.5, 0.35, 0.65].flatMap((k) => [0, 0.22, -0.22].map((v) => [s.d * k, s.w * v] as const)).find(([a, b]) => on.every((t) => Math.hypot(t.at - a, (t.side ?? 0) - b) > 1.5));
        if (spot) on.push(T('pin', spot[0], spot[1], { size: 0.42 }));
      }
      return { ...s, o: { ...s.o, on } };
    }
    if (open.has(i)) return { ...s, o: { ...s.o, walls: false } } as Step;
    // Kurve mit Banden: ein Bumper auf halbem Weg
    if (s.k === 'turn' && !s.o.pipe && s.o.walls !== false && !on.length && !carries(steps[i + 1]) && !carries(steps[i - 1])) on.push(T('pin', (Math.abs(s.deg) * Math.PI * s.r) / 360, side() * width * 0.2, { size: 0.36 }));
    if (s.k === 'go' && !s.o.up && !s.o.pipe && s.o.walls !== false && !carries(s) && !carries(steps[i + 1])) {
      const taken = on.map((t) => t.at);
      for (let at = i ? 1.8 : START; at <= s.len - 1.4; at += 0.4) {
        if (taken.some((t) => Math.abs(t - at) < SPACE)) continue;
        taken.push(at);
        on.push(...style.extra[next++ % style.extra.length](at, side(), width));
      }
    }
    return { ...s, o: { ...s.o, on } } as Step;
  });
}

const T = (type: Thing['type'], at: number, side = 0, more: Partial<Thing> = {}): Thing => ({ type, at, side, ...more });
type Extra = HardStyle['extra'][number];
type Guard = HardStyle['guard'][number];

const mill: Extra = (at) => [T('mill', at, 0, { speed: 1.7 })];
const gate: Extra = (at, _, W) => [T('gate', at, 0, { size: W * 0.48, speed: 0.32 })];
/** Zwei Pfosten bilden ein Tor, das etwas neben der Mitte steht */
const posts: Extra = (at, s, W) => [T('post', at, s * 0.35 - W * 0.24), T('post', at, s * 0.35 + W * 0.24)];
const pins: Extra = (at, s, W) => [T('pin', at, s * W * 0.2, { size: 0.42 }), T('pin', at + 1, -s * W * 0.26)];
/** Halbe Mauer: nur auf einer Seite geht es vorbei */
const bar: Extra = (at, s, W) => [T('bar', at, s * W * 0.2, { size: W * 0.6 })];
const item = (type: Thing['type'], off = 0.22): Extra => (at, s, W) => [T(type, at, s * W * off)];

/** Pfosten genau in der Linie zum Loch */
const block: Guard = ([at, side]) => [T('post', at - 1, side * 0.6, { size: 0.32 })];
const ring: Guard = ([at, side], s) => [T('pin', at - 0.75, side + 0.65 * s, { size: 0.26 }), T('pin', at - 0.2, side - 0.95 * s, { size: 0.26 })];
const shield: Guard = ([at, side]) => [T('bar', at - 0.95, side * 0.8, { size: 1.3 })];
const spin: Guard = ([at, side], s) => [T('mill', at - 0.3, side + 1.25 * s, { size: 1.5, speed: 2 * s })];

export const HARD: Record<string, HardStyle> = {
  meadow: { extra: [mill, pins, gate], guard: [ring, block, spin], par: [3, 4, 4, 5, 4, 4, 7, 4, 6] },
  autumn: { extra: [gate, item('beer'), bar], guard: [block, shield, ring], par: [4, 5, 6, 4, 4, 3, 5, 5, 7] },
  winter: { extra: [gate, posts, pins], guard: [ring, shield, block], par: [4, 5, 4, 4, 4, 4, 6, 6, 5] },
  island: { extra: [posts, gate, item('conveyor')], guard: [block, ring, shield], par: [4, 4, 5, 7, 4, 4, 6, 6, 7] },
  desert: { extra: [posts, item('mine', 0.2), bar], guard: [block, shield, spin], par: [3, 4, 4, 3, 5, 4, 5, 4, 5] },
  sakura: { extra: [bar, posts, gate], guard: [block, shield, ring], par: [4, 5, 4, 5, 4, 6, 5, 3, 6] },
  night: { extra: [mill, item('magnet', 0.28), pins], guard: [spin, ring, block], par: [4, 3, 4, 4, 4, 6, 5, 7, 6] },
  volcano: { extra: [gate, posts, item('mine', 0.2)], guard: [block, spin, shield], par: [5, 5, 5, 5, 5, 4, 7, 4, 6] },
  reef: { extra: [item('conveyor'), posts, bar], guard: [ring, block, shield], par: [4, 4, 3, 4, 4, 4, 5, 6, 6] },
};
