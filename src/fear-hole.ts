// Angstloch: das Loch, das im Schnitt am weitesten über Par liegt.
import { CAMPAIGNS, getCourse, HARD_CAMPAIGNS } from './course';
import type { StatsSave } from './stats-data';

/** Einmal Pech macht noch kein Angstloch */
const MIN_TRIES = 2;

export const holeKey = (course: string, hole: number) => `${course}:${hole}`;

export interface FearHole {
  course: string;
  hole: number;
  average: number;
}

export function fearHole(s: StatsSave): FearHole | null {
  let worst: (FearHole & { over: number }) | null = null;
  for (const course of ['classic', 'wellen', ...[...CAMPAIGNS, ...HARD_CAMPAIGNS].map((c) => c.id)]) {
    // Bahnen erst bauen, wenn es dort überhaupt etwas zu vergleichen gibt
    if (!Object.keys(s.tries).some((k) => k.startsWith(`${course}:`))) continue;
    getCourse(course).holes.forEach((h, hole) => {
      const key = holeKey(course, hole);
      const tries = s.tries[key] ?? 0;
      if (tries < MIN_TRIES) return;
      const average = (s.spent[key] ?? 0) / tries;
      const over = average - h.par;
      if (over > 0 && (!worst || over > worst.over)) worst = { course, hole, average, over };
    });
  }
  return worst;
}
