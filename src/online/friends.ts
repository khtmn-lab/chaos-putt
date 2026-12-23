// Freunde: Seite „Freunde“ mit allen Freunden, wer davon gerade da ist, und Einladungen in die Lobby.
import { addFriend, getAccount, listFriends, onAccount, removeFriend, type Account } from '../account/api';
import { supabase } from '../net';
import { cleanText, isRoomCode } from '../validate';
import { dismiss, notify } from './notice';

interface Friend {
  id: string;
  name: string;
  /** Code seiner öffentlichen Lobby */
  code: string | null;
  playing: boolean;
}

interface Hooks {
  /** Eigener Raum, null = in keinem */
  room: () => { code: string; isPublic: boolean; playing: boolean; accounts: (string | undefined)[] } | null;
  join: (code: string) => void;
  /** Profil eines Freundes öffnen */
  profile: (f: { id: string; name: string }) => void;
  toast: (msg: string) => void;
}

const EVERY = 15000;
const MAX_SHOWN = 12;

export class FriendsOnline {
  /** Wer gerade da ist */
  private friends: Friend[] = [];
  /** Alle Freunde, null = noch nicht geladen */
  private all: Account[] | null = null;
  /** Freund, bei dem schon einmal auf × gedrückt wurde */
  private removing: string | null = null;
  /** An wen gerade eine Einladung in diesen Raum raus ist */
  private invited = new Set<string>();
  private seenInvites = new Set<string>();
  private timer = 0;
  /** Die Datenbank kennt die Funktion noch nicht */
  private missing = false;

  constructor(private h: Hooks) {
    onAccount(() => {
      this.all = null;
      void this.refresh();
      if (this.isOpen()) this.show();
    });
    const form = document.getElementById('friend-form') as HTMLFormElement;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('friend-name') as HTMLInputElement;
      if (!input.value.trim()) return;
      const problem = await addFriend(input.value);
      if (problem) return this.h.toast(problem);
      input.value = '';
      this.show();
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.refresh());
    void this.refresh();
  }

  private isOpen() {
    return !document.getElementById('friends')!.classList.contains('hidden');
  }

  /** Seite „Freunde“ geöffnet oder Liste geändert */
  show() {
    this.removing = null;
    this.render();
    void this.refresh();
    void this.loadAll();
  }

  private async loadAll() {
    const id = getAccount()?.id;
    const all = await listFriends();
    if (!all || getAccount()?.id !== id) return;
    this.all = all;
    this.render();
  }

  async refresh() {
    clearTimeout(this.timer);
    const account = getAccount();
    if (!supabase || !account || this.missing) {
      this.friends = [];
      this.render();
      return;
    }
    this.timer = window.setTimeout(() => void this.refresh(), EVERY);
    const room = this.h.room();
    const { data, error } = await supabase.rpc('friends_online', { p_code: room?.isPublic ? room.code : null, p_playing: !!room?.playing });
    if (getAccount()?.id !== account.id) return;
    if (error) {
      this.missing = error.code === 'PGRST202';
      this.friends = [];
      this.render();
      return;
    }
    this.friends = (Array.isArray(data?.friends) ? data.friends : []).map((f: Record<string, unknown>) => ({
      id: String(f.id),
      name: cleanText(f.name, 16, 'Freund'),
      code: isRoomCode(f.code) ? f.code : null,
      playing: f.playing === true,
    }));
    for (const i of Array.isArray(data?.invites) ? data.invites : []) this.showInvite(i);
    this.render();
  }

  private showInvite(i: Record<string, unknown>) {
    const key = `${i.name}|${i.code}|${i.at}`;
    if (!isRoomCode(i.code) || this.seenInvites.has(key)) return;
    this.seenInvites.add(key);
    const code = i.code;
    if (this.h.room()?.code === code) return;
    const name = cleanText(i.name, 16, 'Ein Freund');
    notify({ key: `invite-${name}`, text: `${name} lädt dich ein`, action: 'Beitreten', run: () => this.h.join(code) });
    setTimeout(() => dismiss(`invite-${name}`), 180_000);
  }

  /** Neuer Raum: alte Einladungen zählen nicht mehr */
  roomChanged() {
    this.invited.clear();
    void this.refresh();
  }

  render() {
    const room = this.h.room();
    const invitable = this.friends.filter((f) => !room?.accounts.includes(f.id)).slice(0, MAX_SHOWN);
    document.getElementById('lobby-friends')!.hidden = !invitable.length;
    this.fill(document.querySelector('#lobby-friends ul')!, invitable, (f) => {
      const b = this.button(this.invited.has(f.id) ? 'Eingeladen' : 'Einladen', async () => {
        b.disabled = true;
        const { data, error } = await supabase!.rpc('invite_friend', { p_id: f.id, p_code: this.h.room()?.code });
        if (error || !data) this.h.toast('Einladung hat nicht geklappt');
        else this.invited.add(f.id);
        this.render();
      });
      b.disabled = this.invited.has(f.id);
      return [b];
    });
    this.renderPage();
  }

  private renderPage() {
    const count = document.getElementById('friends-count')!;
    count.hidden = !this.friends.length;
    count.textContent = String(this.friends.length);
    count.setAttribute('aria-label', `${this.friends.length} online`);

    const online = new Set(this.friends.map((f) => f.id));
    const offline = (this.all ?? []).filter((f) => !online.has(f.id)).map((f) => ({ ...f, code: null, playing: false }));
    document.getElementById('friend-empty')!.hidden = !this.all || !!(this.friends.length + offline.length);
    const list = document.getElementById('friend-list')!;
    this.fill(list, [...this.friends, ...offline], (f) => {
      const { code } = f;
      const x = this.button(this.removing === f.id ? 'Entfernen?' : '×', () => void this.remove(f));
      x.className = this.removing === f.id ? 'kick sure' : 'kick';
      x.setAttribute('aria-label', `${f.name} entfernen`);
      return code ? [this.button(f.playing ? 'Zuschauen' : 'Beitreten', () => this.h.join(code)), x] : [x];
    });
    [...list.children].forEach((li, i) => li.classList.add(i < this.friends.length ? 'on' : 'off'));
  }

  /** Erst beim zweiten Druck wirklich entfernen */
  private async remove(f: Account) {
    if (this.removing !== f.id) {
      this.removing = f.id;
      return this.render();
    }
    this.removing = null;
    if (!(await removeFriend(f.id))) {
      this.h.toast('Keine Verbindung');
      return this.render();
    }
    this.friends = this.friends.filter((x) => x.id !== f.id);
    this.all = this.all?.filter((x) => x.id !== f.id) ?? null;
    this.show();
  }

  private button(text: string, run: () => void) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = text;
    b.onclick = run;
    return b;
  }

  private fill(list: Element, friends: Friend[], actions: (f: Friend) => HTMLElement[]) {
    list.replaceChildren(
      ...friends.map((f) => {
        const li = document.createElement('li');
        const page = list.id === 'friend-list';
        const name = document.createElement(page ? 'button' : 'span');
        name.className = 'friend-name';
        name.textContent = f.name;
        if (page) name.onclick = () => this.h.profile(f);
        li.append(name);
        if (f.playing) {
          const state = document.createElement('small');
          state.textContent = 'spielt';
          li.append(state);
        }
        li.append(...actions(f));
        return li;
      }),
    );
  }
}
