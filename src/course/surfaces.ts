import type { SurfaceId } from './types';
import { MAP } from './theme';

export interface Surface {
  /** Reibung Ball ↔ Fläche (lässt den Ball rollen statt rutschen) */
  friction: number;
  /** Abprall: 0 = gar nicht, 1 = verlustfrei */
  restitution: number;
  /** Konstanter Rollwiderstand in m/s², solange der Ball diese Fläche berührt */
  rollDecel: number;
  color: number;
}

export const SURFACES: Record<SurfaceId, Surface> = {
  grass: { friction: 0.08, restitution: 0.15, rollDecel: 0.95, color: MAP.fairway },
  wall: { friction: 0.02, restitution: 0.8, rollDecel: 1.1, color: MAP.wall },
  bumper: { friction: 0.0, restitution: 1.15, rollDecel: 1.1, color: MAP.bumper },
  rubber: { friction: 0.05, restitution: 1.0, rollDecel: 1.1, color: 0x2b2d42 },
  ice: { friction: 0.005, restitution: 0.1, rollDecel: 0.2, color: 0xa8e6ff },
  sticky: { friction: 0.4, restitution: 0.02, rollDecel: 6, color: 0xf4a62a },
  oil: { friction: 0.005, restitution: 0.1, rollDecel: 0, color: 0x1c1b24 },
  sand: { friction: 0.3, restitution: 0.05, rollDecel: 3.2, color: 0xe9cf8a },
};
