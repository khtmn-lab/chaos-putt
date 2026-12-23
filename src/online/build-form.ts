// Lobby-Einstellungen für die Bau-Phase im Chaos-Modus: Bauzeit und welche Gegenstände es gibt.
import { HIDDEN_ITEMS, ITEMS, MIN_ITEMS } from '../course/items';
import type { ItemType } from '../course/types';
import type { LobbyMeta } from '../net';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TYPES = (Object.keys(ITEMS) as ItemType[]).filter((t) => !HIDDEN_ITEMS.includes(t));

export class BuildForm {
  private off = new Set<ItemType>();
  private chips = new Map<ItemType, HTMLButtonElement>();

  constructor() {
    for (const t of TYPES) {
      const b = document.createElement('button');
      b.className = 'item-chip';
      b.textContent = ITEMS[t].name;
      b.onclick = () => this.toggle(t);
      $('item-chips').append(b);
      this.chips.set(t, b);
    }
    $('items-all').onclick = () => this.set([]);
    this.render();
  }

  set(off: ItemType[] = []) {
    this.off = new Set(off.filter((t) => TYPES.includes(t)));
    this.render();
  }

  /** Nur Abweichungen vom Üblichen, damit die Lobby-Daten klein bleiben */
  get value(): Pick<LobbyMeta, 'off'> {
    return { off: this.off.size ? [...this.off] : undefined };
  }

  private toggle(t: ItemType) {
    if (this.off.has(t)) this.off.delete(t);
    // Es müssen genug für eine Auswahl übrig bleiben
    else if (TYPES.length - this.off.size > MIN_ITEMS) this.off.add(t);
    this.render();
  }

  private render() {
    for (const [t, b] of this.chips) b.setAttribute('aria-pressed', String(!this.off.has(t)));
    $('items-count').textContent = `${TYPES.length - this.off.size}/${TYPES.length}`;
    $('items-all').hidden = !this.off.size;
  }
}
