// Rangabzeichen, die Karte auf der Account-Seite und die Punkte am Rundenende.
import './profile.css';
import { announce } from '../stats-ui';
import { localSave, percent, points, rankAt, RANKS, type Save } from './standing';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: number) => v.toLocaleString('de-DE');

/** Wappen mit der Nummer des Rangs. Die Farbe wechselt alle drei Ränge */
export function rankBadge(level: number): string {
  const tier = ['wood', 'bronze', 'silver', 'gold'][Math.floor(level / 3)];
  return `<svg class="rank-badge ${tier}" viewBox="0 0 32 36" role="img" aria-label="Rang ${level + 1}: ${RANKS[level][0]}">
    <path class="rim" d="M16 1 30 5v14c0 8-6 13-14 16C8 32 2 27 2 19V5z"/><path class="face" d="M16 4.4 27 7.5V19c0 6.4-4.6 10.3-11 12.9C9.6 29.3 5 25.4 5 19V7.5z"/>
    <text x="16" y="23.5" text-anchor="middle">${level + 1}</text>
  </svg>`;
}

export const ring = (value: number) =>
  `<svg class="ring" viewBox="0 0 48 48" role="img" aria-label="${value} % geschafft"><circle cx="24" cy="24" r="20"/><circle class="part" cx="24" cy="24" r="20" pathLength="100" stroke-dasharray="${value} 100"/><text x="24" y="28.5" text-anchor="middle">${value}%</text></svg>`;

/** Rang, Balken zum nächsten Rang und Prozent */
export function rankCard(s: Save): string {
  const p = points(s);
  const r = rankAt(p);
  return `${rankBadge(r.level)}<div class="rank-text"><b>${r.name}</b>
    <div class="rank-bar"><i style="width:${r.progress * 100}%"></i></div>
    <small>${r.next === null ? num(p) : `${num(p)} / ${num(r.next)}`}</small></div>${ring(percent(s))}`;
}

export const myRank = () => rankAt(points(localSave())).level;

export class RankView {
  private before = 0;

  constructor() {
    window.addEventListener('cp-progress', () => this.render());
    this.render();
  }

  render() {
    $('rank-card').innerHTML = rankCard(localSave());
  }

  /** Runde beginnt */
  begin() {
    this.before = points(localSave());
  }

  /** Runde fertig und gespeichert: Punkte zeigen, neuen Rang melden */
  end(played: boolean) {
    const now = points(localSave());
    const gain = now - this.before;
    const box = $('rank-gain');
    box.hidden = !played || gain <= 0;
    this.render();
    if (box.hidden) return;
    const from = rankAt(this.before);
    const to = rankAt(now);
    const up = to.level > from.level;
    box.innerHTML = `${rankBadge(to.level)}<div class="rank-text"><b>${to.name}</b><div class="rank-bar"><i style="width:${(up ? 0 : from.progress) * 100}%"></i></div></div><strong>+${num(gain)}</strong>`;
    setTimeout(() => (box.querySelector<HTMLElement>('i')!.style.width = `${to.progress * 100}%`), 400);
    if (up) announce('Neuer Rang', to.name);
  }
}
