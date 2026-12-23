// Übungsgrün: Solange die Lobby wartet, putten alle zusammen auf einem kleinen Grün.
import { bumper, floor, walls } from '../course/builder';
import type { HoleDef, Vec3 } from '../course/types';
import type { Game } from '../game';
import type { BallState, PlayerInfo } from '../net';
import { pickScenery } from '../scenery';
import { PRACTICE_HOLE } from '../validate';

const W = 5.5;
const D = 4;

const GREEN: HoleDef = {
  name: 'Übungsgrün',
  par: 2,
  start: [0, 0, 3.2],
  cup: [0, 0, 0],
  maxStrokes: 99,
  powerups: false,
  pieces: [
    floor(-W, -D, W, D),
    ...walls([[-W, D], [W, D], [W, -D], [-W, -D]]),
    bumper(-2.4, 0, -1.4, 0.35),
    bumper(2.4, 0, 1.4, 0.35),
    bumper(2.2, 0, -1.8, 0.25),
    bumper(-2.2, 0, 1.8, 0.25),
  ],
};

/** Ruhende Bälle melden sich in diesem Abstand, damit auch Neue sie sehen (ms) */
const REPEAT = 1500;

export class Practice {
  active = false;
  private seen = new Map<string, number>();
  private lastSend = 0;
  private sunk = false;
  private spawnTimer = 0;

  constructor(
    private game: () => Game,
    private send: (s: Omit<BallState, 'id'>) => void,
  ) {
    setInterval(() => this.tick(), 500);
  }

  /** code = Raum, damit alle dieselbe Landschaft sehen */
  start(code: string) {
    this.active = true;
    this.seen.clear();
    const game = this.game();
    game.setScenery(pickScenery([...code].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000000, 7), 0));
    game.loadHole(GREEN);
    this.spawn();
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    clearTimeout(this.spawnTimer);
    for (const id of this.seen.keys()) this.game().setGhost(id, '#fff', null);
    this.seen.clear();
  }

  private spawn() {
    this.sunk = false;
    const a = Math.random() * Math.PI * 2;
    const p: Vec3 = [Math.cos(a) * (W - 0.8), 0.1, Math.sin(a) * (D - 0.7)];
    this.game().resume(p, 0, true);
    this.moved(p);
  }

  /** Eigener Ball ist im Loch: kurz freuen, dann liegt er wieder irgendwo am Rand */
  holed() {
    this.sunk = true;
    clearTimeout(this.spawnTimer);
    this.spawnTimer = window.setTimeout(() => this.active && this.spawn(), 1400);
  }

  moved(p: Vec3) {
    this.lastSend = performance.now();
    this.send({ hole: PRACTICE_HOLE, p, strokes: 0 });
  }

  /** Ball eines Mitspielers */
  ball(p: PlayerInfo, s: BallState) {
    if (!this.active) return;
    this.seen.set(p.id, performance.now());
    this.game().setGhost(p.id, p.color, s.p, p.skin, p.name, s.t && s.t / 1000);
  }

  private tick() {
    if (!this.active) return;
    const now = performance.now();
    if (!this.sunk && now - this.lastSend > REPEAT) this.moved(this.game().rest.p);
    for (const [id, at] of this.seen) {
      if (now - at < REPEAT * 3) continue;
      this.seen.delete(id);
      this.game().setGhost(id, '#fff', null);
    }
  }
}
