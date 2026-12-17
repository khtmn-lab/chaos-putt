// Seite "Strecken": eigene Strecken (lokal) und von anderen geteilte Strecken (online).
import { onlineAvailable } from '../net';
import { customId, newCourse, type CustomCourse } from './format';
import { deleteLocal, fetchRemote, listRemote, loadLocal, saveLocal, unpublish, type RemoteCourse } from './store';

export interface BrowserHooks {
  back: () => void;
  edit: (c: CustomCourse) => void;
  solo: (courseId: string) => void;
  lobby: (courseId: string) => void;
  author: () => string;
  toast: (msg: string) => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const holesText = (n: number) => `${n} ${n === 1 ? 'Bahn' : 'Bahnen'}`;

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

  constructor(
    private root: HTMLElement,
    private hooks: BrowserHooks,
  ) {}

  async show(linked?: string) {
    if (linked) this.linked = linked;
    this.confirmDelete = null;
    this.render();
    if (!onlineAvailable) return;
    this.loading = true;
    this.error = '';
    this.render();
    try {
      this.remote = await remoteCourses(true);
    } catch (e) {
      this.error = (e as Error).message;
    }
    this.loading = false;
    this.render();
  }

  private render() {
    const mine = loadLocal();
    const mineIds = new Set(mine.map((c) => c.remoteId).filter(Boolean));
    let others = this.remote.filter((r) => !mineIds.has(r.id));
    if (this.linked) others = [...others.filter((r) => r.id === this.linked), ...others.filter((r) => r.id !== this.linked)];

    const mineHtml = mine.length
      ? mine
          .map((c) => {
            const state = c.remoteId ? (c.dirty ? 'online geteilt, Änderungen noch nicht hochgeladen' : 'online geteilt') : 'nur auf diesem Gerät';
            const del = this.confirmDelete === c.id;
            return `<li class="lobby-item course-item">
              <div class="info"><div class="title">${esc(c.name)}</div><div class="meta">${holesText(c.holes.length)}${c.party ? ` &middot; Party ${c.party} Runden` : ''} &middot; ${state}</div></div>
              <div class="course-actions">
                <button class="btn btn-primary" data-act="edit" data-id="${c.id}">Bearbeiten</button>
                <button class="btn" data-act="solo" data-v="${esc(customId(c))}">Solo</button>
                <button class="btn online-only" data-act="lobby" data-v="${esc(customId(c))}" ${c.remoteId ? '' : 'disabled title="Erst im Editor online teilen"'}>Mit Freunden</button>
                <button class="btn ${del ? 'btn-danger' : ''}" data-act="delete" data-id="${c.id}">${del ? 'Wirklich löschen?' : 'Löschen'}</button>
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
            <button class="btn" data-act="copy" data-id="${r.id}">Kopie bearbeiten</button>
          </div></li>`,
      )
      .join('');

    this.root.innerHTML = `
      <div class="sheet-head">
        <button class="back" data-act="back" aria-label="Zurück">&larr;</button>
        <h2>Strecken</h2>
        <button class="btn btn-primary head-action" data-act="new">Neue Strecke bauen</button>
      </div>
      <div class="course-section">
        <span class="field-label">Meine Strecken</span>
        ${mine.length ? `<ul class="lobby-list">${mineHtml}</ul>` : '<p class="note">Noch nichts gebaut. Mit „Neue Strecke bauen“ geht es los.</p>'}
      </div>
      ${
        onlineAvailable
          ? `<div class="course-section">
        <span class="field-label">Von anderen geteilt</span>
        ${this.loading ? '<p class="note">Lade …</p>' : this.error ? '<p class="error">Geteilte Strecken konnten gerade nicht geladen werden.</p>' : others.length ? `<ul class="lobby-list">${othersHtml}</ul>` : '<p class="note">Noch keine geteilten Strecken.</p>'}
      </div>`
          : ''
      }`;
    this.root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => this.act(el.dataset.act!, el.dataset.id, el.dataset.v)));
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
