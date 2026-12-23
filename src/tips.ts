// Tipps im Spiel: erscheinen nur in der passenden Situation und verschwinden, sobald man es ein paarmal gemacht hat.

import { keyLabel } from './keys';

/** Situation, in der ein Tipp helfen kann */
export type TipState = 'aim' | 'charge' | 'banana' | 'brake' | 'freecam' | 'watch' | 'build' | null;
/** Was man schon kann (Anzahl der Male) */
export type Skill = 'shot' | 'look' | 'charge' | 'board' | 'place' | 'peek' | 'read';

const ENOUGH: Record<Skill, number> = { shot: 3, look: 1, charge: 3, board: 1, place: 3, peek: 1, read: 1 };
/** So lange tut jemand nichts, bis der Tipp zum Schlagen wiederkommt (ms) */
const STUCK = 20000;

const isTouch = () => matchMedia('(pointer: coarse)').matches;

export class Tips {
  enabled = localStorage.getItem('cp-tips') !== 'off';
  private done: Partial<Record<Skill, number>> = {};
  private state: TipState = null;
  private since = 0;

  constructor(private el: HTMLElement) {
    try {
      this.done = JSON.parse(localStorage.getItem('cp-tips-done') ?? '{}');
    } catch {
      /* kaputter Eintrag: von vorn */
    }
  }

  /** Einschalten zeigt alle Tipps wieder von vorn */
  setEnabled(on: boolean) {
    if (on && !this.enabled) {
      this.done = {};
      localStorage.removeItem('cp-tips-done');
    }
    this.enabled = on;
    localStorage.setItem('cp-tips', on ? 'on' : 'off');
  }

  learn(skill: Skill) {
    if (this.knows(skill)) return;
    this.done[skill] = (this.done[skill] ?? 0) + 1;
    localStorage.setItem('cp-tips-done', JSON.stringify(this.done));
  }

  /** lesson = Hinweis des Einstiegslochs statt des üblichen Tipps, auch bei ausgeschalteten Tipps */
  update(state: TipState, lesson = '') {
    if (state !== this.state) {
      this.state = state;
      this.since = performance.now();
    }
    const text = lesson || (this.enabled ? this.text(state) : '');
    this.el.hidden = !text;
    if (text && this.el.textContent !== text) this.el.textContent = text;
  }

  knows(skill: Skill) {
    return (this.done[skill] ?? 0) >= ENOUGH[skill];
  }

  private text(state: TipState): string {
    const touch = isTouch();
    switch (state) {
      case 'aim':
        if (!this.knows('shot') || performance.now() - this.since > STUCK) return touch ? 'Ball antippen und nach unten ziehen' : 'Linke Maustaste halten und nach unten ziehen';
        if (!this.knows('look')) return touch ? 'Wischen: umschauen' : 'Rechte Maustaste: umschauen';
        if (!touch && !this.knows('peek')) return `${keyLabel('v')} halten: Loch zeigen`;
        if (!touch && !this.knows('read')) return `${keyLabel('g')} halten: Grün lesen`;
        return '';
      case 'charge':
        if (this.knows('charge')) return '';
        return touch ? 'Loslassen: schlagen' : 'Loslassen: schlagen · Rechtsklick: abbrechen';
      case 'banana':
        return touch ? 'Ball antippen: Bananenschale ablegen' : `${keyLabel('f')}: Bananenschale ablegen`;
      case 'brake':
        return touch ? 'Ball antippen: stoppen' : `${keyLabel('f')}: Ball stoppen`;
      case 'freecam':
        return `${['w', 'a', 's', 'd'].map(keyLabel).join(' ')}: fliegen · ${keyLabel('c')}: beenden`;
      case 'watch':
        return touch || this.knows('board') ? '' : `${keyLabel('tab')}: Punkte`;
      case 'build':
        if (this.knows('place')) return '';
        return touch ? 'Tippen: abstellen' : `Klick: abstellen · ${keyLabel('q')}/${keyLabel('e')}: drehen`;
      default:
        return '';
    }
  }
}
