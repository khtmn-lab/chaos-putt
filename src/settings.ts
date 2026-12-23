// Einstellungen mit Reitern (Ton, Grafik, Steuerung). Erreichbar von der Startseite und aus dem Pausenmenü.
import type { Game } from './game';
import { ambience } from './ambience';
import { music } from './music';
import { sfx } from './sound';
import type { Tips } from './tips';
import { NameTags } from './nametags';
import { initKeySettings } from './keys';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Settings {
  private root = $('settings');
  private onClose: (() => void) | null = null;

  constructor(game: Game, tips: Tips) {
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => this.tab(b.dataset.tab!)));
    this.tab('sound');
    $('settings-back').onclick = () => this.close();

    slider('volume', Math.round(sfx.volume * 100), (v) => sfx.setVolume(v / 100));
    $('volume').onchange = () => sfx.play('pop');
    slider('ambience-volume', Math.round(ambience.volume * 100), (v) => ambience.setVolume(v / 100));
    $('ambience-volume').onchange = () => ambience.preview();
    slider('music-volume', Math.round(music.volume * 100), (v) => music.setVolume(v / 100));
    slider('look-speed', stored('cp-look', 100), (v) => {
      localStorage.setItem('cp-look', String(v));
      game.lookSpeed = v / 100;
    });
    slider('aim-speed', stored('cp-aim', 100), (v) => {
      localStorage.setItem('cp-aim', String(v));
      game.aimSpeed = v / 100;
    });

    slider('ui-size', stored('cp-ui-size', 100), (v) => {
      localStorage.setItem('cp-ui-size', String(v));
      document.documentElement.style.setProperty('--ui', String(v / 100));
      NameTags.size = v / 100;
    });
    initKeySettings($('key-list'), $('keys-reset'));

    slider('plants', stored('cp-plants', 100), (v) => {
      localStorage.setItem('cp-plants', String(v));
      game.setPlants(v / 100);
    });
    choice('light-effects', localStorage.getItem('cp-effects') ?? 'on', (v) => {
      localStorage.setItem('cp-effects', v);
      game.setEffects(v === 'on');
    });
    choice('shadows', localStorage.getItem('cp-shadows') ?? 'on', (v) => {
      localStorage.setItem('cp-shadows', v);
      game.setShadows(v === 'on');
    });
    choice('resolution', localStorage.getItem('cp-resolution') ?? 'high', (v) => {
      localStorage.setItem('cp-resolution', v);
      game.setResolution(v === 'high' ? 1 : 0.65);
    });
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    choice('shake', localStorage.getItem('cp-shake') ?? (calm ? 'off' : 'on'), (v) => {
      localStorage.setItem('cp-shake', v);
      game.shake.enabled = v === 'on';
    });
    choice('tips', tips.enabled ? 'on' : 'off', (v) => tips.setEnabled(v === 'on'));
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }

  open(onClose: () => void) {
    this.onClose = onClose;
    this.root.classList.remove('hidden');
  }

  /** Schließen und dorthin zurück, wo die Einstellungen geöffnet wurden */
  close() {
    const fn = this.onClose;
    this.hide();
    fn?.();
  }

  /** Schließen, ohne zurückzuspringen (die Ansicht wechselt ohnehin) */
  hide() {
    this.onClose = null;
    this.root.classList.add('hidden');
  }

  private tab(name: string) {
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    this.root.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
  }
}

function stored(key: string, fallback: number) {
  return Number(localStorage.getItem(key)) || fallback;
}

/** Schieberegler mit Prozentwert daneben; apply läuft auch einmal beim Start */
function slider(id: string, value: number, apply: (v: number) => void) {
  const input = $<HTMLInputElement>(id);
  const update = () => {
    $(`${id}-value`).textContent = `${input.value}%`;
    apply(Number(input.value));
  };
  input.value = String(value);
  input.oninput = update;
  update();
}

function choice(id: string, value: string, apply: (v: string) => void) {
  const buttons = $(id).querySelectorAll<HTMLElement>('button');
  const pick = (v: string) => {
    buttons.forEach((b) => {
      b.classList.toggle('active', b.dataset.value === v);
      b.setAttribute('aria-pressed', String(b.dataset.value === v));
    });
    apply(v);
  };
  buttons.forEach((b) => (b.onclick = () => pick(b.dataset.value!)));
  pick(value);
}
