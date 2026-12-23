// Ablauf der Siegerehrung: erst nur das Podest, nach ein paar Sekunden (oder per Klick) kommen die Ergebnisse dazu.
import './ceremony.css';
import type { Game } from './game';
import type { PlayerInfo } from './net';

const LENGTH = 6500;
let timer = 0;

export function endCeremony() {
  clearTimeout(timer);
  document.body.classList.remove('ceremony');
}

/** Nach show('end') aufrufen. Allein gibt es kein Podest. */
export function startCeremony(game: Game, players: PlayerInfo[], totalOf: (id: string) => number) {
  endCeremony();
  if (players.length < 2) return;
  const ranked = players.map((p) => ({ p, total: totalOf(p.id) })).sort((a, b) => a.total - b.total);
  const place = (total: number) => 1 + ranked.filter((r) => r.total < total).length;
  game.showPodium(ranked.slice(0, 3).map(({ p, total }) => ({ id: p.id, name: p.name, color: p.color, skin: p.skin, cup: p.cup, place: place(total) })));
  document.body.classList.add('ceremony');
  timer = window.setTimeout(endCeremony, LENGTH);
}

document.getElementById('ceremony-skip')!.addEventListener('click', endCeremony);
