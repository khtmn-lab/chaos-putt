// Tastenbelegung. Der Code vergleicht überall mit der Standard-Taste: keyOf(e) übersetzt die gedrückte Taste
// dorthin zurück. Neue Taste im Spiel = Eintrag in BINDINGS, dann reicht `keyOf(e) === 'x'`.
const STORE = 'cp-keys';

export interface Binding {
  /** Standard-Taste (e.key, klein geschrieben), zugleich der Name der Aktion im Code */
  key: string;
  label: string;
}

/** Reihenfolge = Reihenfolge in den Einstellungen */
export const BINDINGS: Binding[] = [
  { key: 'w', label: 'Kamera vor' },
  { key: 's', label: 'Kamera zurück' },
  { key: 'a', label: 'Kamera links' },
  { key: 'd', label: 'Kamera rechts' },
  { key: 'q', label: 'Drehen, Spieler zurück' },
  { key: 'e', label: 'Drehen, Spieler vor' },
  { key: 'v', label: 'Loch zeigen' },
  { key: 'g', label: 'Grün lesen' },
  { key: 't', label: 'Zuschauen von oben' },
  { key: 'c', label: 'Freecam' },
  { key: 'f', label: 'Bananenschale, Handbremse' },
  { key: 'r', label: 'Übungsloch neu starten' },
  { key: 'tab', label: 'Punkte' },
  { key: 'm', label: 'Stumm' },
  { key: ' ', label: 'Wiederholung überspringen' },
];

/** Fest vergeben: Pause, Neuladen und Tasten, die der Browser oder das System braucht */
const RESERVED = /^(escape|f\d+|meta|control|alt|altgraph|capslock|dead|unidentified|process|contextmenu|printscreen)$/;
const NAMES: Record<string, string> = {
  ' ': 'Leertaste', tab: 'Tab', shift: 'Umschalt', enter: 'Enter', backspace: 'Rücktaste', delete: 'Entf', insert: 'Einfg', home: 'Pos1', end: 'Ende',
  pageup: 'Bild auf', pagedown: 'Bild ab', arrowup: 'Pfeil hoch', arrowdown: 'Pfeil runter', arrowleft: 'Pfeil links', arrowright: 'Pfeil rechts',
};

/** Standard-Taste → selbst gewählte Taste (nur Abweichungen) */
let custom: Record<string, string> = load();
/** gedrückte Taste → Standard-Taste; '' = tut nichts mehr */
let pressed = invert();

function load(): Record<string, string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    const out: Record<string, string> = {};
    const taken = new Set<string>();
    for (const { key } of BINDINGS) {
      const v = (raw as Record<string, unknown> | null)?.[key];
      if (typeof v === 'string' && v && v.length < 20 && v !== key && !RESERVED.test(v)) out[key] = v;
    }
    // Kommt eine neue Standard-Taste dazu, die schon belegt war, gilt für alle wieder der Standard
    for (const { key } of BINDINGS) {
      const now = out[key] ?? key;
      if (taken.has(now)) return {};
      taken.add(now);
    }
    return out;
  } catch {
    return {};
  }
}

function invert() {
  const map = new Map<string, string>();
  for (const { key } of BINDINGS) if (custom[key]) map.set(key, '');
  for (const { key } of BINDINGS) map.set(custom[key] ?? key, key);
  return map;
}

/** Welche Standard-Taste ist mit diesem Tastendruck gemeint? */
export function keyOf(e: KeyboardEvent): string {
  const k = e.key.toLowerCase();
  return pressed.get(k) ?? k;
}

const nameOf = (k: string) => NAMES[k] ?? k.toUpperCase();

/** Beschriftung der Taste, die gerade für diese Standard-Taste gilt */
export const keyLabel = (key: string) => nameOf(custom[key] ?? key);

/** Neue Taste setzen. Ist sie schon vergeben, tauschen beide Aktionen. false = Taste nicht erlaubt */
export function rebind(key: string, to: string): boolean {
  const next = to.toLowerCase();
  if (RESERVED.test(next)) return false;
  const before = custom[key] ?? key;
  const other = BINDINGS.find((b) => b.key !== key && (custom[b.key] ?? b.key) === next);
  custom[key] = next;
  if (other) custom[other.key] = before;
  save();
  return true;
}

export function resetKeys() {
  custom = {};
  save();
}

function save() {
  for (const [k, v] of Object.entries(custom)) if (k === v) delete custom[k];
  pressed = invert();
  localStorage.setItem(STORE, JSON.stringify(custom));
  labelKeys();
}

/** Belegung neu einlesen, wenn sie aus dem Account kam */
export function reloadKeys() {
  custom = load();
  pressed = invert();
  labelKeys();
}

/** Texte wie <span data-key=" "> mit der aktuellen Taste füllen */
export function labelKeys() {
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => (el.textContent = keyLabel(el.dataset.key!)));
}

/** Liste in den Einstellungen: Knopf antippen, dann die neue Taste drücken */
export function initKeySettings(list: HTMLElement, reset: HTMLElement) {
  let waiting: { key: string; button: HTMLButtonElement } | null = null;
  let captured = false;
  const stop = () => {
    waiting?.button.classList.remove('waiting');
    waiting = null;
    labelKeys();
  };
  for (const b of BINDINGS) {
    const dt = document.createElement('dt');
    const button = document.createElement('button');
    button.className = 'key';
    button.dataset.key = b.key;
    dt.append(button);
    const dd = document.createElement('dd');
    dd.textContent = b.label;
    button.title = b.label;
    button.onclick = () => {
      stop();
      waiting = { key: b.key, button };
      button.textContent = 'Taste …';
      button.classList.add('waiting');
    };
    button.onblur = () => waiting?.button === button && stop();
    list.append(dt, dd);
  }
  reset.onclick = resetKeys;
  // vor allen anderen Tasten-Abfragen, damit der Druck nichts anderes auslöst
  window.addEventListener(
    'keydown',
    (e) => {
      if (!waiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      captured = true;
      if (e.key === 'Escape' || rebind(waiting.key, e.key)) stop();
    },
    true,
  );
  // Leertaste und Enter würden beim Loslassen den Knopf noch einmal drücken
  list.addEventListener('keyup', (e) => {
    if (captured) e.preventDefault();
    captured = false;
  });
  labelKeys();
}
