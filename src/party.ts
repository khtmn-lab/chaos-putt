// Anzeigen für den Chaos-Modus: Meldungen, wer wen erwischt hat, und der Zwischenstand nach jeder Runde.

import { dotBg } from './dots';

export interface PartyPlayer {
  id: string;
  name: string;
  color: string;
}

function tag(p: PartyPlayer) {
  const el = document.createElement('span');
  el.className = 'who';
  const dot = document.createElement('i');
  dot.className = 'dot';
  dot.style.background = dotBg(p.color);
  el.append(dot, p.name);
  return el;
}

/** Kurze Meldungen links oben, die nach ein paar Sekunden verschwinden */
export class Feed {
  constructor(private root: HTMLElement) {}

  trap(owner: PartyPlayer, victim: PartyPlayer, item: string) {
    // Mine getroffen und dadurch im Aus: eine Meldung genügt
    const key = `${owner.id}/${victim.id}/${item}`;
    if ([...this.root.children].some((el) => (el as HTMLElement).dataset.key === key)) return;
    const line = document.createElement('div');
    line.dataset.key = key;
    line.append(tag(owner), 'erwischt', tag(victim));
    const what = document.createElement('small');
    what.textContent = item;
    line.append(what);
    this.root.append(line);
    while (this.root.children.length > 4) this.root.firstElementChild!.remove();
    setTimeout(() => line.remove(), 6000);
  }

  clear() {
    this.root.replaceChildren();
  }
}

export interface Rank {
  id: string;
  total: number;
  /** Platz, bei Gleichstand derselbe */
  place: number;
}

/** Wenigste Schläge zuerst, bei Gleichstand gleicher Platz */
export function rank(totals: { id: string; total: number }[]): Rank[] {
  const list = [...totals].sort((a, b) => a.total - b.total);
  return list.map((p) => ({ ...p, place: 1 + list.filter((o) => o.total < p.total).length }));
}

const ROW = 34;

/** Tabelle zu Beginn der Bau-Phase: wer steigt auf, wer rutscht ab */
export class Standings {
  private before: Rank[] = [];
  private now: Rank[] = [];

  constructor(private root: HTMLElement) {}

  /** Neue Partie */
  reset() {
    this.before = [];
    this.now = [];
    this.hide();
  }

  hide() {
    this.root.hidden = true;
  }

  /** Nach einer Runde zeigen: der bisherige Stand wird zum Vergleich */
  show(players: PartyPlayer[], totals: { id: string; total: number }[]) {
    this.before = this.now;
    this.root.hidden = false;
    this.update(players, totals);
  }

  /** Verspätete Punkte nachtragen, der Vergleichsstand bleibt */
  update(players: PartyPlayer[], totals: { id: string; total: number }[]) {
    if (this.root.hidden) return;
    const next = rank(totals);
    if (this.root.childElementCount && JSON.stringify(next) === JSON.stringify(this.now)) return;
    this.now = next;
    const rows = next.map((r, i) => {
      const p = players.find((x) => x.id === r.id)!;
      const oldIndex = this.before.findIndex((b) => b.id === r.id);
      const moved = oldIndex < 0 ? 0 : this.before[oldIndex].place - r.place;
      const row = document.createElement('div');
      row.className = 'st-row';
      // Zeile gleitet vom alten auf den neuen Platz
      row.style.setProperty('--from', `${(oldIndex < 0 ? 0 : oldIndex - i) * ROW}px`);
      const place = document.createElement('b');
      place.textContent = String(r.place);
      const total = document.createElement('b');
      total.textContent = String(r.total);
      const move = document.createElement('span');
      move.className = `st-move${moved > 0 ? ' up' : moved < 0 ? ' down' : ''}`;
      if (moved) {
        move.textContent = String(Math.abs(moved));
        move.setAttribute('aria-label', `${Math.abs(moved)} ${moved > 0 ? 'hoch' : 'runter'}`);
      }
      row.append(place, tag(p), move, total);
      return row;
    });
    this.root.replaceChildren(...rows);
  }
}
