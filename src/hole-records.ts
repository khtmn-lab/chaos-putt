// Bestwerte zu Beginn eines Lochs: der eigene und der beste unter Freunden.
import { friendScores, getAccount } from './account/api';
import { isRanked, records } from './account/ui';
import { getCourse } from './course';
import { hasCourseRecords } from './editor/records';
import { bestScores } from './practice';

export interface BestScore {
  name: string;
  strokes: number;
}

/** Ergebnisse der Freunde pro Kurs, gilt für eine Runde */
let loaded = new Map<string, (BestScore | null)[]>();
/** Bester Wert pro Loch, auch der eigene: wer ihn unterbietet, hat einen neuen Rekord */
let top = new Map<string, (number | null)[]>();

/** Feste Kurse und geteilte Strecken */
const hasRecords = (course: string) => isRanked(course) || hasCourseRecords(getCourse(course));

export function clearRecords() {
  loaded = new Map();
  top = new Map();
}

/** Ohne Account bleibt es beim eigenen Bestwert. Danach ist friendBest gefüllt. */
export async function loadRecords(course: string): Promise<void> {
  if (loaded.has(course) || !hasRecords(course)) return;
  const [mine, best] = [loaded, top];
  mine.set(course, []);
  const scores = await friendScores(course);
  if (!scores || scores.length < 2) return;
  const holes = getCourse(course).holes.length;
  const me = getAccount()?.id;
  best.set(course, records(scores, holes).map((r) => r?.strokes ?? null));
  mine.set(course, records(scores.filter((s) => s.id !== me), holes).map((r) => r && { name: r.holders[0].name, strokes: r.strokes }));
}

/** Eigener Bestwert, dann der des besten Freundes */
export function bestOf(course: string, hole: number): BestScore[] {
  if (!hasRecords(course)) return [];
  const mine = bestScores(course)[hole];
  const friend = loaded.get(course)?.[hole];
  return [...(mine != null ? [{ name: 'Du', strokes: mine }] : []), ...(friend ? [friend] : [])];
}

/** true = besser als alle bisher. Merkt sich den neuen Wert. */
export function beatsRecord(course: string, hole: number, strokes: number): boolean {
  const list = top.get(course);
  const old = list?.[hole];
  if (!list || old == null || strokes >= old) return false;
  list[hole] = strokes;
  return true;
}
