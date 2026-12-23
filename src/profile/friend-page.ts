// Profil eines Freundes: Rang, Ball, Medaillen, beste Schläge. Die Daten kommen aus der Datenbank-Funktion friend_profile.
import { friendProfile } from '../account/api';
import { ACHIEVEMENTS } from '../achievements';
import { CAMPAIGNS } from '../course';
import { MEDAL_NAMES, medalIcon } from '../medals';
import { getSkin, skinPreview } from '../skins';
import { cleanColor } from '../validate';
import { dressTag, titleName } from './nameplate';
import { rankCard } from './rank-ui';
import { doneCount, localSave, medalIn, readSave, type Save } from './standing';
import type { Room } from './trophies';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const meters = (v: number | undefined) => (v ? `${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} m` : '–');

function el(tag: string, className: string, text = '') {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
}

export class FriendPage {
  private request = 0;
  /** Sein Pokalzimmer, sobald das Profil geladen ist */
  room: Room | null = null;

  async show(friend: { id: string; name: string }) {
    const request = ++this.request;
    this.room = null;
    $('friend-title').textContent = friend.name;
    $('friend-body').hidden = true;
    $('friend-note').hidden = false;
    $('friend-note').textContent = 'Lädt …';
    const data = await friendProfile(friend.id);
    if (request !== this.request) return;
    if (!data) {
      $('friend-note').textContent = 'Profil nicht verfügbar';
      return;
    }
    $('friend-note').hidden = true;
    $('friend-body').hidden = false;
    this.render(friend.name, data);
  }

  private render(name: string, data: Record<string, unknown>) {
    const text = (key: string) => (typeof data[key] === 'string' ? (data[key] as string) : undefined);
    const save = readSave(data);
    const color = cleanColor(text('cp-color'));
    const skin = getSkin(text('cp-skin')).id;
    const plate = $('friend-plate');
    $<HTMLImageElement>('friend-ball').src = skinPreview(skin, color, 192);
    dressTag(plate, text('cp-tag'));
    plate.querySelector('.plate-name')!.textContent = name;
    plate.querySelector('.plate-title')!.textContent = titleName(text('cp-title'));
    $('friend-rank').innerHTML = rankCard(save);

    const { n, max } = save.stats;
    $('friend-shots').replaceChildren(
      ...[
        ['Längster Schlag', meters(max.longest)],
        ['Weitester Putt', meters(max.sunkFrom)],
        ['Holes in One', String(Math.floor(n.aces ?? 0))],
        ['Erfolge', `${doneCount(save)}/${ACHIEVEMENTS.length}`],
      ].map(([label, value]) => {
        const d = el('div', 'stat-tile');
        d.append(el('dt', '', label), el('dd', '', value));
        return d;
      }),
    );
    $('friend-medals').replaceChildren(...this.medals(save));
    const own = data['cp-owns'];
    this.room = { save, color, skin, balls: [skin, ...(Array.isArray(own) ? own.filter((x): x is string => typeof x === 'string').map((x) => getSkin(x).id) : [])] };
  }

  /** Pro Kampagne Medaille und bestes Ergebnis, das eigene daneben */
  private medals(save: Save) {
    const mine = localSave();
    return CAMPAIGNS.map((c) => {
      const li = el('li', '');
      const medal = medalIn(save, c);
      li.innerHTML = medalIcon(medal, MEDAL_NAMES[medal]);
      const his = save.totals[c.id];
      const my = mine.totals[c.id];
      li.append(el('span', '', c.name), el('b', his && (!my || his < my) ? 'ahead' : '', his ? String(his) : '–'), el('small', '', my ? `Du ${my}` : ''));
      return li;
    });
  }
}
