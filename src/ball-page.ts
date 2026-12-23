// Auswahl auf „Mein Ball“, die über Farbe und Design hinausgeht: eigenes Design, Schweif, Einloch-Effekt und -Ton.
import './ball-page.css';
import { achievementCount } from './achievements';
import { CUP_EFFECTS, cupImage, TRAILS, trailImage, type BallStyle } from './ball-effects';
import { CLUBS, clubImage, clubOf } from './clubs';
import { CUP_TONES, previewTone } from './cup-sounds';
import { cleanLetters, isOwn, ownId, parseOwn, PATTERNS, type OwnBall, type OwnId } from './own-ball';
import { changeOwn, ownBalls, removeOwn, storedOwn } from './profile/own-list';
import { localSave } from './profile/standing';
import { skinPreview } from './skins';
import { loadStats } from './stats';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function trailOpen(id: string): boolean {
  const t = TRAILS.find((x) => x.id === id);
  return !t || (t.needs <= achievementCount(loadStats()) && (!t.balls || t.balls <= localSave().found));
}

/** Gewählter Stil; ein (nicht mehr) freier Schweif fällt auf den Standard zurück */
export function storedStyle(): BallStyle {
  const trail = localStorage.getItem('cp-trail') ?? TRAILS[0].id;
  return { trail: trailOpen(trail) ? trail : TRAILS[0].id, cup: localStorage.getItem('cp-cup') ?? CUP_EFFECTS[0].id, club: clubOf(localStorage.getItem('cp-club')).id, tone: localStorage.getItem('cp-tone') ?? CUP_TONES[0].id };
}

interface Hooks {
  color: () => string;
  skin: () => string;
  colors: string[];
  /** Eigenes Design geändert und gewählt */
  own: (id: OwnId) => void;
  /** Schweif, Effekt oder Schläger geändert */
  style: () => void;
  toast: (msg: string) => void;
}

function tile(image: string, name: string, active: boolean, locked: string | null, pick: () => void) {
  const b = document.createElement('button');
  b.className = `style-tile${active ? ' active' : ''}${locked ? ' locked' : ''}`;
  b.setAttribute('aria-pressed', String(active));
  const img = document.createElement('img');
  img.alt = '';
  img.src = image;
  const text = document.createElement('small');
  text.textContent = locked ?? name;
  b.title = name;
  b.append(img, text);
  b.onclick = pick;
  return b;
}

export class BallPage {
  constructor(private hooks: Hooks) {
    const input = $<HTMLInputElement>('own-text');
    input.oninput = () => {
      input.value = cleanLetters(input.value);
      this.change({ text: input.value });
    };
    $('own-delete').onclick = () => hooks.own(removeOwn());
  }

  private change(part: Partial<OwnBall>) {
    const id = ownId({ ...parseOwn(storedOwn())!, ...part });
    changeOwn(id);
    this.hooks.own(id);
  }

  render() {
    const { hooks } = this;
    const own = parseOwn(storedOwn())!;
    $('own').hidden = !isOwn(hooks.skin());
    $('own-delete').hidden = ownBalls().length < 2;
    const text = $<HTMLInputElement>('own-text');
    if (text.value !== own.text) text.value = own.text;

    $('own-patterns').replaceChildren(
      ...PATTERNS.map((p) => {
        const b = tile(skinPreview(ownId({ ...own, pattern: p.id, text: '' }), hooks.color()), p.name, p.id === own.pattern, null, () => this.change({ pattern: p.id }));
        b.classList.add('round');
        return b;
      }),
    );
    $('own-colors').replaceChildren(
      ...hooks.colors.map((c) => {
        const b = document.createElement('button');
        b.className = `swatch${c === own.color ? ' active' : ''}`;
        b.style.background = c;
        b.setAttribute('aria-label', `Zweite Farbe ${c}`);
        b.onclick = () => this.change({ color: c });
        return b;
      }),
    );

    const style = storedStyle();
    const set = (key: string, value: string) => {
      localStorage.setItem(key, value);
      hooks.style();
    };
    const count = achievementCount(loadStats());
    const { found } = localSave();
    $('trails').replaceChildren(
      ...TRAILS.map((t) => {
        const [have, need, what] = t.balls ? [found, t.balls, 'Golfbälle'] : [count, t.needs, 'Erfolge'];
        const hint = have < need ? `${need} ${what}` : null;
        return tile(trailImage(t, hooks.color()), t.name, t.id === style.trail, hint, () => (hint ? hooks.toast(`${t.name}: ${have}/${need} ${what}`) : set('cp-trail', t.id)));
      }),
    );
    $('clubs').replaceChildren(...CLUBS.map((c) => tile(clubImage(c), c.name, c.id === style.club, null, () => set('cp-club', c.id))));
    $('cup-effects').replaceChildren(...CUP_EFFECTS.map((c) => tile(cupImage(c.id), c.name, c.id === style.cup, null, () => set('cp-cup', c.id))));
    $('cup-tones').replaceChildren(
      ...CUP_TONES.map((c) =>
        tile(c.image, c.name, c.id === style.tone, null, () => {
          previewTone(c.id);
          set('cp-tone', c.id);
        }),
      ),
    );
  }
}
