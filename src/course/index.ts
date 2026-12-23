import { getCampaign } from './campaign';
import { CHAOS } from './chaos';
import { GIPFEL } from './gipfel';
import { HAFEN } from './hafen';
import { CLASSIC } from './classic';
import { MIX } from './mix';
import { BONUS } from './bonus';
import { EINSTIEG } from './einstieg';
import { WELLEN } from './wellen';
import type { CourseDef } from './types';

export * from './types';
export { CAMPAIGNS, HARD_CAMPAIGNS, hardId, isCampaignId, isHardId } from './campaign';

/** Alle spielbaren Modi. Neuer Modus = neue Datei + hier eintragen. */
export const COURSES: Record<string, CourseDef> = {
  [CLASSIC.id]: CLASSIC,
  [WELLEN.id]: WELLEN,
  [CHAOS.id]: CHAOS,
  [GIPFEL.id]: GIPFEL,
  [HAFEN.id]: HAFEN,
  [MIX.id]: MIX,
  [EINSTIEG.id]: EINSTIEG,
};

export { mixRound } from './mix';
export { BONUS, bonusFor, bonusId, isBonusId } from './bonus';

const fixed = (id: string | undefined) => getCampaign(id) ?? BONUS.find((c) => c.id === id);

export const DEFAULT_COURSE = CLASSIC.id;

/** Selbst gebaute Strecken (Strecken-Editor), Schlüssel = custom:<id> oder local:<id> */
const CUSTOM = new Map<string, CourseDef>();

export function registerCourse(c: CourseDef) {
  CUSTOM.set(c.id, c);
}

export function hasCourse(id: string | undefined): boolean {
  return !!id && (Object.hasOwn(COURSES, id) || CUSTOM.has(id) || !!fixed(id));
}

export const isCustomId = (id: string | undefined) => !!id && (id.startsWith('custom:') || id.startsWith('local:'));

export function getCourse(id: string | undefined): CourseDef {
  const key = id ?? DEFAULT_COURSE;
  return (Object.hasOwn(COURSES, key) ? COURSES[key] : undefined) ?? fixed(id) ?? CUSTOM.get(id ?? '') ?? CLASSIC;
}
