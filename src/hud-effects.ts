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

const INFO: Record<EffectKind, { name: string; hint?: string; anti?: boolean; icon: string }> = {
  power: { name: 'POWER Schlag', hint: 'nächster Schlag', icon: '<path class="f" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-6z"/>' },
  lob: { name: 'Lupfer', hint: 'nächster Schlag', icon: '<path d="M3 19C5 7 13 4 18 11"/><path d="M19 5.5V12h-6.2"/><circle class="f" cx="3.8" cy="19" r="2"/><path d="M9 20.5h12"/>' },
  banana: { name: 'Bananenschale', hint: 'nach dem Schlag F', icon: '<path class="f" d="M17.5 2.5 19.8 3c1.8 8.5-3.3 17-13.8 18.3C4 21.5 2.7 20 3.5 18.8 10.5 17.5 16 11.5 17.5 2.5z"/>' },
  magnet: { name: 'Magnetloch', hint: 'nächster Schlag', icon: '<path d="M6.5 3v9a5.5 5.5 0 0 0 11 0V3" style="stroke-width:4.6"/><path d="M4 7.2h5M15 7.2h5" style="stroke:#fff;stroke-width:1.5"/>' },
  turbo: { name: 'Rückenwind', hint: 'nächster Schlag', icon: '<path d="M2.5 9h11a3 3 0 1 0-3-3M2.5 13h16a3 3 0 1 1-3 3M2.5 17h7a2.3 2.3 0 1 1-2.3 2.3"/>' },
  cat: { name: 'Katzi', hint: 'ist hinter dir her', anti: true, icon: '<path class="f" d="M4 3.5 8.5 6.8a10 10 0 0 1 7 0L20 3.5v9.5c0 4.5-3.5 7.5-8 7.5s-8-3-8-7.5z"/><path d="M9 11.5v1.5M15 11.5v1.5M10.5 16.3l1.5-1 1.5 1" style="stroke:#fff;stroke-width:1.7"/>' },
  shaky: { name: 'Zitterhand', anti: true, icon: '<path d="M12 21V9M8.5 11.5 12 8l3.5 3.5"/><path d="M5.5 6c-2 2 2 4 0 6s2 4 0 6M18.5 6c2 2-2 4 0 6s-2 4 0 6"/>' },
  jelly: { name: 'Wackelpudding', anti: true, icon: '<path class="f" d="M7.5 7.5h9c1 0 1.5.6 1.7 1.5L20 17.5H4L5.8 9c.2-.9.7-1.5 1.7-1.5z"/><circle class="f" cx="12" cy="4.5" r="2"/><path d="M2.5 20.5h19"/>' },
  fog: { name: 'Nebelbank', anti: true, icon: '<path class="f" d="M7 13.5a4 4 0 0 1 .3-8 5.3 5.3 0 0 1 9.9 1.5 3.3 3.3 0 0 1-.2 6.5z"/><path d="M4 17h12M8 20.5h12"/>' },
  lead: { name: 'Bleikugel', anti: true, icon: '<path class="f" d="M7 9.5h10L20.5 21h-17z"/><circle cx="12" cy="6" r="2.8"/>' },
  mirror: { name: 'Gespiegelt', anti: true, icon: '<path d="M12 2.5v19" style="stroke-dasharray:2.5 3"/><path class="f" d="M9 7v10l-6.5-5zM15 7v10l6.5-5z"/>' },
};

let shown = new Map<EffectKind, HTMLElement>();

/** Münzen zeichnen. Vorhandene bleiben stehen, damit nur neue hereinspringen. */
export function renderEffects(root: HTMLElement, effects: ActiveEffect[]) {
  const next = new Map<EffectKind, HTMLElement>();
  for (const { kind, shots } of effects) {
    const info = INFO[kind];
    let el = shown.get(kind);
    if (!el) {
      el = document.createElement('div');
      el.className = `effect ${info.anti ? 'anti' : 'good'}`;
      el.innerHTML = `<span class="coin"><svg viewBox="0 0 24 24" aria-hidden="true">${info.icon}</svg><b></b></span><span class="effect-text"><strong>${info.name}</strong><small></small></span>`;
    }
    const count = el.querySelector('b')!;
    count.hidden = !shots;
    count.textContent = shots ? String(shots) : '';
    el.querySelector('small')!.textContent = info.hint ?? (shots === 1 ? 'noch 1 Schlag' : shots ? `noch ${shots} Schläge` : 'dieser Schlag');
    next.set(kind, el);
  }
  shown = next;
  root.replaceChildren(...next.values());
}
