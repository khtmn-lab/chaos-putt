// Kampagnen-Auswahl und gespeicherter Fortschritt (im Browser, mit Account zusätzlich online).
import './campaign.css';
import { CAMPAIGNS, HARD_CAMPAIGNS, isHardId, type CourseDef } from './course';
import { normalId } from './course/campaign';
import { campaignMedal } from './medals';
import { progressChanged } from './account/sync';

const KEY = 'cp-campaigns';

interface Progress {
  /** Bestes Ergebnis pro Loch */
  best: (number | null)[];
  /** Bestes Gesamtergebnis */
  total?: number;
  /** Angefangene Solo-Runde: Schläge der schon gespielten Löcher */
  run?: number[];
}

/** Zuletzt gespielte Kampagne, nur für „Weiterspielen“ in diesem Browser */
const LAST = 'cp-last-campaign';

/** Landschaft, zu der der Ball auf der Weltkarte als Nächstes wandert */
export const MAP_GOAL = 'cp-map-goal';

/** Nach dem letzten Loch: die nächste Kampagne in derselben Fassung, die noch nicht beendet ist */
function nextCampaign(id: string): string {
  const list = isHardId(id) ? HARD_CAMPAIGNS : CAMPAIGNS;
  const at = list.findIndex((c) => c.id === id);
  const order = [...list.slice(at + 1), ...list.slice(0, at)].filter((c) => !isHardId(c.id) || isHardOpen(c.id));
  return normalId(order.find((c) => campaignProgress(c.id).total === undefined)?.id ?? id);
}

const isCount = (v: unknown): v is number => typeof v === 'number' && v > 0 && v < 100;

function loadAll(): Record<string, Progress> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function campaignProgress(id: string): Progress {
  const p: Partial<Progress> = loadAll()[id] ?? {};
  const run = Array.isArray(p.run) ? p.run : [];
  return {
    best: Array.from({ length: 9 }, (_, i) => (isCount(p.best?.[i]) ? p.best![i] : null)),
    total: isCount(p.total) ? p.total : undefined,
    run: run.length && run.length < 9 && run.every(isCount) ? run : undefined,
  };
}

function saveAll(all: Record<string, Progress>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Speicher voll oder gesperrt: dann eben ohne Fortschritt
  }
  progressChanged();
}

/** Beim Üben zählt nur das beste Ergebnis des Lochs, die angefangene Runde bleibt, wie sie ist */
export function savePracticeHole(id: string, hole: number, strokes: number) {
  const all = loadAll();
  const p = campaignProgress(id);
  p.best[hole] = Math.min(p.best[hole] ?? Infinity, strokes);
  all[id] = p;
  saveAll(all);
}

/** Ergebnis eines Lochs merken. played = alle bisherigen Löcher dieser Runde, solo = kann später fortgesetzt werden */
export function saveCampaignHole(id: string, hole: number, played: number[], solo: boolean) {
  const all = loadAll();
  const p = campaignProgress(id);
  p.best[hole] = Math.min(p.best[hole] ?? Infinity, played[hole]);
  const done = Array.from({ length: 9 }, (_, i) => played[i]).filter(isCount);
  if (done.length === 9) p.total = Math.min(p.total ?? Infinity, done.reduce((a, b) => a + b, 0));
  if (solo) p.run = done.length < 9 ? done : undefined;
  all[id] = p;
  saveAll(all);
  if (solo) {
    try {
      localStorage.setItem(LAST, id);
      localStorage.setItem(MAP_GOAL, done.length < 9 ? normalId(id) : nextCampaign(id));
    } catch {
      // Speicher voll oder gesperrt: „Weiterspielen“ nimmt dann irgendeine offene Runde
    }
  }
}

/** Angefangene Solo-Runde, zu der „Weiterspielen“ führt: die zuletzt gespielte, sonst irgendeine */
export function openCampaign(): { course: CourseDef; run: number[] } | null {
  const last = localStorage.getItem(LAST);
  const open = [...CAMPAIGNS, ...HARD_CAMPAIGNS].flatMap((course) => {
    const { run } = campaignProgress(course.id);
    return run ? [{ course, run }] : [];
  });
  return open.find((o) => o.course.id === last) ?? open[0] ?? null;
}

/** Schwere Fassungen gibt es nach Gold in der normalen Kampagne */
export const isHardOpen = (id: string) => campaignMedal(normalId(id)) === 3;

export function fillCampaignSelect(select: HTMLSelectElement) {
  const before = select.value;
  const open = CAMPAIGNS.flatMap((c, i) => (isHardOpen(c.id) ? [c, HARD_CAMPAIGNS[i]] : [c]));
  select.innerHTML = open.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  if (open.some((c) => c.id === before)) select.value = before;
}
