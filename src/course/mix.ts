// Bunte Runde: aus jeder Kampagne ein zufälliges Loch, in gemischter Reihenfolge. Gleicher seed = gleiche Löcher bei allen Spielern.
import { hash, mulberry } from '../scenery/geo';
import { CAMPAIGNS } from './campaign';
import type { CourseDef } from './types';

/** Platzhalter für die Auswahl; gespielt wird, was mixRound daraus macht */
export const MIX: CourseDef = { id: 'bunt', name: 'Bunte Runde', description: '9 Löcher aus allen Kampagnen', holes: [], mix: true };

export function mixRound(seed: number): CourseDef {
  const rand = mulberry(hash(seed, 907));
  const picks = CAMPAIGNS.map((c) => ({ c, hole: Math.floor(rand() * c.holes.length) }));
  for (let i = picks.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }
  return { ...MIX, holes: picks.map((p) => p.c.holes[p.hole]), sources: picks.map((p) => ({ course: p.c.id, hole: p.hole, theme: p.c.theme })) };
}
