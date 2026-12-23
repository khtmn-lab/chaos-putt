import { dotBg } from './dots';
import { spread } from './spread';

export interface Runner {
  id: string;
  name: string;
  color: string;
  me: boolean;
  /** Meter bis zum Loch, 0 = eingelocht */
  left: number;
}

/** Mindestabstand der Namen in Pixeln */
const ROW = 22;

/** Fortschrittsleiste für lange Strecken: unten Start, oben das Loch, dazwischen alle Bälle */
export class ProgressBar {
  private rail: HTMLElement;
  private info: HTMLElement;
  private fill: HTMLElement;
  private box: HTMLElement;
  private rows = new Map<string, { dot: HTMLElement; label: HTMLElement }>();

  constructor(private root: HTMLElement) {
    root.innerHTML = '<div class="pg-info"></div><div class="pg-rail"><div class="pg-fill"></div><div class="pg-box" hidden>?</div><div class="pg-flag"></div></div>';
    this.info = root.querySelector('.pg-info')!;
    this.rail = root.querySelector('.pg-rail')!;
    this.box = root.querySelector('.pg-box')!;
    this.fill = root.querySelector('.pg-fill')!;
  }

  hide() {
    this.root.hidden = true;
  }

  /** box = Meter bis zum Loch ab der nächsten Überraschungskiste, null = keine mehr vor mir */
  update(runners: Runner[], length: number, box: number | null = null) {
    this.root.hidden = false;
    const h = this.rail.clientHeight;
    const at = (r: Runner) => Math.max(0, Math.min(1, 1 - r.left / length)) * h;
    this.box.hidden = box === null;
    if (box !== null) this.box.style.bottom = `${Math.max(0, Math.min(1, 1 - box / length)) * h}px`;
    const sorted = [...runners].sort((a, b) => b.left - a.left);
    const ys = spread(sorted.map(at), ROW, 0, h);
    const best = Math.min(...runners.map((r) => r.left));
    // vorne liegt nur, wer wirklich vor jemand anderem ist
    const lead = runners.some((r) => r.left > best + 0.5);
    sorted.forEach((r, i) => {
      const row = this.row(r.id);
      row.dot.style.background = dotBg(r.color);
      row.dot.style.bottom = `${at(r)}px`;
      row.dot.classList.toggle('me', r.me);
      row.label.style.bottom = `${ys[i]}px`;
      row.label.textContent = r.me ? 'Du' : r.name;
      row.label.classList.toggle('lead', lead && r.left <= best + 0.5);
      row.label.hidden = runners.length === 1;
    });
    for (const [id, row] of this.rows) {
      if (runners.some((r) => r.id === id)) continue;
      row.dot.remove();
      row.label.remove();
      this.rows.delete(id);
    }
    const mine = runners.find((r) => r.me);
    this.fill.style.height = `${mine ? at(mine) : 0}px`;
    this.info.textContent = !mine ? '' : mine.left <= 0 ? 'Fertig' : `Noch ${Math.ceil(mine.left)} m`;
  }

  private row(id: string) {
    let row = this.rows.get(id);
    if (!row) {
      const dot = document.createElement('div');
      const label = document.createElement('div');
      dot.className = 'pg-dot';
      label.className = 'pg-label';
      this.rail.append(dot, label);
      row = { dot, label };
      this.rows.set(id, row);
    }
    return row;
  }
}
