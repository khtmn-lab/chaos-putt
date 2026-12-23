// Merkt, wenn eine neuere Fassung des Spiels online ist als die geladene.
declare const __BUILD__: number;

/** Zeitpunkt des Builds, größer = neuer. 0 im Entwicklungsmodus */
export const BUILD = typeof __BUILD__ === 'number' ? __BUILD__ : 0;

const EVERY = 5 * 60 * 1000;

export function watchVersion(found: () => void) {
  if (!BUILD) return;
  let last = 0;
  let done = false;
  const check = async () => {
    if (done || Date.now() - last < 60_000) return;
    last = Date.now();
    try {
      const res = await fetch(`version.json?${last}`, { cache: 'no-store' });
      const { build } = await res.json();
      if (typeof build !== 'number' || build <= BUILD || done) return;
      done = true;
      found();
    } catch {
      // keine Verbindung: beim nächsten Mal
    }
  };
  void check();
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void check());
}
