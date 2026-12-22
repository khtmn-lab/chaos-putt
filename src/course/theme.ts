// Gemeinsame Farben der Karte: Bahn, Banden, Erde und Umgebung sind aufeinander abgestimmt
// (cleaner Golf-Stil passend zu PALETTE in models.ts).
export const MAP: Record<'fairway' | 'wall' | 'wallTop' | 'earthTop' | 'earthBottom' | 'bumper' | 'flag', number> & { meadow: readonly number[] } = {
  /** Spielfläche (auch Halfpipe) */
  fairway: 0x4fae66,
  /** Banden: weiß lackiert mit Holz-Abdeckung oben */
  wall: 0xeeebe2,
  wallTop: 0xb98d5c,
  /** Erde unter der Bahn */
  earthTop: 0x9c6b46,
  earthBottom: 0x5b3b2a,
  /** Wiese rundherum: etwas gelblicher und dunkler als die Bahn, damit die Bahn heraussticht */
  meadow: [0x6f9f52, 0x7cab5a, 0x628f49],
  bumper: 0xd2433f,
  flag: 0xd2433f,
};
