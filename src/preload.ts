// Baut das nächste Loch samt Landschaft schon während des Spielens, in kleinen Stücken und nur solange der Ball ruht.
import type { BuiltHole } from './course/build';
import type { HoleDef } from './course';
import { sceneryParts, type Scenery, type SceneryPick } from './scenery';

/** Rechenzeit pro Bild in ms */
const BUDGET = 3;

export interface Ready {
  built: BuiltHole;
  scenery: Scenery;
}

interface Hooks {
  /** Bahn im Design dieser Landschaft bauen, ohne das laufende Loch zu verändern */
  build: (def: HoleDef, look: SceneryPick) => BuiltHole;
  /** Fertig: Grafikkarte vorbereiten */
  done: (r: Ready) => void;
}

const keyOf = (look: SceneryPick) => `${look.theme.id}|${look.seed}|${!!look.light}`;

export class Preload {
  private job: { def: HoleDef; key: string; steps: Generator<void, Ready>; built: BuiltHole | null; ready: Ready | null } | null = null;

  constructor(private h: Hooks) {}

  start(def: HoleDef, look: SceneryPick) {
    this.clear();
    const job = (this.job = { def, key: keyOf(look), built: null as BuiltHole | null, ready: null as Ready | null, steps: null as unknown as Generator<void, Ready> });
    const build = this.h.build;
    job.steps = (function* () {
      const built = (job.built = build(def, look));
      yield;
      return { built, scenery: yield* sceneryParts(def, built, look) };
    })();
  }

  /** Einmal pro Bild aufrufen, wenn gerade nichts rollt */
  work() {
    const job = this.job;
    if (!job || job.ready) return;
    const end = performance.now() + BUDGET;
    do {
      const step = job.steps.next();
      if (step.done) {
        job.ready = step.value;
        this.h.done(step.value);
        return;
      }
    } while (performance.now() < end);
  }

  /** Das vorbereitete Loch abholen; angefangene Arbeit wird fertig gerechnet. null = etwas anderes oder nichts vorbereitet */
  take(def: HoleDef, look: SceneryPick): Ready | null {
    const job = this.job;
    if (!job || job.def !== def || job.key !== keyOf(look) || !job.built) {
      this.clear();
      return null;
    }
    this.job = null;
    if (job.ready) return job.ready;
    for (;;) {
      const step = job.steps.next();
      if (step.done) return step.value;
    }
  }

  /** Vorbereitetes wegwerfen */
  private clear() {
    const job = this.job;
    this.job = null;
    if (!job) return;
    job.ready?.scenery.dispose();
    job.built?.group.traverse((o) => (o as { geometry?: { dispose: () => void } }).geometry?.dispose());
  }
}
