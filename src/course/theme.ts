// Gemeinsame Farben der Karte: Bahn, Banden, Erde und Umgebung sind aufeinander abgestimmt
// (warmes Spielzeug-Design passend zu PALETTE in models.ts).
export const MAP = {
  /** Spielfläche (auch Halfpipe) */
  fairway: 0x5bb872,
  /** Banden: warmes Orange, Oberkante creme */
  wall: 0xeea15a,
  wallTop: 0xfff1d6,
  /** Erde unter der Bahn */
  earthTop: 0x9c6b46,
  earthBottom: 0x5b3b2a,
  /** Wiese rundherum: etwas gelblicher und dunkler als die Bahn, damit die Bahn heraussticht */
  meadow: [0x76ad55, 0x86b95c, 0x689e4c] as const,
  bumper: 0xef6f6c,
  flag: 0xef6f6c,
} as const;
