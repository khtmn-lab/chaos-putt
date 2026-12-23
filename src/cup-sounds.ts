// Einloch-Ton: jeder sucht sich einen aus, die Freunde hören ihn auch. Neuer Ton = Eintrag in CUP_TONES und in tones.ts.
import { resultSound } from './moments';
import { sfx } from './sound';
import type { CupSound } from './tones';

const icon = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`)}`;

export const CUP_TONES: { id: string; name: string; sound: CupSound | null; image: string }[] = [
  { id: 'plain', name: 'Klassisch', sound: null, image: icon('<ellipse cx="16" cy="26" rx="10" ry="3" fill="#0b1f15"/><path d="M16 26V4" stroke="#fff" stroke-width="1.8"/><path d="M17 4l10 4-10 4.4z" fill="#d2433f"/>') },
  { id: 'bell', name: 'Glocke', sound: 'toneBell', image: icon('<circle cx="16" cy="26" r="2.8" fill="#a8780f"/><path d="M16 4c-5.5 0-7 4.5-7 9 0 5-1.5 7-3.5 9.5h21C24.5 20 23 18 23 13c0-4.5-1.5-9-7-9z" fill="#e3b94a"/><circle cx="16" cy="4" r="1.9" fill="#a8780f"/>') },
  { id: 'coin', name: 'Münze', sound: 'toneCoin', image: icon('<circle cx="16" cy="16" r="12" fill="#a8780f"/><circle cx="16" cy="16" r="9.5" fill="#ffcf3f"/><path d="M14 10v12M14.8 10l6 3-6 3z" stroke="#a8780f" stroke-width="1.6" fill="#a8780f"/>') },
  { id: 'gong', name: 'Gong', sound: 'toneGong', image: icon('<path d="M4 29V4h24v25" fill="none" stroke="#8f5a34" stroke-width="2.6"/><path d="M10 4l1 6M22 4l-1 6" stroke="#e8dcc0" stroke-width="1.2"/><circle cx="16" cy="17" r="9" fill="#c08a2c"/><circle cx="16" cy="17" r="6.5" fill="#dba63e"/><circle cx="16" cy="17" r="2.5" fill="#c08a2c"/>') },
];

const toneOf = (id: string | undefined) => CUP_TONES.find((x) => x.id === id)?.sound ?? null;

const later = (ms: number, fn: () => void) => void setTimeout(fn, ms);

/** Ball fällt ins Loch: Klappern, eigener Ton, danach die Melodie zum Ergebnis */
export function playSunk(id: string | undefined, strokes: number, par: number) {
  sfx.play('cup');
  const own = toneOf(id);
  const result = resultSound(strokes, par);
  // der Prüf-Ball im Editor rechnet still, da darf auch später nichts nachkommen
  if (!own || sfx.silent) return sfx.play(result);
  sfx.play(own);
  later(520, () => sfx.play(result));
}

/** Freund hat eingelocht: zwei leise Töne, dann sein eigener */
export function playFriendSunk(id: string | undefined) {
  sfx.play('friendIn');
  const own = toneOf(id);
  if (own) later(260, () => sfx.play(own, 0.45));
}

/** Zum Anhören in der Auswahl */
export function previewTone(id: string) {
  sfx.play('cup', 0.6);
  const own = toneOf(id);
  if (own) sfx.play(own);
}
