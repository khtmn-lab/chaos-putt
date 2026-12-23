// Einstellungen mit Reitern (Ton, Grafik, Steuerung). Erreichbar von der Startseite und aus dem Pausenmenü.
import type { Game } from './game';
import { ambience } from './ambience';
import { music } from './music';
import { sfx } from './sound';
import type { Tips } from './tips';
import { NameTags } from './nametags';
import { initKeySettings, reloadKeys } from './keys';
import { progressChanged, SETTINGS } from './account/sync';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Settings {
  private root = $('settings');
  private onClose: (() => void) | null = null;

  constructor(game: Game, tips: Tips) {
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => this.tab(b.dataset.tab!)));
    this.tab('sound');
    $('settings-back').onclick = () => this.close();

    slider('volume', () => percent('cp-volume', sfx.volume), (v) => sfx.setVolume(v / 100));
    $('volume').onchange = () => sfx.play('pop');
    slider('ambience-volume', () => percent('cp-ambience', ambience.volume), (v) => ambience.setVolume(v / 100));
    $('ambience-volume').onchange = () => ambience.preview();
    slider('music-volume', () => percent('cp-music', music.volume), (v) => music.setVolume(v / 100));
    slider('look-speed', () => stored('cp-look', 100), (v) => {
      localStorage.setItem('cp-look', String(v));
      game.lookSpeed = v / 100;
    });
    slider('aim-speed', () => stored('cp-aim', 100), (v) => {
      localStorage.setItem('cp-aim', String(v));
      game.aimSpeed = v / 100;
    });

    slider('ui-size', () => stored('cp-ui-size', 100), (v) => {
      localStorage.setItem('cp-ui-size', String(v));
      document.documentElement.style.setProperty('--ui', String(v / 100));
      NameTags.size = v / 100;
    });
    initKeySettings($('key-list'), $('keys-reset'));

    slider('plants', () => stored('cp-plants', 100), (v) => {
      localStorage.setItem('cp-plants', String(v));
      game.setPlants(v / 100);
    });
    choice('light-effects', () => localStorage.getItem('cp-effects') ?? 'on', (v) => {
      localStorage.setItem('cp-effects', v);
      game.setEffects(v === 'on');
    });
    choice('shadows', () => localStorage.getItem('cp-shadows') ?? 'on', (v) => {
      localStorage.setItem('cp-shadows', v);
      game.setShadows(v === 'on');
    });
    choice('resolution', () => localStorage.getItem('cp-resolution') ?? 'high', (v) => {
      localStorage.setItem('cp-resolution', v);
      game.setResolution(v === 'high' ? 1 : 0.65);
    });
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    choice('shake', () => localStorage.getItem('cp-shake') ?? (calm ? 'off' : 'on'), (v) => {
      localStorage.setItem('cp-shake', v);
      game.shake.enabled = v === 'on';
    });
    choice('tips', () => (localStorage.getItem('cp-tips') === 'off' ? 'off' : 'on'), (v) => tips.setEnabled(v === 'on'));
    reload.push(reloadKeys);
    this.syncAccount();
  }

  /** Einstellungen gehören zum Account: Änderungen hochladen, Geladenes übernehmen */
  private syncAccount() {
    const state = () => SETTINGS.map((k) => localStorage.getItem(k)).join('|');
    let last = state();
    const check = () =>
      setTimeout(() => {
        if (state() === last) return;
        last = state();
        progressChanged();
      });
    for (const type of ['input', 'click', 'keydown']) this.root.addEventListener(type, check);
    // Beim Zuweisen einer Taste hält keys.ts den Druck an, er kommt hier nie an
    window.addEventListener('keyup', () => this.isOpen && check());
    window.addEventListener('cp-progress', () => {
      const muted = sfx.muted;
      for (const fn of reload) fn();
      sfx.setMuted(muted);
      last = state();
    });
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

/** Liest jede Einstellung neu aus dem Speicher */
const reload: (() => void)[] = [];

function percent(key: string, fallback: number) {
  const v = localStorage.getItem(key);
  return Math.round((v === null ? fallback : Number(v) || 0) * 100);
}

function stored(key: string, fallback: number) {
  return Number(localStorage.getItem(key)) || fallback;
}

/** Schieberegler mit Prozentwert daneben; apply läuft auch einmal beim Start */
function slider(id: string, read: () => number, apply: (v: number) => void) {
  const input = $<HTMLInputElement>(id);
  const update = () => {
    $(`${id}-value`).textContent = `${input.value}%`;
    apply(Number(input.value));
  };
  const load = () => {
    input.value = String(read());
    update();
  };
  input.oninput = update;
  reload.push(load);
  load();
}

function choice(id: string, read: () => string, apply: (v: string) => void) {
  const buttons = $(id).querySelectorAll<HTMLElement>('button');
  const pick = (v: string) => {
    buttons.forEach((b) => {
      b.classList.toggle('active', b.dataset.value === v);
      b.setAttribute('aria-pressed', String(b.dataset.value === v));
    });
    apply(v);
  };
  buttons.forEach((b) => (b.onclick = () => pick(b.dataset.value!)));
  const load = () => pick(read());
  reload.push(load);
  load();
}
