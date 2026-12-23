// Mehrere selbst gestaltete Bälle. Der gerade bearbeitete steht zusätzlich in cp-own (wie früher der einzige).
import { DEFAULT_OWN, isOwn, ownId, PATTERNS, type OwnId } from '../own-ball';

export const OWNS_KEY = 'cp-owns';
export const MAX_OWN = 6;

/** Zuletzt gestalteter Ball, auch wenn gerade ein anderes Design gewählt ist */
export function storedOwn(): OwnId {
  const id = localStorage.getItem('cp-own');
  return isOwn(id) ? id : ownId(DEFAULT_OWN);
}

let slot = 0;

function save(list: OwnId[]) {
  localStorage.setItem(OWNS_KEY, JSON.stringify(list));
  localStorage.setItem('cp-own', list[slot]);
}

export function ownBalls(): OwnId[] {
  let list: OwnId[] = [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(OWNS_KEY) ?? '[]');
    if (Array.isArray(raw)) list = raw.filter((x): x is OwnId => typeof x === 'string' && isOwn(x)).slice(0, MAX_OWN);
  } catch {
    // kaputter Eintrag: nur der aktuelle Ball bleibt
  }
  const now = storedOwn();
  // Zwei Bälle dürfen gleich aussehen, darum zählt der Platz und nicht das Aussehen
  if (list[slot] !== now) slot = list.indexOf(now);
  if (slot < 0) {
    slot = list.length < MAX_OWN ? list.length : 0;
    list[slot] = now;
  }
  return list;
}

export function activeOwn(): number {
  ownBalls();
  return slot;
}

/** Den gerade bearbeiteten Ball ändern */
export function changeOwn(id: OwnId) {
  const list = ownBalls();
  list[slot] = id;
  save(list);
}

export function selectOwn(index: number): OwnId {
  const list = ownBalls();
  slot = index;
  save(list);
  return list[index];
}

export function addOwn(color: string): OwnId {
  const list = ownBalls();
  slot = list.push(ownId({ pattern: PATTERNS[(list.length * 3) % PATTERNS.length].id, color, text: '' })) - 1;
  save(list);
  return list[slot];
}

/** Den bearbeiteten Ball löschen, der letzte bleibt */
export function removeOwn(): OwnId {
  const list = ownBalls();
  if (list.length > 1) list.splice(slot, 1);
  slot = Math.max(0, slot - 1);
  save(list);
  return list[slot];
}
