// Verbindungsanzeige: jeder meldet sich alle paar Sekunden mit seiner Antwortzeit zum Server.

export type Quality = 'ok' | 'slow' | 'lost';

export const PULSE_EVERY = 2500;
/** Ohne Lebenszeichen gilt die Verbindung als weg (ms) */
const SILENT = 8500;
const SLOW = 350;

export class Links {
  private seen = new Map<string, { at: number; ping: number }>();

  /** ping in ms */
  pulse(id: string, ping: number) {
    this.seen.set(id, { at: performance.now(), ping });
  }

  /** Wer noch nie etwas gemeldet hat (alte Version, gerade beigetreten), gilt als in Ordnung */
  quality(id: string): Quality {
    const s = this.seen.get(id);
    if (!s) return 'ok';
    if (performance.now() - s.at > SILENT) return 'lost';
    return s.ping > SLOW ? 'slow' : 'ok';
  }

  drop(id: string) {
    this.seen.delete(id);
  }

  clear() {
    this.seen.clear();
  }
}

/** Balken wie bei Mobilfunk, nur wenn etwas nicht stimmt */
export function signalIcon(q: Quality): string {
  if (q === 'ok') return '';
  const label = q === 'lost' ? 'Verbindung weg' : 'Langsame Verbindung';
  return `<svg class="signal ${q}" viewBox="0 0 16 14" role="img" aria-label="${label}"><title>${label}</title><rect x="0" y="9" width="4" height="5" rx="1"/><rect x="6" y="5" width="4" height="9" rx="1"/><rect x="12" y="0" width="4" height="14" rx="1"/></svg>`;
}
