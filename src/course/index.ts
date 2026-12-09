import { CHAOS } from './chaos';
import { CLASSIC } from './classic';
import type { CourseDef } from './types';

export * from './types';

/** Alle spielbaren Modi. Neuer Modus = neue Datei + hier eintragen. */
export const COURSES: Record<string, CourseDef> = {
  [CLASSIC.id]: CLASSIC,
  [CHAOS.id]: CHAOS,
};

export const DEFAULT_COURSE = CLASSIC.id;

export function getCourse(id: string | undefined): CourseDef {
  return COURSES[id ?? DEFAULT_COURSE] ?? CLASSIC;
}
