// Seite „Statistik“ mit den Reitern Zahlen und Erfolge, dazu die Meldung bei einem neuen Erfolg.
import './stats.css';
import { ACHIEVEMENTS, achievementCount, type Achievement } from './achievements';
import { THEMES } from './scenery';
import { loadStats } from './stats';
import type { StatsSave } from './stats-data';
import { fearHole } from './fear-hole';
import { getCourse } from './course';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: number, digits = 0) => v.toLocaleString('de-DE', { maximumFractionDigits: digits });
const meters = (v: number) => (v >= 1000 ? `${num(v / 1000, 1)} km` : `${num(v, 1)} m`);

function favourite(s: StatsSave) {
  const best = THEMES.filter((t) => s.themes[t.id]).sort((a, b) => s.themes[b.id] - s.themes[a.id])[0];
  return best?.name ?? '–';
}

const TILES: [label: string, value: (s: StatsSave) => string][] = [
  ['Holes in One', (s) => num(s.n.aces ?? 0)],
  ['Längster Schlag', (s) => (s.max.longest ? meters(s.max.longest) : '–')],
  ['Runden', (s) => num(s.n.rounds ?? 0)],
  ['Siege', (s) => num(s.n.wins ?? 0)],
  ['Löcher', (s) => num(s.n.holes ?? 0)],
  ['Unter Par', (s) => (s.n.holes ? `${num(((s.n.under ?? 0) / s.n.holes) * 100)} %` : '–')],
  ['Gerollt', (s) => (s.n.distance ? meters(s.n.distance) : '–')],
  ['Lieblingslandschaft', favourite],
];

function el(tag: string, className = '', text = '') {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
}

const STAR = '<svg class="ach-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5-5.8-3.2-5.8 3.2 1.3-6.5L2.6 9.4l6.6-.8z"/></svg>';

function card(a: Achievement, s: StatsSave) {
  const done = !!s.done[a.id];
  const li = el('li', done ? 'ach done' : 'ach');
  li.innerHTML = STAR;
  if (a.secret && !done) {
    li.append(el('b', '', '???'));
    li.setAttribute('aria-label', 'Geheimer Erfolg');
    return li;
  }
  const body = el('div');
  body.append(el('b', '', a.name), el('span', '', a.text));
  if (!done && a.goal > 1) {
    const at = Math.min(a.value(s), a.goal);
    const bar = el('div', 'ach-bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `${num(at)} von ${num(a.goal)}`);
    const fill = el('i');
    fill.style.width = `${(at / a.goal) * 100}%`;
    bar.append(fill);
    body.append(bar);
  }
  if (done) li.setAttribute('aria-label', `${a.name}, erreicht: ${a.text}`);
  li.append(body);
  return li;
}

export class StatsPage {
  private root = $('stats');

  /** play = ein Loch üben */
  constructor(private play: (course: string, hole: number) => void) {
    this.root.querySelectorAll<HTMLElement>('[data-stats-tab]').forEach((b) => (b.onclick = () => this.tab(b.dataset.statsTab!)));
    this.tab('numbers');
    window.addEventListener('cp-progress', () => this.root.classList.contains('hidden') || this.show());
  }

  show(tab?: string) {
    const s = loadStats();
    if (tab) this.tab(tab);
    $('stat-tiles').replaceChildren(
      ...TILES.map(([label, value]) => {
        const d = el('div', 'stat-tile');
        d.append(el('dt', '', label), el('dd', '', value(s)));
        return d;
      }),
      ...this.fearTile(s),
    );
    $('ach-count').textContent = `${achievementCount(s)}/${ACHIEVEMENTS.length}`;
    // Erreichte zuerst, sonst feste Reihenfolge
    const sorted = [...ACHIEVEMENTS].sort((a, b) => Number(!!s.done[b.id]) - Number(!!s.done[a.id]));
    $('ach-list').replaceChildren(...sorted.map((a) => card(a, s)));
  }

  /** Angstloch mit Knopf zum Üben */
  private fearTile(s: StatsSave): HTMLElement[] {
    const fear = fearHole(s);
    if (!fear) return [];
    const course = getCourse(fear.course);
    const h = course.holes[fear.hole];
    const d = el('div', 'stat-tile fear');
    const button = el('button', 'btn', 'Üben');
    button.onclick = () => this.play(fear.course, fear.hole);
    const value = el('dd', '', h.name);
    value.append(el('small', '', `${course.name} ${fear.hole + 1} · Ø ${num(fear.average, 1)} · Par ${h.par}`), button);
    d.append(el('dt', '', 'Angstloch'), value);
    return [d];
  }

  private tab(name: string) {
    this.root.querySelectorAll<HTMLElement>('[data-stats-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.statsTab === name)));
    $('stat-tiles').hidden = name !== 'numbers';
    $('ach-list').hidden = name === 'numbers';
  }
}

/** Kleine Meldungen unten links, eine nach der anderen */
const queue: { title: string; name: string }[] = [];
let showing = false;

export function announce(title: string, name: string) {
  queue.push({ title, name });
  if (!showing) next();
}

function next() {
  const item = queue.shift();
  const box = $('news');
  showing = !!item;
  if (!item) return;
  box.innerHTML = STAR;
  const text = el('div');
  text.append(el('small', '', item.title), el('b', '', item.name));
  box.append(text);
  box.classList.add('show');
  setTimeout(() => {
    box.classList.remove('show');
    setTimeout(next, 350);
  }, 3000);
}
