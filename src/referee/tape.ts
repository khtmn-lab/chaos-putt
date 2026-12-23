// Aufzeichnung der eigenen Schläge eines Lochs. Damit kann der Server das Loch nachrechnen (judge.ts), bevor ein
// Rekord in der Bestenliste der Freunde steht. Die Physik läuft in festen Takten, deshalb reicht der Beginn jedes
// Schlags. Nur was der Zufall oder ein Mitspieler am Ball ändert, steht als Stoß dabei.
import type * as CANNON from 'cannon-es';

type V3 = [number, number, number];

/** Stand des Balls nach so vielen Takten */
export interface Kick {
  n: number;
  p: V3;
  v: V3;
  w: V3;
}

/** Was den ganzen Schlag über wirkt: bouncy = Flummi, lid = Lochdeckel */
export type ShotFx = 'bouncy' | 'lid';
export const SHOT_FX: ShotFx[] = ['bouncy', 'lid'];

export interface Shot {
  p: V3;
  v: V3;
  /** Ohne Schlag ins Rollen gekommen (Hang, Mühle, Katze, Panzer): so viele Takte lag er am Anfang noch, mit diesem Drall */
  still?: number;
  w?: V3;
  /** Takte, bis er lag */
  n: number;
  /** Uhr je Takt in Zehntausendstel Sekunden: der erste Wert ganz, dann die Abstände. Nur mit bewegten Hindernissen */
  t?: number[];
  k?: Kick[];
  fx?: ShotFx[];
}

export interface Tape {
  shots: Shot[];
  /** So oft hat ein Schutzengel den Strafschlag erspart */
  saves: number;
}

/** Mehr davon ist kein Rekord mehr, der sich nachrechnen lässt */
export const MAX_TICKS = 18000;
export const MAX_KICKS = 60;
/** Takte vor einem Stoß, die mit aufgezeichnet werden */
export const LEAD = 12;

/** Die Uhr wird so gerundet, dass sie sich ohne Verlust verschicken lässt */
export const CLOCK = 1e4;
export const roundClock = (t: number) => Math.round(t * CLOCK) / CLOCK;

const v3 = (v: CANNON.Vec3): V3 => [v.x, v.y, v.z];
const same = (a: V3, b: CANNON.Vec3) => a[0] === b.x && a[1] === b.y && a[2] === b.z;

export class Recorder {
  private shots: Shot[] = [];
  private now: Shot | null = null;
  private saves = 0;
  private ticks = 0;
  private kicks = 0;
  private ok = false;
  private last = 0;
  /** Die letzten Takte im Liegen */
  private idle: { p: V3; v: V3; w: V3; t: number | null }[] = [];
  private marked = false;
  /** Ball nach dem letzten Takt: hat ihn seitdem jemand gestoßen? */
  private seen: { p: V3; v: V3 } | null = null;

  /** Neues Loch */
  begin() {
    this.drop();
    this.ok = true;
  }

  /** Lässt sich nicht nachrechnen, z.B. weil ein Teil des Lochs fehlt */
  drop() {
    this.ok = false;
    this.shots = [];
    this.now = this.seen = null;
    this.saves = this.ticks = this.kicks = 0;
    this.marked = false;
    this.idle = [];
  }

  shot(ball: CANNON.Body, fx: ShotFx[]) {
    this.seen = null;
    this.idle = [];
    if (!this.ok) return;
    this.now = { p: v3(ball.position), v: v3(ball.velocity), n: 0, ...(fx.length ? { fx } : {}) };
    this.shots.push(this.now);
  }

  /** Der Zufall oder ein Mitspieler hat im laufenden Takt am Ball gedreht */
  mark() {
    this.marked = true;
  }

  saved() {
    this.saves++;
  }

  /** t = Uhr für bewegte Hindernisse, null = es gibt keine */
  before(ball: CANNON.Body, moving: boolean, t: number | null) {
    if (!this.ok) return;
    if (this.seen && !(same(this.seen.p, ball.position) && same(this.seen.v, ball.velocity))) this.kick(ball, moving);
    const at = t === null ? null : Math.round(t * CLOCK);
    if (this.now) return this.tick(this.now, at);
    this.idle.push({ p: v3(ball.position), v: v3(ball.velocity), w: v3(ball.angularVelocity), t: at });
    if (this.idle.length > LEAD) this.idle.shift();
  }

  after(ball: CANNON.Body, moving: boolean) {
    if (!this.ok) return;
    // ohne Schlag ins Rollen gekommen
    if (moving && !this.now) this.roll();
    if (this.marked) this.kick(ball, moving);
    this.marked = false;
    if (!moving) this.now = null;
    this.seen = { p: v3(ball.position), v: v3(ball.velocity) };
  }

  /** Alles bis hierher, null = nicht vollständig */
  take(): Tape | null {
    return this.ok && this.shots.length ? { shots: this.shots, saves: this.saves } : null;
  }

  private tick(shot: Shot, at: number | null) {
    shot.n++;
    if (++this.ticks > MAX_TICKS) return this.drop();
    if (at === null) return;
    if (shot.t) shot.t.push(at - this.last);
    else shot.t = [at];
    this.last = at;
  }

  private roll() {
    const [first] = this.idle;
    if (!first) return this.drop();
    const shot: Shot = { p: first.p, v: first.v, w: first.w, n: 0, still: this.idle.length };
    this.now = shot;
    this.shots.push(shot);
    for (const i of this.idle) this.tick(shot, i.t);
    this.idle = [];
  }

  private kick(ball: CANNON.Body, moving: boolean) {
    if (!this.now && moving) this.roll();
    if (!this.now) return;
    if (++this.kicks > MAX_KICKS) return this.drop();
    (this.now.k ??= []).push({ n: this.now.n, p: v3(ball.position), v: v3(ball.velocity), w: v3(ball.angularVelocity) });
  }
}
