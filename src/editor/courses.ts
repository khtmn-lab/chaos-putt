// Seite "Strecken": eigene Strecken (lokal) und von anderen geteilte Strecken (online).
import { onlineAvailable } from '../net';
import { THEMES } from '../scenery';
import { customId, newCourse, type CustomCourse } from './format';
import { deleteLocal, fetchRemote, listRemote, loadLocal, saveLocal, unpublish, type CourseFilter, type RemoteCourse } from './store';

export interface BrowserHooks {
  back: () => void;
  edit: (c: CustomCourse) => void;
  solo: (courseId: string) => void;
  lobby: (courseId: string) => void;
  records: (courseId: string) => void;
  author: () => string;
  toast: (msg: string) => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const holesText = (n: number) => `${n} ${n === 1 ? 'Bahn' : 'Bahnen'}`;

/** Auswahl für die Anzahl der Bahnen */
const SIZES: Record<string, [number, number]> = { '1 Bahn': [1, 1], '2 bis 4 Bahnen': [2, 4], '5 bis 8 Bahnen': [5, 8], '9 Bahnen': [9, 9] };

let remoteCache: RemoteCourse[] = [];
let remoteLoaded = 0;

/** Online geteilte Strecken (kurz zwischengespeichert) */
export async function remoteCourses(force = false): Promise<RemoteCourse[]> {
  if (!onlineAvailable) return [];
  if (!force && Date.now() - remoteLoaded < 30000) return remoteCache;
  remoteCache = await listRemote();
  remoteLoaded = Date.now();
  return remoteCache;
}

/**
 * Auswahl für "Eigene Strecke" in Lobby erstellen / Solo füllen.
 * onlineOnly: nur Strecken, die Freunde laden können.
 */
export async function fillCourseSelect(select: HTMLSelectElement, onlineOnly: boolean, preselect?: string) {
  const prev = preselect ?? select.value;
  // Eigene sofort zeigen, geteilte kommen dazu, sobald sie geladen sind
  fillOptions(select, onlineOnly, prev, remoteCache);
  try {
    fillOptions(select, onlineOnly, prev, await remoteCourses());
  } catch {
    /* offline: nur eigene */
  }
}

function fillOptions(select: HTMLSelectElement, onlineOnly: boolean, prev: string, remote: RemoteCourse[]) {
  const mine = loadLocal().filter((c) => !onlineOnly || c.remoteId);
  const mineIds = new Set(mine.map((c) => c.remoteId));
  const opt = (v: string, label: string) => `<option value="${esc(v)}">${esc(label)}</option>`;
  const parts: string[] = [];
  if (mine.length) parts.push(`<optgroup label="Meine Strecken">${mine.map((c) => opt(customId(c), `${c.name} (${holesText(c.holes.length)})`)).join('')}</optgroup>`);
  const others = remote.filter((r) => !mineIds.has(r.id));
  if (others.length) parts.push(`<optgroup label="Von anderen">${others.map((r) => opt(`custom:${r.id}`, `${r.name} von ${r.author} (${holesText(r.holes)})`)).join('')}</optgroup>`);
  select.innerHTML = parts.join('') || `<option value="">${onlineOnly ? 'Noch keine geteilte Strecke' : 'Noch keine Strecke gebaut'}</option>`;
  if (prev && [...select.options].some((o) => o.value === prev)) select.value = prev;
}

export class CourseBrowser {
  private remote: RemoteCourse[] = [];
  private loading = false;
  private error = '';
  private confirmDelete: string | null = null;
  /** Per Link geöffnete Strecke, steht oben */
  private linked: string | null = null;
  private filter: CourseFilter = { name: '', theme: '', holes: null };
  /** Nur die Antwort auf die letzte Anfrage zählt */
  private request = 0;
  private typing = 0;
  private list: HTMLElement;

  constructor(
    private root: HTMLElement,
    private hooks: BrowserHooks,
  ) {
    const options = (all: string, list: [string, string][]) => [['', all], ...list].map(([v, name]) => `<option value="${esc(v)}">${esc(name)}</option>`).join('');
    root.innerHTML = `
      <div class="sheet-head">
        <button class="back" data-act="back" aria-label="Zurück">&larr;</button>
        <h2>Strecken</h2>
        <button class="btn btn-primary head-action" data-act="new">Neue Strecke</button>
      </div>
      <div class="course-filter">
        <input type="search" data-filter="name" maxlength="32" placeholder="Name suchen" aria-label="Name suchen" />
        <select class="mode-select" data-filter="theme" aria-label="Landschaft">${options('Alle Landschaften', THEMES.map((t) => [t.id, t.name]))}</select>
        <select class="mode-select" data-filter="holes" aria-label="Anzahl der Bahnen">${options('Alle Längen', Object.keys(SIZES).map((k) => [k, k]))}</select>
      </div>
      <div class="course-lists"></div>`;
    this.list = root.querySelector('.course-lists')!;
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (el) void this.act(el.dataset.act!, el.dataset.id, el.dataset.v);
    });
    root.querySelector('.course-filter')!.addEventListener('input', () => this.readFilter());
  }

  private readFilter() {
    const value = (id: string) => this.root.querySelector<HTMLInputElement>(`[data-filter="${id}"]`)!.value;
    this.filter = { name: value('name').trim(), theme: value('theme'), holes: SIZES[value('holes')] ?? null };
    this.render();
    // erst suchen, wenn kurz nichts mehr getippt wird
    clearTimeout(this.typing);
    this.typing = window.setTimeout(() => void this.load(), 300);
  }

  private get filtered() {
    return !!(this.filter.name || this.filter.theme || this.filter.holes);
  }

  private matches(c: CustomCourse) {
    const { name, theme, holes } = this.filter;
    return c.name.toLowerCase().includes(name.toLowerCase()) && (!theme || c.theme === theme) && (!holes || (c.holes.length >= holes[0] && c.holes.length <= holes[1]));
  }

  async show(linked?: string) {
    if (linked) this.linked = linked;
    this.confirmDelete = null;
    await this.load();
  }

  private async load() {
    const request = ++this.request;
    this.loading = onlineAvailable;
    this.error = '';
    this.render();
    if (!onlineAvailable) return;
    try {
      const found = this.filtered ? await listRemote(this.filter) : await remoteCourses(true);
      if (request === this.request) this.remote = found;
    } catch (e) {
      if (request === this.request) this.error = (e as Error).message;
    }
    if (request !== this.request) return;
    this.loading = false;
    this.render();
  }

  private render() {
    const own = loadLocal();
    const mine = own.filter((c) => this.matches(c));
    const none = this.filtered ? 'Nichts gefunden' : 'Noch keine';
    const mineIds = new Set(own.map((c) => c.remoteId).filter(Boolean));
    let others = this.remote.filter((r) => !mineIds.has(r.id));
    if (this.linked) others = [...others.filter((r) => r.id === this.linked), ...others.filter((r) => r.id !== this.linked)];

    const mineHtml = mine.length
      ? mine
          .map((c) => {
            const state = c.remoteId ? (c.dirty ? 'geteilt, geändert' : 'geteilt') : 'nicht geteilt';
            const del = this.confirmDelete === c.id;
            return `<li class="lobby-item course-item">
              <div class="info"><div class="title">${esc(c.name)}</div><div class="meta">${holesText(c.holes.length)}${c.party ? ` &middot; Party ${c.party} Runden` : ''} &middot; ${state}</div></div>
              <div class="course-actions">
                <button class="btn btn-primary" data-act="edit" data-id="${esc(c.id)}">Bearbeiten</button>
                <button class="btn" data-act="solo" data-v="${esc(customId(c))}">Solo</button>
                <button class="btn online-only" data-act="lobby" data-v="${esc(customId(c))}" ${c.remoteId ? '' : 'disabled title="Erst im Editor online teilen"'}>Mit Freunden</button>
                ${c.remoteId && !c.party ? `<button class="btn" data-act="records" data-v="${esc(customId(c))}">Rekorde</button>` : ''}
                <button class="btn ${del ? 'btn-danger' : ''}" data-act="delete" data-id="${esc(c.id)}">${del ? 'Wirklich löschen?' : 'Löschen'}</button>
              </div></li>`;
          })
          .join('')
      : '';

    const othersHtml = others
      .map(
        (r) => `<li class="lobby-item course-item${r.id === this.linked ? ' linked' : ''}">
          <div class="info"><div class="title">${esc(r.name)}</div><div class="meta">von ${esc(r.author)} &middot; ${holesText(r.holes)} &middot; ${r.plays}x gespielt</div></div>
          <div class="course-actions">
            <button class="btn btn-primary" data-act="solo" data-v="custom:${r.id}">Solo</button>
            <button class="btn" data-act="lobby" data-v="custom:${r.id}">Mit Freunden</button>
            ${r.party ? '' : `<button class="btn" data-act="records" data-v="custom:${r.id}">Rekorde</button>`}
            <button class="btn" data-act="copy" data-id="${r.id}">Kopieren</button>
          </div></li>`,
      )
      .join('');

    this.list.innerHTML = `
      <div class="course-section">
        <span class="field-label">Meine Strecken</span>
        ${mine.length ? `<ul class="lobby-list">${mineHtml}</ul>` : `<p class="note">${none}</p>`}
      </div>
      ${
        onlineAvailable
          ? `<div class="course-section">
        <span class="field-label">Von anderen</span>
        ${this.loading ? '<p class="note">Lade …</p>' : this.error ? '<p class="error">Laden fehlgeschlagen</p>' : others.length ? `<ul class="lobby-list">${othersHtml}</ul>` : `<p class="note">${none}</p>`}
      </div>`
          : ''
      }`;
  }

  private async act(a: string, id?: string, v?: string) {
    switch (a) {
      case 'back':
        this.hooks.back();
        return;
      case 'new': {
        const c = newCourse(this.hooks.author());
        saveLocal(c);
        this.hooks.edit(c);
        return;
      }
      case 'edit': {
        const c = loadLocal().find((x) => x.id === id);
        if (c) this.hooks.edit(c);
        return;
      }
      case 'solo':
        if (v) this.hooks.solo(v);
        return;
      case 'lobby':
        if (v) this.hooks.lobby(v);
        return;
      case 'records':
        if (v) this.hooks.records(v);
        return;
      case 'delete': {
        if (this.confirmDelete !== id) {
          this.confirmDelete = id ?? null;
          this.render();
          return;
        }
        const c = loadLocal().find((x) => x.id === id);
        if (c?.remoteId) {
          try {
            await unpublish(c);
          } catch (e) {
            this.hooks.toast(`Online-Kopie bleibt: ${(e as Error).message}`);
          }
        }
        if (id) deleteLocal(id);
        this.confirmDelete = null;
        remoteLoaded = 0;
        this.show();
        return;
      }
      case 'copy': {
        if (!id) return;
        try {
          const src = await fetchRemote(id);
          const c = { ...src, id: crypto.randomUUID(), name: `${src.name} (Kopie)`.slice(0, 32), author: this.hooks.author().slice(0, 16) || src.author, remoteId: undefined, editKey: undefined, dirty: false };
          saveLocal(c);
          this.hooks.edit(c);
        } catch (e) {
          this.hooks.toast((e as Error).message);
        }
        return;
      }
    }
  }
}
