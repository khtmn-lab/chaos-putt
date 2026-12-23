// Zählt die Realtime-Nachrichten dieses Browsers. Der kostenlose Tarif erlaubt 2 Millionen im Monat, und Supabase
// rechnet jede gesendete und jede empfangene einzeln.
const KEY = 'cp-messages';
const EVERY = 5 * 60 * 1000;

let count = 0;
export const countMessage = () => void count++;

const stored = () => Number(localStorage.getItem(KEY)) || 0;

/** send gibt false zurück, wenn es nicht geklappt hat */
export function watchUsage(send: (n: number) => Promise<boolean>) {
  const save = () => {
    if (count) localStorage.setItem(KEY, String(stored() + count));
    count = 0;
  };
  const flush = async () => {
    save();
    const n = stored();
    if (n < 100) return;
    // vorher abziehen, damit ein zweiter Tab nicht dasselbe meldet
    localStorage.removeItem(KEY);
    if (!(await send(n))) localStorage.setItem(KEY, String(stored() + n));
  };
  const quietly = () => void flush().catch(() => {});
  setInterval(quietly, EVERY);
  setTimeout(quietly, 5000);
  window.addEventListener('pagehide', save);
}
