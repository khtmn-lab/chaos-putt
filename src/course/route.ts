import * as THREE from 'three';
import type { TrackSample } from './track';
import type { HoleDef } from './types';

/** Ab dieser Länge (Meter) lohnt sich die Fortschrittsleiste */
const LONG = 40;

/**
 * Weg vom Start bis zum Loch entlang der Strecke. Damit lässt sich für jeden Ball sagen,
 * wie viele Meter noch fehlen, auch in Kurven, wo die Luftlinie täuscht.
 */
export class Route {
  readonly length: number;
  private cup: THREE.Vector3;
  private cupAt: TrackSample;
  /** Stück zwischen Strecke und Loch (z.B. über die Schanze aufs Grün) */
  private tail: number;

  constructor(private samples: TrackSample[], start: THREE.Vector3, cup: THREE.Vector3) {
    this.cup = cup.clone();
    this.cupAt = this.nearest(cup);
    this.tail = this.cupAt.center.distanceTo(cup);
    this.length = this.remaining(start);
  }

  /** Noch zu spielende Meter bis zum Loch */
  remaining(p: THREE.Vector3): number {
    const s = this.nearest(p);
    if (s === this.cupAt) return Math.min(this.tail || Infinity, Math.hypot(p.x - this.cup.x, p.z - this.cup.z));
    return Math.abs(this.cupAt.dist - s.dist) + this.tail;
  }

  private nearest(p: THREE.Vector3): TrackSample {
    let best = this.samples[0];
    let bd = Infinity;
    for (const s of this.samples) {
      // Höhe zählt stärker, sonst landet ein Ball unter einer Brücke rechnerisch obendrauf
      const dy = (s.center.y - p.y) * 3;
      const d = (s.center.x - p.x) ** 2 + (s.center.z - p.z) ** 2 + dy * dy;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
}

/** Route für eine lange Bahn mit durchgehender Strecke, sonst null (kurze Bahnen überblickt man auch so) */
export function longRoute(def: HoleDef, tracks: { samples: TrackSample[] }[]): Route | null {
  if (tracks.length !== 1) return null;
  const route = new Route(tracks[0].samples, new THREE.Vector3(...def.start), new THREE.Vector3(...def.cup));
  return route.length >= LONG ? route : null;
}
