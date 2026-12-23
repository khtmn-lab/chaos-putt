// Kampagnen-Auswahl und gespeicherter Fortschritt (im Browser, mit Account zusätzlich online).
import './campaign.css';
import { CAMPAIGNS, type CourseDef } from './course';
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

/** Ergebnis eines Lochs merken. played = alle bisherigen Löcher dieser Runde, solo = kann später fortgesetzt werden */
export function saveCampaignHole(id: string, hole: number, played: number[], solo: boolean) {
  const all = loadAll();
  const p = campaignProgress(id);
  p.best[hole] = Math.min(p.best[hole] ?? Infinity, played[hole]);
  const done = Array.from({ length: 9 }, (_, i) => played[i]).filter(isCount);
  if (done.length === 9) p.total = Math.min(p.total ?? Infinity, done.reduce((a, b) => a + b, 0));
  if (solo) p.run = done.length < 9 ? done : undefined;
  all[id] = p;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    if (solo) localStorage.setItem(LAST, id);
  } catch {
    // Speicher voll oder gesperrt: dann eben ohne Fortschritt
  }
  progressChanged();
}

/** Angefangene Solo-Runde, zu der „Weiterspielen“ führt: die zuletzt gespielte, sonst irgendeine */
export function openCampaign(): { course: CourseDef; run: number[] } | null {
  const last = localStorage.getItem(LAST);
  const open = CAMPAIGNS.flatMap((course) => {
    const { run } = campaignProgress(course.id);
    return run ? [{ course, run }] : [];
  });
  return open.find((o) => o.course.id === last) ?? open[0] ?? null;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

function card(c: CourseDef): string {
  const t = THEMES.find((x) => x.id === c.theme)!;
  const p = campaignProgress(c.id);
  const par = campaignPar(c);
  const medal = campaignMedal(c.id);
  // Nächste Medaille mit der Schlagzahl, die dafür reicht
  const next = medal < 3 ? ((medal + 1) as 1 | 2 | 3) : null;
  const goal = next ? `<span class="campaign-goal">${medalIcon(next, `${MEDAL_NAMES[next]} ab`)}${medalLimit(c, next)}</span>` : '';
  const dots = c.holes.map((h, i) => `<i class="${p.best[i] == null ? '' : p.best[i]! <= h.par ? 'gold' : 'done'}"></i>`).join('');
  const hills = t.ridge.kind === 'none' ? 0x2fb3c4 : t.ridge.color;
  // Farbige Hügel als Ersatz, falls es (noch) kein Bild gibt
  const image = coursePreview(c.id);
  const colors = `--top:${hex(t.sky.top)};--horizon:${hex(t.sky.horizon)};--far:${hex(hills)};--near:${hex(t.ground[0])}`;
  return `<li class="campaign-card">
    <button class="campaign-play" data-id="${c.id}" style="${colors}">
      ${image ? `<img class="campaign-image" alt="" src="${image}">` : ''}
      <span class="campaign-name">${c.name}</span>
      <span class="campaign-row"><span class="campaign-state">${p.run ? `Weiter: Loch ${p.run.length + 1}` : p.total ? `${p.total} / Par ${par}` : `Par ${par}`}</span>${goal}</span>
      <span class="campaign-dots" role="img" aria-label="${p.best.filter((b) => b != null).length} von 9 Löchern gespielt">${dots}</span>
    </button>
    ${medal ? `<span class="campaign-medal">${medalIcon(medal)}</span>` : ''}
    ${p.run ? `<button class="campaign-restart" data-restart="${c.id}" aria-label="${c.name} neu starten">Neu</button>` : ''}
  </li>`;
}

/** Karten in die Liste zeichnen. play bekommt die Schläge der schon gespielten Löcher. */
export function renderCampaigns(list: HTMLElement, play: (id: string, run: number[]) => void) {
  list.innerHTML = CAMPAIGNS.map(card).join('');
  list.querySelectorAll<HTMLElement>('[data-id]').forEach((b) => (b.onclick = () => play(b.dataset.id!, campaignProgress(b.dataset.id!).run ?? [])));
  list.querySelectorAll<HTMLElement>('[data-restart]').forEach((b) => (b.onclick = () => play(b.dataset.restart!, [])));
}

export function fillCampaignSelect(select: HTMLSelectElement) {
  select.innerHTML = CAMPAIGNS.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
}
