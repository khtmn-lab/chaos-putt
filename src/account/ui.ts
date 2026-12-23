// Seiten „Account“ und „Bestenliste“
import './account.css';
import { CAMPAIGNS, COURSES, HARD_CAMPAIGNS, getCourse, isBonusId, isCampaignId } from '../course';
import { campaignProgress } from '../campaign';
import { changePassword, deleteAccount, friendScores, getAccount, onAccount, signIn, signOut, signUp, type FriendScore } from './api';
import { courseBest, hasCourseRecords } from '../editor/records';
import { ensureCourse, loadLocal } from '../editor/store';
import { localBest } from './sync';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
}

interface Hooks {
  /** Name aus „Mein Ball“, als Vorschlag beim Anlegen */
  name: () => string;
  /** Erfolgreich angemeldet oder neu angelegt */
  done: (name: string) => void;
  toast: (msg: string) => void;
}

/** Feste Bahnen, auf denen Ergebnisse vergleichbar sind (keine Party-Modi, keine eigenen Strecken) */
const RANKED = [...CAMPAIGNS, ...HARD_CAMPAIGNS, ...Object.values(COURSES).filter((c) => !c.party && !c.mix)];
/** Die geheimen Löcher zählen auch, stehen aber nicht in der Auswahl der Bestenliste */
export const isRanked = (id: string) => isBonusId(id) || RANKED.some((c) => c.id === id);

/** Bestes Ergebnis pro Loch und wer es hält */
export function records(scores: FriendScore[], holes: number) {
  return Array.from({ length: holes }, (_, i) => {
    const strokes = Math.min(...scores.map((s) => s.best[i] ?? Infinity));
    return Number.isFinite(strokes) ? { strokes, holders: scores.filter((s) => s.best[i] === strokes) } : null;
  });
}

export function initAccount(hooks: Hooks) {
  const form = $<HTMLFormElement>('account-form');
  const name = $<HTMLInputElement>('account-name');
  const password = $<HTMLInputElement>('account-password');
  const submit = $<HTMLButtonElement>('account-submit');
  const error = $('account-error');
  let mode: 'in' | 'new' = 'in';

  const tabs = document.querySelectorAll<HTMLElement>('[data-account-tab]');
  const setMode = (m: 'in' | 'new') => {
    mode = m;
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.accountTab === m)));
    submit.textContent = m === 'in' ? 'Anmelden' : 'Account anlegen';
    password.autocomplete = m === 'in' ? 'current-password' : 'new-password';
    error.textContent = '';
    if (m === 'new' && !name.value) name.value = hooks.name();
  };
  tabs.forEach((b) => (b.onclick = () => setMode(b.dataset.accountTab as 'in' | 'new')));
  setMode('in');

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = '';
    const problem = await (mode === 'in' ? signIn : signUp)(name.value, password.value).catch(() => 'Keine Verbindung');
    submit.disabled = false;
    if (problem) {
      error.textContent = problem;
      return;
    }
    password.value = '';
    hooks.done(getAccount()?.name ?? name.value.trim());
  };

  const leaveManage = () => $('manage').querySelector<HTMLElement>('.back')!.click();
  $('sign-out').onclick = async () => {
    if (await signOut()) leaveManage();
    else hooks.toast('Keine Verbindung');
  };

  /** Formular auf der Seite „Verwalten“: Fehler zeigen oder zurück zur Übersicht */
  const manageForm = (id: string, errorId: string, run: () => Promise<string | null>, success: string) => {
    const f = $<HTMLFormElement>(id);
    const button = f.querySelector<HTMLButtonElement>('button')!;
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      $(errorId).textContent = '';
      const problem = await run().catch(() => 'Keine Verbindung');
      button.disabled = false;
      if (problem) {
        $(errorId).textContent = problem;
        return;
      }
      hooks.toast(success);
      leaveManage();
    };
  };
  const value = (id: string) => $<HTMLInputElement>(id).value;
  manageForm('password-form', 'password-error', () => changePassword(value('password-old'), value('password-new')), 'Passwort geändert');
  manageForm('delete-form', 'delete-error', () => deleteAccount(value('delete-password')), 'Account gelöscht');
  $('delete-open').onclick = () => {
    $('delete-open').hidden = true;
    $('delete-form').hidden = false;
    $('delete-password').focus();
  };
  // Beim Verlassen keine Passwörter stehen lassen
  $('manage').querySelector('.back')!.addEventListener('click', () => {
    for (const id of ['password-form', 'delete-form']) $<HTMLFormElement>(id).reset();
    for (const id of ['password-error', 'delete-error']) $(id).textContent = '';
    $('delete-open').hidden = false;
    $('delete-form').hidden = true;
  });

  const render = () => {
    const account = getAccount();
    // .signed-in und .signed-out zeigen sich danach (account.css)
    document.body.classList.toggle('signed-in', !!account);
    $('manage-name').textContent = $<HTMLInputElement>('password-user').defaultValue = account?.name ?? '';
  };
  onAccount(render);
  render();
}

export class Records {
  private select = $<HTMLSelectElement>('records-course');
  private request = 0;

  constructor() {
    for (const c of RANKED) {
      const o = el('option', '', c.name);
      o.value = c.id;
      this.select.append(o);
    }
    this.select.onchange = () => void this.load();
    onAccount(() => void this.load());
    window.addEventListener('cp-progress', () => void this.load());
  }

  show() {
    this.select.querySelector('optgroup')?.remove();
    void this.load();
  }

  /** Bestenliste einer geteilten Strecke, dazu die eigenen geteilten zur Auswahl */
  async showShared(id: string) {
    const picked = await ensureCourse(id);
    if (!picked) return;
    const own = loadLocal().flatMap((c) => (c.remoteId && !c.party ? [getCourse(`custom:${c.remoteId}`)] : []));
    const group = el('optgroup');
    group.label = 'Strecken';
    for (const c of new Set([picked, ...own].filter(hasCourseRecords))) {
      const o = el('option', '', c.name);
      o.value = c.id;
      group.append(o);
    }
    this.select.querySelector('optgroup')?.remove();
    this.select.append(group);
    this.select.value = id;
    void this.load();
  }

  private async load() {
    if ($('records').classList.contains('hidden')) return;
    const request = ++this.request;
    const id = this.select.value;
    this.render(id, null);
    const scores = await friendScores(id);
    if (request === this.request && scores) this.render(id, scores);
  }

  private render(id: string, scores: FriendScore[] | null) {
    const account = getAccount();
    const course = getCourse(id);
    const progress = isCampaignId(id) ? campaignProgress(id) : { best: id.startsWith('custom:') ? courseBest(id) : localBest(id), total: undefined };
    // Der eigene Stand im Browser ist immer der neueste
    const me: FriendScore = { id: account?.id ?? '', name: account?.name ?? 'Du', best: progress.best, total: progress.total ?? null, open: scores?.find((s) => s.id === account?.id)?.open ?? [] };
    const all = [me, ...(scores ?? []).filter((s) => s.id !== me.id)];

    const body = $('records-rows');
    body.textContent = '';
    const row = (label: string, par: number, mine: number | null | undefined, best: number | null, holders: FriendScore[]) => {
      const tr = el('tr');
      const record = el('td', 'record');
      if (best != null) {
        record.append(el('b', '', String(best)), el('span', holders.includes(me) ? 'mine' : '', holders.map((h) => (h === me ? 'Du' : h.name)).join(', ')));
      }
      tr.append(el('td', '', label), el('td', '', String(par)), el('td', '', mine == null ? '' : String(mine)), record);
      body.append(tr);
      return tr;
    };
    records(all, course.holes.length).forEach((r, i) => {
      const h = course.holes[i];
      const tr = row(`${i + 1}. ${h.name}`, h.par, me.best[i], r?.strokes ?? null, r?.holders ?? []);
      // Freunde sehen das Ergebnis erst, wenn der Server es nachgerechnet hat
      if (me.open.includes(i)) Object.assign(tr.cells[2], { className: 'open', title: 'Wird geprüft' });
    });
    if (isCampaignId(id)) {
      const total = Math.min(...all.map((s) => s.total ?? Infinity));
      const par = course.holes.reduce((a, h) => a + h.par, 0);
      row('Gesamt', par, me.total, Number.isFinite(total) ? total : null, all.filter((s) => s.total === total)).className = 'sum';
    }
  }
}
