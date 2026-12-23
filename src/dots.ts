// Zu jeder Spielerfarbe gehört ein Zeichen, damit man Spieler auch ohne Farben unterscheiden kann.
const shape = (d: string) => `<path d="${d}"/>`;

/** Gezeichnet auf 16 × 16 */
const SIGNS: Record<string, string> = {
  '#ff4d6d': shape('M8 1.5 15 14H1z'),
  '#4dabff': shape('M2.5 2.5h11v11h-11z'),
  '#ffd23f': shape('M8 .8l2.2 4.7 5 .6-3.7 3.5 1 5L8 12.1l-4.5 2.5 1-5L.8 6.1l5-.6z'),
  '#5ee07a': shape('M5.7 1.5h4.6v4.2h4.2v4.6h-4.2v4.2H5.7v-4.2H1.5V5.7h4.2z'),
  '#c77dff': shape('M8 .8 14.5 8 8 15.2 1.5 8z'),
  '#ff8c42': '<circle cx="8" cy="8" r="4.8" fill="none" stroke="#17231c" stroke-width="3"/>',
  '#ffffff': shape('M10.5 1.5a7 7 0 1 0 0 13 6.5 6.5 0 0 1 0-13z'),
  '#3de0d0': shape('M1.5 4h13v3h-13zM1.5 9.5h13v3h-13z'),
};

const cache = new Map<string, string>();

/** CSS-Hintergrund für einen Farbpunkt samt Zeichen. color muss geprüft sein (cleanColor) */
export function dotBg(color: string): string {
  let bg = cache.get(color);
  if (bg === undefined) {
    const sign = SIGNS[color];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="#17231c">${sign}</svg>`;
    // encodeURIComponent lässt ' und Klammern stehen, beides würde url('…') beenden
    const data = encodeURIComponent(svg).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    bg = sign ? `${color} url('data:image/svg+xml,${data}') center / 62% no-repeat` : color;
    cache.set(color, bg);
  }
  return bg;
}
