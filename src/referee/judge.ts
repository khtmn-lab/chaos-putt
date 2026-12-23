// Rechnet ein aufgezeichnetes Loch mit der echten Physik nach. Läuft in der Edge Function „referee“ (siehe index.ts).
import { Vector2 } from 'three';
import { getCourse, hasCourse, type HoleDef } from '../course';
import { MAX_STROKES, Game } from '../game';
import { sfx } from '../sound';
import { CLOCK, LEAD, MAX_KICKS, MAX_TICKS, type Kick, type Shot, type Tape } from './tape';

/** Zwischenstand, damit sich die Rechnung auf mehrere Aufrufe verteilen lässt */
export interface Progress {
  /** Laufender Schlag und schon gerechnete Takte */
  shot: number;
  tick: number;
  strokes: number;
  saves: number;
  /** Schon ausgelöste Minen */
  used: string[];
  /** Im letzten Schlag schon am Lochrand gekreist */
  rim: boolean;
  /** Wo der Ball zuletzt lag */
  rest: number[] | null;
  /** Stand mitten im Schlag */
  ball?: Record<string, unknown>;
}

export type Verdict = { done: false; progress: Progress } | { done: true; ok: boolean; why?: string };

/** Voller Schlag in m/s, und mit POWER Schlag aus einer Kiste */
const FULL = 12.57;
const POWER = 21.7;
/** So weit darf der Ball neben der Stelle liegen, an der er liegen blieb (Meter) */
const SLACK = 0.05;
/** Andere Browser runden Sinus und Cosinus minimal anders: so viele Takte darf der Ball länger rollen */
const GRACE = 30;

const finite = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Math.abs(x) < 2000);
const count = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
const apart = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Der Tape kommt aus einem fremden Browser: nur durchlassen, was die erwartete Form hat */
export function readTape(raw: unknown): Tape | null {
  const { shots, saves } = (raw ?? {}) as Tape;
  if (!Array.isArray(shots) || !shots.length || shots.length > 60 || !count(saves, 3)) return null;
  let ticks = 0, kicks = 0;
  const out: Shot[] = [];
  for (const s of shots) {
    if (!s || !finite(s.p, 3) || !finite(s.v, 3) || !count(s.n, MAX_TICKS)) return null;
    ticks += s.n;
    const shot: Shot = { p: s.p, v: s.v, n: s.n };
    if (s.still !== undefined) {
      if (!count(s.still, LEAD) || !finite(s.w, 3)) return null;
      shot.still = s.still;
      shot.w = s.w;
    }
    if (s.t !== undefined) {
      // Zeit läuft nur vorwärts, höchstens eine Sekunde pro Takt
      if (!Array.isArray(s.t) || s.t.length !== s.n || !s.t.every((x, i) => count(x, i ? CLOCK : 1e14))) return null;
      shot.t = s.t;
    }
    if (s.k !== undefined) {
      if (!Array.isArray(s.k)) return null;
      kicks += s.k.length;
      if (!s.k.every((k) => k && count(k.n, s.n) && finite(k.p, 3) && finite(k.v, 3) && finite(k.w, 3))) return null;
      shot.k = s.k.map(({ n, p, v, w }) => ({ n, p, v, w }));
    }
    if (s.fx === 'magnet' || s.fx === 'turbo') shot.fx = s.fx;
    out.push(shot);
  }
  return ticks <= MAX_TICKS && kicks <= MAX_KICKS ? { shots: out, saves } : null;
}

/** Felder von Game, die mitten im Schlag zum Stand gehören */
const FIELDS = ['moving', 'airTime', 'slowTime', 'reversals', 'spinTime', 'waveTime', 'oilTimer', 'turboTime', 'rimUsed', 'bouncedNow', 'shotFx', 'lastDir', 'pinned', 'lastRest', 'groundNormal'] as const;

/** Was auf diesem Loch vom Zufall abhängen kann */
function chances(def: HoleDef) {
  const has = (type: string) => !!def.items?.some((i) => i.type === type);
  const boxes = def.powerups !== false && def.pieces.some((p) => p.type === 'track');
  return { boxes, tanks: has('tanks'), mines: has('mine'), moving: boxes || !!def.items?.length || def.pieces.some((p) => p.type === 'mover' || p.type === 'spinner') };
}

export class Judge {
  private game: Game;

  constructor() {
    const none = () => {};
    this.game = new Game(document.createElement('div'), '#ffffff', { onStroke: none, onSunk: none, onPower: none, onBallMove: none });
    // nur Bild
    Object.assign(this.game, { showScenery: none, showSign: none, updateCamera: none });
    sfx.silent = true;
  }

  /** Rechnet, bis alles geprüft oder das Zeitbudget (ms) verbraucht ist. raw = Aufzeichnung aus dem Browser */
  run(course: string, hole: number, strokes: number, raw: unknown, progress: Progress | null, budget: number): Verdict {
    const def = hasCourse(course) ? getCourse(course).holes[hole] : undefined;
    const tape = readTape(raw);
    const no = (why: string): Verdict => ({ done: true, ok: false, why });
    if (!def || !tape) return no('form');
    if (!count(strokes, MAX_STROKES) || !strokes) return no('strokes');
    const end = performance.now() + budget;
    const g = this.game as any;
    const luck = chances(def);
    g.loadHole(def);
    g.setItems(def.items ?? []);
    // Panzer schießen nach der Uhr des Browsers, ihre Treffer stehen als Stoß in der Aufzeichnung
    g.tankFields = [];
    g.scene.updateMatrixWorld(true);
    const at = progress ?? { shot: 0, tick: 0, strokes: 0, saves: 0, used: [], rim: false, rest: null };
    const rest = (): number[] => [g.ball.position.x, g.ball.position.y, g.ball.position.z];
    at.rest ??= rest();
    for (const id of at.used) g.usedTags.add(id);
    g.strokes = at.strokes;

    for (; at.shot < tape.shots.length; at.shot++, at.tick = 0, at.ball = undefined) {
      const s = tape.shots[at.shot];
      if (g.sunk) return no('after');
      if (at.ball) this.load(at.ball);
      else {
        const why = this.begin(s, at, luck);
        if (why) return no(why);
      }
      const clock = this.clockAt(s, at.tick);
      const kicks = s.k ?? [];
      let next = kicks.findIndex((k) => k.n >= at.tick);
      if (next < 0) next = kicks.length;
      for (;;) {
        for (; kicks[next]?.n === at.tick; next++) if (!this.kick(kicks[next], luck)) return no('kick');
        if (g.sunk || (!g.moving && at.tick >= (s.still ?? 0)) || at.tick >= s.n + GRACE) break;
        // Nur zwischen zwei Rohren oder Runden am Lochrand anhalten, deren Stand steckt in eigenen Objekten
        if (at.tick % 8 === 0 && performance.now() > end && !g.tube && !g.rim) {
          at.strokes = g.strokes;
          at.used = [...g.usedTags];
          at.ball = this.save();
          return { done: false, progress: at };
        }
        g.step(clock.next());
        at.tick++;
      }
      if (g.sunk ? at.shot < tape.shots.length - 1 : g.moving) return no('end');
      at.rest = rest();
      at.rim = g.rimUsed;
      at.strokes = g.strokes;
      at.used = [...g.usedTags];
    }
    if (!g.inCup) return no('cup');
    const saves = luck.boxes ? Math.min(tape.saves, 2) : 0;
    return g.strokes - saves <= strokes ? { done: true, ok: true } : no('count');
  }

  /** Ball hinlegen und schlagen. Gibt zurück, was nicht stimmt */
  private begin(s: Shot, at: Progress, luck: ReturnType<typeof chances>): string | null {
    const g = this.game as any;
    // Der erste Schlag beginnt am Abschlag, dort fällt der Ball noch ein kleines Stück
    const slack = at.shot === 0 || luck.moving || s.still !== undefined ? 0.3 : SLACK;
    if (apart(s.p, at.rest!) > slack) return 'place';
    const flat = Math.hypot(s.v[0], s.v[2]), speed = Math.hypot(flat, s.v[1]);
    if (s.still !== undefined) {
      // Auf ebenem Boden bleibt er damit liegen, nur ein Hang oder ein Stoß bringt ihn weiter
      if (speed > 0.5) return 'roll';
    } else if (speed > (luck.boxes ? POWER : FULL) || (s.v[1] !== 0 && !luck.boxes) || (s.fx && !luck.boxes)) return 'speed';
    const { ball } = g;
    const { strokes, rimUsed } = g;
    ball.position.set(...s.p);
    g.placeBall(ball.position.clone());
    g.shoot(0);
    ball.velocity.set(...s.v);
    if (s.w) ball.angularVelocity.set(...s.w);
    else if (s.v[1]) ball.angularVelocity.setZero();
    else ball.angularVelocity.set(s.v[2] / this.radius, 0, -s.v[0] / this.radius);
    g.shotFx = s.fx ?? null;
    g.turboTime = s.fx === 'turbo' ? 3 : 0;
    if (s.still !== undefined) Object.assign(g, { strokes, rimUsed: at.rim || rimUsed, moving: false });
    return null;
  }

  private get radius(): number {
    return (this.game as any).ball.shapes[0].radius;
  }

  /** Stoß durch Zufall oder Gegenstand übernehmen, wenn er hier möglich ist */
  private kick(k: Kick, luck: ReturnType<typeof chances>): boolean {
    const g = this.game as any, p = g.ball.position, v = g.ball.velocity;
    const dp = apart(k.p, [p.x, p.y, p.z]), dv = apart(k.v, [v.x, v.y, v.z]);
    const braked = Math.hypot(...k.v) === 0;
    // Mine: hier hat sie auch gezündet, nur die Richtung ist Zufall
    const mine = luck.mines && v.y > 30 && dv < 2.2 && dp < 0.01;
    // Panzer: Treffer geben Schwung, Abpraller nehmen ihn
    const tank = luck.tanks && Math.hypot(...k.v) < Math.hypot(v.x, v.y, v.z) + 6.5 && dp < 0.5;
    if (!mine && !tank && !(luck.boxes && (dv < 3 || braked) && dp < 0.05)) return false;
    p.set(...k.p);
    v.set(...k.v);
    g.ball.angularVelocity.set(...k.w);
    g.moving = true;
    g.slowTime = 0;
    if (mine || tank) g.reversals = 0;
    // damit er danach nicht als umgekehrt zählt
    const flat = Math.hypot(k.v[0], k.v[2]);
    g.lastDir = flat > 0.03 ? new Vector2(k.v[0] / flat, k.v[2] / flat) : null;
    return true;
  }

  private clockAt(s: Shot, tick: number) {
    let i = 0, sum = 0;
    const step = () => ((sum += s.t ? (s.t[i] ?? CLOCK / 60) : 0), i++);
    while (i < tick) step();
    return { next: () => (step(), sum / CLOCK) };
  }

  private save(): Record<string, unknown> {
    const g = this.game as any, { position: p, velocity: v, angularVelocity: w } = g.ball;
    return { p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], w: [w.x, w.y, w.z], ...JSON.parse(JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f, g[f] ?? null])))) };
  }

  private load(state: Record<string, unknown>) {
    const g = this.game as any;
    const { p, v, w, ...rest } = state as Record<string, any>;
    g.ball.position.set(...(p as number[]));
    g.placeBall(g.ball.position.clone());
    g.ball.velocity.set(...v);
    g.ball.angularVelocity.set(...w);
    const { lastDir, pinned, lastRest, groundNormal, ...plain } = rest;
    Object.assign(g, plain);
    g.lastRest.copy(lastRest);
    g.groundNormal.copy(groundNormal);
    g.pinned.time = pinned.time;
    g.pinned.at.copy(pinned.at);
    g.lastDir = lastDir && new Vector2(lastDir.x, lastDir.y);
  }
}
