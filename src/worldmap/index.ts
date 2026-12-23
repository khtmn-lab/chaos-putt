// Weltkarte der Kampagnen: neun Landschaften, dazwischen wandert der eigene Ball. Darunter die Karte der gewählten Landschaft.
// Bild und Orte kommen aus scripts/worldmap.cjs.
import './worldmap.css';
import { campaignProgress, isHardOpen, MAP_GOAL } from '../campaign';
import { bonusFor, CAMPAIGNS, getCourse, hardId } from '../course';
import { localBest } from '../account/sync';
import { ballIcon, foundBalls } from '../hidden';
import { campaignMedal, campaignPar, medalIcon, medalLimit, MEDAL_NAMES } from '../medals';
import image from './karte.webp';
import places from './orte.json';

interface Hooks {
  play: (id: string, run: number[]) => void;
  practice: (id: string) => void;
  bonus: (id: string) => void;
  /** Bild des eigenen Balls */
  ball: () => string;
}

const IDS = CAMPAIGNS.map((c) => c.id);
/** Breite und Höhe der Karte in Prozentpunkten, damit Kurven nicht verzerrt sind */
const W = 100, H = 66.25;
const POINTS = IDS.map((id) => {
  const [x, y] = (places as Record<string, number[]>)[id.replace('campaign:', '')];
  return [x, (y / 100) * H] as const;
});
/** Wege zwischen zwei Nachbarn, abwechselnd leicht gebogen */
const WAYS = POINTS.slice(1).map(([x2, y2], i) => {
  const [x1, y1] = POINTS[i];
  const bend = i % 2 ? 0.14 : -0.14;
  return `M${x1} ${y1}Q${(x1 + x2) / 2 - (y2 - y1) * bend} ${(y1 + y2) / 2 + (x2 - x1) * bend} ${x2} ${y2}`;
});
/** Hier steht der Ball */
const AT = 'cp-map';

const indexOf = (key: string) => Math.max(0, IDS.indexOf(localStorage.getItem(key) ?? ''));

export class WorldMap {
  private at = indexOf(AT);
  private hard = false;
  private pins: HTMLButtonElement[] = [];
  private ball!: HTMLImageElement;
  private ways: SVGPathElement[] = [];
  private card: HTMLElement;
  private frame = 0;

  constructor(private root: HTMLElement, private hooks: Hooks) {
    root.innerHTML = `<div class="world">
        <img class="world-image" alt="" src="${image}">
        <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${WAYS.map((d) => `<path d="${d}"/>`).join('')}</svg>
        <img class="world-ball" alt="">
      </div>
      <div class="world-card"></div>`;
    this.card = root.querySelector('.world-card')!;
    this.ball = root.querySelector('.world-ball')!;
    this.ways = [...root.querySelectorAll('path')];
    const world = root.querySelector('.world')!;
    CAMPAIGNS.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'world-pin';
      b.style.left = `${POINTS[i][0]}%`;
      b.style.top = `${(POINTS[i][1] / H) * 100}%`;
      b.onclick = () => this.select(i);
      world.insertBefore(b, this.ball);
      this.pins.push(b);
    });
  }

  show(hard: boolean) {
    this.hard = hard;
    this.ball.src = this.hooks.ball();
    this.drawPins();
    this.moveBall(...POINTS[this.at]);
    const goal = localStorage.getItem(MAP_GOAL);
    if (goal) {
      localStorage.removeItem(MAP_GOAL);
      this.select(Math.max(0, IDS.indexOf(goal)));
    } else this.select(this.at);
  }

  private id(i: number) {
    return this.hard ? hardId(IDS[i]) : IDS[i];
  }

  private locked(i: number) {
    return this.hard && !isHardOpen(this.id(i));
  }

  private drawPins() {
    this.pins.forEach((b, i) => {
      const medal = campaignMedal(this.id(i));
      const locked = this.locked(i);
      b.classList.toggle('locked', locked);
      b.innerHTML = `<span class="world-name">${CAMPAIGNS[i].name}</span><span class="world-dot">${medal ? medalIcon(medal) : i + 1}</span>`;
      b.setAttribute('aria-label', `${CAMPAIGNS[i].name}${locked ? ', gesperrt' : medal ? `, ${MEDAL_NAMES[medal]}` : ''}`);
    });
  }

  private select(i: number) {
    const from = this.at;
    this.at = i;
    try {
      localStorage.setItem(AT, IDS[i]);
    } catch {
      // Speicher voll oder gesperrt: dann startet der Ball beim nächsten Mal woanders
    }
    this.pins.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    this.renderCard();
    this.walk(from, i);
  }

  /** Ball rollt den Weg entlang bis zur gewählten Landschaft */
  private walk(from: number, to: number) {
    cancelAnimationFrame(this.frame);
    const dir = Math.sign(to - from);
    if (!dir || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.moveBall(...POINTS[to]);
    const steps = Math.abs(to - from);
    const time = 450 + steps * 250;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / time));
      const along = (k * k * (3 - 2 * k)) * steps;
      const n = Math.min(steps - 1, Math.floor(along));
      const f = along - n;
      const way = this.ways[dir > 0 ? from + n : from - n - 1];
      const p = way.getPointAtLength(way.getTotalLength() * (dir > 0 ? f : 1 - f));
      this.moveBall(p.x, p.y, along * dir * 400);
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private moveBall(x: number, y: number, turn = 0) {
    this.ball.style.left = `${x}%`;
    this.ball.style.top = `${(y / H) * 100}%`;
    this.ball.style.rotate = `${turn}deg`;
  }

  private renderCard() {
    const id = this.id(this.at);
    const c = getCourse(id);
    const name = `<h3>${CAMPAIGNS[this.at].name}</h3>`;
    if (this.locked(this.at)) {
      this.card.innerHTML = `<div class="world-info">${name}<span class="world-facts"><span>${medalIcon(3, 'Nötig:')}Gold nötig</span></span></div>`;
      return;
    }
    const p = campaignProgress(id);
    const medal = campaignMedal(id);
    const next = medal < 3 ? ((medal + 1) as 1 | 2 | 3) : null;
    const found = foundBalls(id).length;
    const facts = [
      `<span>${p.total ? `${p.total} / ` : ''}Par ${campaignPar(c)}</span>`,
      next ? `<span>${medalIcon(next, `${MEDAL_NAMES[next]} ab`)}${medalLimit(c, next)}</span>` : '',
      this.hard ? '' : `<span>${ballIcon(found > 0, 'Gefundene Golfbälle:')}${found}/9</span>`,
    ];
    const dots = c.holes.map((h, i) => `<i class="${p.best[i] == null ? '' : p.best[i]! <= h.par ? 'gold' : 'done'}"></i>`).join('');
    const secret = bonusFor(id);
    const best = localBest(secret.id)[0];
    const buttons: [string, string, () => void][] = [
      [p.run ? `Weiter: Loch ${p.run.length + 1}` : 'Spielen', 'btn-primary', () => this.hooks.play(id, p.run ?? [])],
      ...(p.run ? [['Neu', '', () => this.hooks.play(id, [])] as [string, string, () => void]] : []),
      ...(p.best.some((b) => b != null) ? [['Üben', '', () => this.hooks.practice(id)] as [string, string, () => void]] : []),
      ...(found === 9 && !this.hard ? [[`Geheimes Loch${best ? ` · ${best}` : ''}`, 'secret', () => this.hooks.bonus(secret.id)] as [string, string, () => void]] : []),
    ];
    this.card.innerHTML = `<div class="world-info">${name}<span class="world-facts">${facts.join('')}</span>
        <span class="world-dots" role="img" aria-label="${p.best.filter((b) => b != null).length} von 9 Löchern gespielt">${dots}</span></div>
      <div class="world-actions"></div>`;
    this.card.querySelector('.world-actions')!.append(
      ...buttons.map(([text, cls, run]) => {
        const b = document.createElement('button');
        b.className = `btn ${cls}`;
        b.textContent = text;
        b.onclick = run;
        return b;
      }),
    );
  }
}
