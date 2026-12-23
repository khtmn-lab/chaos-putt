// Merkt sich, wer dieser Browser in welchem Raum ist. Nach Neuladen oder Absturz kommt man damit als derselbe
// Spieler zurück, statt als Fremder neu beizutreten.
import type { LobbyMeta } from '../net';
import type { Snapshot } from './snapshot';

export interface SavedRoom {
  code: string;
  joinedAt: number;
  /** Letzter bekannter Stand der Lobby, falls nach dem Neuladen niemand mehr da ist */
  lobby?: LobbyMeta;
  game?: Snapshot;
  /** Eigener Ball: letzte Ruheposition im laufenden Loch */
  ball?: { seed: number; hole: number; p: [number, number, number]; strokes: number };
}

interface Saved {
  id: string;
  at: number;
  room?: SavedRoom;
}

const KEY = 'cp-session';
const MAX_AGE = 3 * 60 * 60 * 1000;

function read(store: Storage): Saved | null {
  try {
    const s = JSON.parse(store.getItem(KEY) ?? 'null');
    return s && typeof s.id === 'string' && /^[0-9a-f-]{36}$/i.test(s.id) && Date.now() - s.at < MAX_AGE ? s : null;
  } catch {
    return null;
  }
}

/** Kennung für diesen Tab belegen. false = ein anderer offener Tab spielt schon damit */
function claim(id: string): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`cp-player-${id}`, { ifAvailable: true }, (lock) => {
        resolve(!!lock);
        // Sperre halten, bis der Tab zugeht
        return lock ? new Promise<void>(() => {}) : undefined;
      })
      .catch(() => resolve(true));
  });
}

async function open(): Promise<Saved> {
  // Erst dieser Tab (Neuladen), dann der Browser (Tab geschlossen und Link neu geöffnet)
  const mine = read(sessionStorage);
  // Beim Neuladen gibt die alte Seite ihre Sperre manchmal einen Moment später frei
  for (let i = 0; mine && i < 10; i++) {
    if (await claim(mine.id)) return mine;
    await new Promise((r) => setTimeout(r, 80));
  }
  const last = read(localStorage);
  if (last && last.id !== mine?.id && (await claim(last.id))) return last;
  const fresh = { id: crypto.randomUUID(), at: Date.now() };
  await claim(fresh.id);
  return fresh;
}

const saved = await open();

/** Eigene Spieler-Kennung */
export const myId = saved.id;

export function savedRoom(code: string): SavedRoom | undefined {
  return saved.room?.code === code && Date.now() - saved.at < MAX_AGE ? saved.room : undefined;
}

/** Zeitpunkt der letzten Speicherung */
export const savedAt = () => saved.at;

export function saveRoom(room: SavedRoom | undefined) {
  saved.room = room;
  saved.at = Date.now();
  try {
    const text = JSON.stringify(saved);
    sessionStorage.setItem(KEY, text);
    localStorage.setItem(KEY, text);
  } catch {
    // Speicher voll oder gesperrt: dann klappt nur das Zurückkommen nicht
  }
}

const KICKED = 'cp-kicked';

/** Aus diesem Raum entfernt worden: ein neuer Tab ändert daran nichts */
export const wasKicked = (code: string) => (localStorage.getItem(KICKED) ?? '').split(',').includes(code);

export function rememberKick(code: string) {
  localStorage.setItem(KICKED, [...(localStorage.getItem(KICKED) ?? '').split(',').filter(Boolean), code].slice(-20).join(','));
}
