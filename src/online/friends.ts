// Freunde online: zeigt angemeldeten Spielern, welche Freunde gerade da sind, und lädt sie in die Lobby ein.
import { getAccount, onAccount } from '../account/api';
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
  toast: (msg: string) => void;
}

const EVERY = 15000;
const MAX_SHOWN = 12;

export class FriendsOnline {
  private friends: Friend[] = [];
  /** An wen gerade eine Einladung in diesen Raum raus ist */
  private invited = new Set<string>();
  private seenInvites = new Set<string>();
  private timer = 0;
  /** Die Datenbank kennt die Funktion noch nicht */
  private missing = false;

  constructor(private h: Hooks) {
    onAccount(() => void this.refresh());
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.refresh());
    void this.refresh();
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
    this.friends = (Array.isArray(data?.friends) ? data.friends : []).slice(0, MAX_SHOWN).map((f: Record<string, unknown>) => ({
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
    this.fill('lobby-friends', this.friends.filter((f) => !room?.accounts.includes(f.id)), (f) => {
      const b = this.button(this.invited.has(f.id) ? 'Eingeladen' : 'Einladen', async () => {
        b.disabled = true;
        const { data, error } = await supabase!.rpc('invite_friend', { p_id: f.id, p_code: this.h.room()?.code });
        if (error || !data) this.h.toast('Einladung hat nicht geklappt');
        else this.invited.add(f.id);
        this.render();
      });
      b.disabled = this.invited.has(f.id);
      return b;
    });
    this.fill('play-friends', this.friends, (f) => {
      const { code } = f;
      return code ? this.button(f.playing ? 'Zuschauen' : 'Beitreten', () => this.h.join(code)) : null;
    });
  }

  private button(text: string, run: () => void) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = text;
    b.onclick = run;
    return b;
  }

  private fill(id: string, friends: Friend[], action: (f: Friend) => HTMLElement | null) {
    const box = document.getElementById(id)!;
    box.hidden = !friends.length;
    box.querySelector('ul')!.replaceChildren(
      ...friends.map((f) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = f.name;
        li.append(name);
        if (f.playing) {
          const state = document.createElement('small');
          state.textContent = 'spielt';
          li.append(state);
        }
        const b = action(f);
        if (b) li.append(b);
        return li;
      }),
    );
  }
}
