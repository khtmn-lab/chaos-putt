// Namensschild über dem Ball: Farbe, Rahmen und Titel. Titel kommen aus erreichten Erfolgen.
import './nameplate.css';
import { ACHIEVEMENTS } from '../achievements';
import { progressChanged } from '../account/sync';
import { loadStats } from '../stats';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Zum Rahmen gehört eine CSS-Klasse „frame-<id>“ in nameplate.css. Ids werden gespeichert, nie ändern */
const FRAMES = [
  { id: 'none', name: 'Ohne' },
  { id: 'line', name: 'Linie' },
  { id: 'double', name: 'Doppelt' },
  { id: 'dashed', name: 'Naht' },
  { id: 'glow', name: 'Leuchten' },
  { id: 'fill', name: 'Gefüllt' },
  { id: 'wood', name: 'Holz' },
];
const COLORS = ['#ffffff', '#ffd23f', '#ff8c42', '#ff7d95', '#d9a3ff', '#7cc4ff', '#3de0d0', '#8df0a8'];

/** Was die anderen vom Namensschild eines Spielers wissen */
export interface Plate {
  /** Id eines Erfolgs */
  title?: string;
  /** <rahmen>:<farbe ohne #> */
  tag?: string;
}

function parse(tag: string | undefined) {
  const m = /^([a-z]{1,10}):([0-9a-f]{6})$/.exec(tag ?? '');
  return { frame: FRAMES.find((f) => f.id === m?.[1])?.id ?? 'none', color: m ? `#${m[2]}` : COLORS[0] };
}

/** Name des Titels, '' = keiner (oder aus einer neueren Fassung) */
export const titleName = (id: string | undefined) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? '';

/** '-' steht für „keiner“, damit auch das Ablegen im Account ankommt */
const NONE = '-';

export function storedPlate(): Required<Plate> {
  const title = localStorage.getItem('cp-title') ?? NONE;
  return { title: loadStats().done[title] ? title : NONE, tag: localStorage.getItem('cp-tag') ?? `none:${COLORS[0].slice(1)}` };
}

/** Rahmen und Farbe auf ein Schild anwenden */
export function dressTag(el: HTMLElement, tag: string | undefined) {
  if (el.dataset.tag === (tag ?? '')) return;
  el.dataset.tag = tag ?? '';
  const { frame, color } = parse(tag);
  for (const f of FRAMES) el.classList.toggle(`frame-${f.id}`, f.id === frame);
  el.style.setProperty('--plate', color);
}

export class PlatePage {
  /** changed: das eigene Schild den anderen schicken */
  constructor(private name: () => string, private changed: (p: Plate) => void) {
    window.addEventListener('cp-progress', () => {
      changed(storedPlate());
      if (!$('plate').classList.contains('hidden')) this.render();
    });
  }

  private set(key: string, value: string) {
    localStorage.setItem(key, value);
    progressChanged();
    this.changed(storedPlate());
    this.render();
  }

  render() {
    const { title, tag } = storedPlate();
    const { frame, color } = parse(tag);
    const view = $('plate-view');
    dressTag(view, tag);
    view.querySelector('.plate-name')!.textContent = this.name();
    view.querySelector('.plate-title')!.textContent = titleName(title);

    const button = (className: string, text: string, active: boolean, pick: () => void) => {
      const b = document.createElement('button');
      b.className = `${className}${active ? ' active' : ''}`;
      b.textContent = text;
      b.setAttribute('aria-pressed', String(active));
      b.onclick = pick;
      return b;
    };
    $('plate-colors').replaceChildren(
      ...COLORS.map((c) => {
        const b = button('swatch', '', c === color, () => this.set('cp-tag', `${frame}:${c.slice(1)}`));
        b.style.background = c;
        b.setAttribute('aria-label', `Farbe ${c}`);
        return b;
      }),
    );
    $('plate-frames').replaceChildren(
      ...FRAMES.map((f) => {
        const b = button('plate-frame', '', f.id === frame, () => this.set('cp-tag', `${f.id}:${color.slice(1)}`));
        const sample = document.createElement('span');
        sample.className = 'nametag';
        sample.textContent = f.name;
        dressTag(sample, `${f.id}:${color.slice(1)}`);
        b.append(sample);
        return b;
      }),
    );
    const done = loadStats().done;
    $('plate-titles').replaceChildren(
      button('plate-pick', 'Ohne', title === NONE, () => this.set('cp-title', NONE)),
      ...ACHIEVEMENTS.filter((a) => done[a.id]).map((a) => button('plate-pick', a.name, a.id === title, () => this.set('cp-title', a.id))),
    );
  }
}
