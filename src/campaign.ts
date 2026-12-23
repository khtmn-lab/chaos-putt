// Kampagnen-Auswahl und gespeicherter Fortschritt (im Browser, mit Account zusätzlich online).
import './campaign.css';
import { CAMPAIGNS, HARD_CAMPAIGNS, isHardId, type CourseDef } from './course';
import { getCampaign, normalId } from './course/campaign';
import { ballIcon, foundBalls } from './hidden';
import { campaignMedal, campaignPar, medalIcon, medalLimit, MEDAL_NAMES } from './medals';
import { THEMES } from './scenery';
import { coursePreview } from './previews';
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

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Schwere Fassungen gibt es nach Gold in der normalen Kampagne */
export const isHardOpen = (id: string) => campaignMedal(normalId(id)) === 3;

function lockedCard(c: CourseDef): string {
  return `<li class="campaign-card"><div class="campaign-play locked" style="${landscape(c)}">
    ${preview(c)}
    <span class="campaign-name">${getCampaign(normalId(c.id))!.name}</span>
    <span class="campaign-row"><span class="campaign-goal">${medalIcon(3, 'Nötig:')}Gold nötig</span></span>
  </div></li>`;
}

/** Bild der Landschaft; ohne Datei bleiben die farbigen Hügel aus landscape() */
function preview(c: CourseDef): string {
  const image = coursePreview(normalId(c.id));
  return image ? `<img class="campaign-image" alt="" src="${image}">` : '';
}

function landscape(c: CourseDef): string {
  const t = THEMES.find((x) => x.id === c.theme)!;
  const hills = t.ridge.kind === 'none' ? 0x2fb3c4 : t.ridge.color;
  return `--top:${hex(t.sky.top)};--horizon:${hex(t.sky.horizon)};--far:${hex(hills)};--near:${hex(t.ground[0])}`;
}

function card(c: CourseDef): string {
  const p = campaignProgress(c.id);
  const par = campaignPar(c);
  const medal = campaignMedal(c.id);
  // Nächste Medaille mit der Schlagzahl, die dafür reicht
  const next = medal < 3 ? ((medal + 1) as 1 | 2 | 3) : null;
  const goal = next ? `<span class="campaign-goal">${medalIcon(next, `${MEDAL_NAMES[next]} ab`)}${medalLimit(c, next)}</span>` : '';
  const dots = c.holes.map((h, i) => `<i class="${p.best[i] == null ? '' : p.best[i]! <= h.par ? 'gold' : 'done'}"></i>`).join('');
  const found = foundBalls(c.id).length;
  return `<li class="campaign-card">
    <button class="campaign-play" data-id="${c.id}" style="${landscape(c)}">
      ${preview(c)}
      <span class="campaign-name">${getCampaign(normalId(c.id))!.name}</span>
      <span class="campaign-row"><span class="campaign-state">${p.run ? `Weiter: Loch ${p.run.length + 1}` : p.total ? `${p.total} / Par ${par}` : `Par ${par}`}</span>${goal}</span>
      <span class="campaign-dots" role="img" aria-label="${p.best.filter((b) => b != null).length} von 9 Löchern gespielt">${dots}</span>
    </button>
    ${medal ? `<span class="campaign-medal">${medalIcon(medal)}</span>` : ''}
    ${isHardId(c.id) ? '' : `<span class="campaign-found">${ballIcon(found > 0, 'Gefundene Golfbälle:')}${found}/9</span>`}
    <span class="campaign-actions">
    ${p.best.some((b) => b != null) ? `<button data-practice="${c.id}" aria-label="${c.name} üben">Üben</button>` : ''}
    ${p.run ? `<button data-restart="${c.id}" aria-label="${c.name} neu starten">Neu</button>` : ''}
    </span>
  </li>`;
}

/** Karten in die Liste zeichnen. play bekommt die Schläge der schon gespielten Löcher. */
export function renderCampaigns(list: HTMLElement, play: (id: string, run: number[]) => void, practice: (id: string) => void, hard: boolean) {
  list.innerHTML = (hard ? HARD_CAMPAIGNS : CAMPAIGNS).map((c) => (hard && !isHardOpen(c.id) ? lockedCard(c) : card(c))).join('');
  list.querySelectorAll<HTMLElement>('[data-id]').forEach((b) => (b.onclick = () => play(b.dataset.id!, campaignProgress(b.dataset.id!).run ?? [])));
  list.querySelectorAll<HTMLElement>('[data-restart]').forEach((b) => (b.onclick = () => play(b.dataset.restart!, [])));
  list.querySelectorAll<HTMLElement>('[data-practice]').forEach((b) => (b.onclick = () => practice(b.dataset.practice!)));
}

export function fillCampaignSelect(select: HTMLSelectElement) {
  const before = select.value;
  const open = CAMPAIGNS.flatMap((c, i) => (isHardOpen(c.id) ? [c, HARD_CAMPAIGNS[i]] : [c]));
  select.innerHTML = open.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  if (open.some((c) => c.id === before)) select.value = before;
}
