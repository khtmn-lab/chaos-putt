// Seite „Technik“ für den Betreiber: Verbrauch des kostenlosen Supabase-Tarifs und gesammelte Abstürze.
import './tech.css';
import { getAccount, onAccount } from '../account/api';
import { supabase } from '../net';
import { dismiss, notify } from '../online/notice';

interface Status {
  database: number;
  messages: number;
  crashes: { key: string; at: number; count: number; message: string; stack: string; place: string; browser: string; build: number }[];
}

/** Grenzen des kostenlosen Tarifs (Stand Dezember 2026) */
const MAX_DATABASE = 500e6;
const MAX_MESSAGES = 2e6;
/** Ab hier gibt es einen Hinweis */
const WARN = 0.75;
/** Letzter Absturz, der schon einmal angezeigt wurde */
const SEEN = 'cp-crash-seen';

const $ = (id: string) => document.getElementById(id)!;

const limits = (s: Status) => [
  { name: 'Datenbank', share: s.database / MAX_DATABASE, text: `${Math.round(s.database / 1e6)} von ${MAX_DATABASE / 1e6} MB` },
  { name: 'Nachrichten im Monat', share: s.messages / MAX_MESSAGES, text: `${s.messages.toLocaleString('de-DE')} von ${MAX_MESSAGES / 1e6} Mio.` },
];

async function load(): Promise<Status | null> {
  if (!supabase || !getAccount()) return null;
  const { data, error } = await supabase.rpc('admin_status');
  return error ? null : (data as Status | null);
}

function el(tag: string, cls: string, text = '') {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

export class TechPage {
  /** open zeigt die Seite */
  constructor(private open: () => void) {
    onAccount(() => void this.check());
    void this.check();
  }

  /** Nach dem Anmelden: Knopf zeigen und warnen, wenn etwas anliegt */
  private async check() {
    $('open-tech').hidden = true;
    dismiss('tech');
    const s = await load();
    if (!s) return;
    $('open-tech').hidden = false;
    const full = limits(s).filter((l) => l.share >= WARN).sort((a, b) => b.share - a.share)[0];
    const fresh = s.crashes.filter((c) => c.at > (Number(localStorage.getItem(SEEN)) || 0)).length;
    const text = full ? `Supabase-Limit: ${full.name} zu ${Math.round(full.share * 100)} % voll` : fresh ? (fresh === 1 ? 'Ein neuer Absturz' : `${fresh} neue Abstürze`) : '';
    if (text) notify({ key: 'tech', text, action: 'Ansehen', run: this.open });
  }

  async show() {
    dismiss('tech');
    const s = await load();
    const bars = $('tech-limits'), list = $('tech-crashes');
    bars.replaceChildren();
    list.replaceChildren();
    if (!s) return void bars.append(el('p', 'note', 'Keine Verbindung'));
    for (const l of limits(s)) {
      const row = el('div', `limit${l.share >= WARN ? ' high' : ''}`);
      const bar = el('div', 'limit-bar');
      const fill = el('i', '');
      fill.style.width = `${Math.min(100, l.share * 100)}%`;
      bar.append(fill);
      row.append(el('span', '', l.name), el('b', '', l.text), bar);
      bars.append(row);
    }
    if (!s.crashes.length) list.append(el('p', 'note', 'Keine Abstürze'));
    for (const c of s.crashes) {
      const item = document.createElement('details');
      const head = el('summary', '', c.message);
      const when = new Date(c.at * 1000).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      head.append(el('small', '', [`${c.count}×`, when, c.place || 'Menü', c.browser].join(' · ')));
      const done = el('button', 'btn', 'Erledigt') as HTMLButtonElement;
      done.onclick = async () => {
        done.disabled = true;
        const { data } = await supabase!.rpc('clear_crash', { p_key: c.key });
        if (data) item.remove();
        else done.disabled = false;
      };
      item.append(head, el('pre', '', `${c.stack || c.message}\n\nVersion ${new Date(c.build).toLocaleString('de-DE')}`), done);
      list.append(item);
    }
    if (s.crashes[0]) localStorage.setItem(SEEN, String(s.crashes[0].at));
  }
}
