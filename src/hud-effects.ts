// Anzeige der aktiven Power-Ups und Anti-Ups: Münzen im Clubhaus-Design (weißer Lack, Messingrand).
// Grün = hilft dir, Rot = stört dich. Die Kisten auf der Bahn verraten weiterhin nichts, die Münze
// erscheint erst nach dem Einsammeln.
import type { PowerKind } from './course/models';

export type EffectKind = PowerKind | 'mirror';
export interface ActiveEffect {
  kind: EffectKind;
  /** verbleibende Schläge (ohne Angabe: kein Zähler) */
  shots?: number;
}

export const EFFECTS: Record<EffectKind, { name: string; anti?: boolean; icon: string; /** Ein Satz zum Nachschlagen */ text?: string }> = {
  power: { name: 'POWER Schlag', text: 'Der nächste Schlag geht weit über das Maximum', icon: '<path class="f" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-6z"/>' },
  lob: { name: 'Lupfer', text: 'Der nächste Schlag fliegt in hohem Bogen', icon: '<path d="M3 19C5 7 13 4 18 11"/><path d="M19 5.5V12h-6.2"/><circle class="f" cx="3.8" cy="19" r="2"/><path d="M9 20.5h12"/>' },
  banana: { name: 'Bananenschale', text: 'Beim Rollen hinter dir ablegen', icon: '<path class="f" d="M17.5 2.5 19.8 3c1.8 8.5-3.3 17-13.8 18.3C4 21.5 2.7 20 3.5 18.8 10.5 17.5 16 11.5 17.5 2.5z"/>' },
  angel: { name: 'Schutzengel', text: 'Einmal im Aus ohne Strafschlag', icon: '<ellipse cx="12" cy="4.2" rx="4.2" ry="1.7"/><circle class="f" cx="12" cy="13" r="3.6"/><path class="f" d="M7.6 11.5C5.5 8.8 3.4 8.4 1.8 8.9c.2 4 2.2 6.6 6 6.6zM16.4 11.5c2.1-2.7 4.2-3.1 5.8-2.6-.2 4-2.2 6.6-6 6.6z"/>' },
  shield: { name: 'Schild', text: 'Die nächste Falle wirkt nicht', icon: '<path class="f" d="M12 2.2 20 5v6.2c0 5-3.4 8.6-8 10.6-4.6-2-8-5.6-8-10.6V5z"/><path d="m8.4 11.6 2.6 2.6 4.8-5" style="stroke:#fff;stroke-width:2.2"/>' },
  cat: { name: 'Katzi', anti: true, text: 'Eine Katze stupst deinen liegenden Ball weg', icon: '<path class="f" d="M4 3.5 8.5 6.8a10 10 0 0 1 7 0L20 3.5v9.5c0 4.5-3.5 7.5-8 7.5s-8-3-8-7.5z"/><path d="M9 11.5v1.5M15 11.5v1.5M10.5 16.3l1.5-1 1.5 1" style="stroke:#fff;stroke-width:1.7"/>' },
  shaky: { name: 'Zitterhand', anti: true, text: '3 Schläge lang wackelt die Richtung', icon: '<path d="M12 21V9M8.5 11.5 12 8l3.5 3.5"/><path d="M5.5 6c-2 2 2 4 0 6s2 4 0 6M18.5 6c2 2-2 4 0 6s-2 4 0 6"/>' },
  fog: { name: 'Nebelbank', anti: true, text: '2 Schläge lang dichter Nebel', icon: '<path class="f" d="M7 13.5a4 4 0 0 1 .3-8 5.3 5.3 0 0 1 9.9 1.5 3.3 3.3 0 0 1-.2 6.5z"/><path d="M4 17h12M8 20.5h12"/>' },
  bouncy: { name: 'Flummi', anti: true, text: '2 Schläge lang springt der Ball wild von jeder Bande ab', icon: '<path d="M2 21l5-13 4 13 4-9 3 9"/><circle class="f" cx="19.5" cy="6" r="2.7"/>' },
  lid: { name: 'Lochdeckel', anti: true, text: 'Beim nächsten Schlag ist das Loch zu', icon: '<ellipse cx="12" cy="17" rx="9" ry="4"/><path class="f" d="M4 12.5a8 3.5 0 0 1 16 0 8 3.5 0 0 1-16 0z"/><path d="M12 9V5.5M9.5 5.5h5"/>' },
  blind: { name: 'Kraft verdeckt', anti: true, text: '2 Schläge lang siehst du deine Kraft nicht', icon: '<path d="M9 3h6v18H9z"/><path d="M10.5 8.5a1.7 1.7 0 1 1 2 1.7v1.800M12.300 15v.2" /><path d="M2 21L22 3"/>' },
  mirror: { name: 'Gespiegelt', anti: true, text: 'Links und rechts sind vertauscht', icon: '<path d="M12 2.5v19" style="stroke-dasharray:2.5 3"/><path class="f" d="M9 7v10l-6.5-5zM15 7v10l6.5-5z"/>' },
};

/** color = als eigenständiges Bild in dieser Farbe, sonst übernimmt es Farbe und Strich aus dem CSS */
export function effectIcon(kind: EffectKind, color?: string): string {
  if (!color) return `<svg viewBox="0 0 24 24" aria-hidden="true">${EFFECTS[kind].icon}</svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><style>.f{fill:${color}}</style>${EFFECTS[kind].icon}</svg>`;
}

let shown = new Map<EffectKind, HTMLElement>();

/** Münzen zeichnen. Vorhandene bleiben stehen, damit nur neue hereinspringen. */
export function renderEffects(root: HTMLElement, effects: ActiveEffect[]) {
  const next = new Map<EffectKind, HTMLElement>();
  for (const { kind, shots } of effects) {
    const info = EFFECTS[kind];
    let el = shown.get(kind);
    if (!el) {
      el = document.createElement('div');
      el.className = `effect ${info.anti ? 'anti' : 'good'}`;
      el.innerHTML = `<span class="coin">${effectIcon(kind)}<b></b></span><span class="effect-text"><strong>${info.name}</strong></span>`;
    }
    const count = el.querySelector('b')!;
    count.hidden = !shots;
    count.textContent = shots ? String(shots) : '';
    next.set(kind, el);
  }
  // Nur ändern, was sich ändert: neu eingehängte Münzen spielen ihre Animation sonst bei jedem Schlag wieder ab
  for (const [kind, el] of shown) if (!next.has(kind)) el.remove();
  for (const el of next.values()) if (!el.isConnected) root.append(el);
  shown = next;
}
