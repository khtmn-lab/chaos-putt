// Meldet Abstürze ohne Namen: Fehlertext, Stelle im Code, Kurs und Loch, Browser. Muss früh in main.ts geladen werden.
import { supabase } from '../net';
import { BUILD } from '../online/version';

interface Crash {
  message: string;
  stack: string;
  place: string;
  browser: string;
  build: number;
}

/** Was nicht mehr rausging, kommt beim nächsten Start dran */
const WAITING = 'cp-crashes';
/** Steht nur, solange ein Loch läuft. Ist es beim Laden desselben Tabs noch da, ist die Seite abgestürzt */
const RUNNING = 'cp-running';
const MAX_PER_VISIT = 5;
/** Kein Absturz: Verbindung weg, abgebrochene Anfragen, Eigenheiten der Browser */
const HARMLESS = /ResizeObserver loop|Failed to fetch|NetworkError|Load failed|AbortError|The play\(\) request|Script error|WebSocket/i;

const seen = new Set<string>();
let where: () => string = () => '';

/** Zum Beispiel „Chrome 140, Windows“: genug, um den Fehler nachzustellen, aber kein Fingerabdruck */
export function browserName(ua = navigator.userAgent): string {
  const app = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua.replace(/Chrome(?=.*(Edg|OPR)\/)/, ''));
  const names: Record<string, string> = { Edg: 'Edge', OPR: 'Opera', Version: 'Safari' };
  const os = /iPhone|iPad|Android|Windows|Mac OS|CrOS|Linux/.exec(ua)?.[0] ?? '';
  return [app ? `${names[app[1]] ?? app[1]} ${app[2]}` : 'Unbekannt', os].filter(Boolean).join(', ');
}

/** Adressen kürzen: ein Raum-Code oder Pfad hat in der Meldung nichts verloren */
const clean = (s: string) => s.replace(/(?:https?|blob|file):\/\/[^\s)]*?([^/\s)?#]*)(?:[?#][^\s):]*)?(?=[\s):]|$)/g, '$1');

function read(): Crash[] {
  try {
    const list = JSON.parse(localStorage.getItem(WAITING) ?? '[]');
    return Array.isArray(list) ? list.slice(0, MAX_PER_VISIT) : [];
  } catch {
    return [];
  }
}

function store(list: Crash[]) {
  try {
    if (list.length) localStorage.setItem(WAITING, JSON.stringify(list));
    else localStorage.removeItem(WAITING);
  } catch {
    // Speicher voll oder gesperrt
  }
}

async function send() {
  if (!supabase) return;
  for (const c of read()) {
    const { error } = await supabase.rpc('report_crash', { p_message: c.message, p_stack: c.stack, p_place: c.place, p_browser: c.browser, p_build: c.build });
    // ohne Netz bleibt sie liegen, vom Server abgelehnt fliegt sie raus
    if (error && !error.code) return;
    store(read().slice(1));
  }
}

function report(message: string, stack: string, place = where()) {
  const text = clean(message).slice(0, 300);
  if (!BUILD || !text || HARMLESS.test(text) || seen.size >= MAX_PER_VISIT || seen.has(text)) return;
  seen.add(text);
  store([...read(), { message: text, stack: clean(stack).slice(0, 2000), place, browser: browserName(), build: BUILD }]);
  queue = queue.then(send).catch(() => {});
}
let queue: Promise<void> = Promise.resolve();

window.addEventListener('error', (e) => {
  // Browser-Erweiterungen melden ihre Fehler auch hier
  if (e.filename && !e.filename.startsWith(location.origin)) return;
  if (e.message) report(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}:${e.colno}`);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r instanceof Error && !/extension:\/\//.test(r.stack ?? '')) report(`${r.name}: ${r.message}`, r.stack ?? '');
});
document.addEventListener('webglcontextlost', () => report('Grafik verloren (webglcontextlost)', ''), true);

/** place = wo im Spiel gerade etwas passiert, leer = in den Menüs */
export function watchCrashes(place: () => string) {
  where = place;
  try {
    const last = sessionStorage.getItem(RUNNING);
    if (last) report('Seite ohne Fehlermeldung abgestürzt', '', last);
    sessionStorage.removeItem(RUNNING);
  } catch {
    return;
  }
  const mark = () => {
    const now = where();
    if (now) sessionStorage.setItem(RUNNING, now);
    else sessionStorage.removeItem(RUNNING);
  };
  const timer = setInterval(mark, 3000);
  // Neu laden und Schließen sind keine Abstürze
  window.addEventListener('pagehide', () => {
    clearInterval(timer);
    sessionStorage.removeItem(RUNNING);
  });
  queue = queue.then(send).catch(() => {});
}
