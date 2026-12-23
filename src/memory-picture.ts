// Erinnerungsbild am Ende einer Chaos-Runde: die ganze Strecke von oben, mit allem, was gebaut wurde.
import * as THREE from 'three';
import type { PlacedItem } from './course/types';
import type { Game } from './game';

const W = 1600, H = 900;
/** Radius eines Gegenstands auf dem Bild */
const R = 40;

export interface Builder {
  id: string;
  name: string;
  color: string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Zählt mit, damit ein altes Bild kein neues überschreibt */
let run = 0;

export function hideMemory() {
  run++;
  $('memory').hidden = true;
}

/** built = alles Gebaute in der Reihenfolge des Bauens, standing = steht am Ende noch da */
export async function showMemory(game: Game, title: string, built: PlacedItem[], standing: (id: string) => boolean, builders: Builder[]) {
  hideMemory();
  if (!built.length) return;
  const mine = run;
  // solange die Strecke noch steht: das Podest räumt sie gleich ab
  const icons = new Map([...new Set(built.map((i) => i.type))].map((t) => [t, loadImage(game.thumb(t))]));
  const { picture, camera } = game.aerial(W, H);
  const images = new Map(await Promise.all([...icons].map(async ([t, img]) => [t, await img] as const)));
  await document.fonts.ready;
  if (mine !== run) return;

  const g = picture.getContext('2d')!;
  const font = getComputedStyle(document.body).fontFamily;
  const colorOf = (id: string) => builders.find((b) => b.id === id)?.color ?? '#ffffff';
  const marks = built.map((item) => {
    const v = new THREE.Vector3(...item.pos).project(camera);
    const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
    return { item, x, y, at: { x, y } };
  });
  spread(marks);
  g.lineCap = 'round';
  for (const m of marks) {
    if (Math.hypot(m.x - m.at.x, m.y - m.at.y) < R * 0.6) continue;
    g.strokeStyle = g.fillStyle = colorOf(m.item.owner);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(m.at.x, m.at.y);
    g.lineTo(m.x, m.y);
    g.stroke();
    g.beginPath();
    g.arc(m.at.x, m.at.y, 6, 0, Math.PI * 2);
    g.fill();
  }
  for (const m of marks) {
    const img = images.get(m.item.type);
    g.save();
    // weggebombt oder schon ausgelöst
    g.globalAlpha = standing(m.item.id) || m.item.type === 'bomb' ? 1 : 0.6;
    g.shadowColor = 'rgba(0,0,0,0.45)';
    g.shadowBlur = 10;
    g.fillStyle = colorOf(m.item.owner);
    g.beginPath();
    g.arc(m.x, m.y, R, 0, Math.PI * 2);
    g.fill();
    g.shadowColor = 'transparent';
    g.beginPath();
    g.arc(m.x, m.y, R - 5, 0, Math.PI * 2);
    g.clip();
    if (img) {
      // Rand der Bilder abschneiden, sonst sind die Gegenstände winzig
      const h = (R - 5) * 2.7, w = (h * img.width) / img.height;
      g.drawImage(img, m.x - w / 2, m.y - h / 2, w, h);
    }
    g.restore();
  }

  // Name der Strecke und wer gebaut hat
  g.textBaseline = 'middle';
  g.font = `800 34px ${font}`;
  let width = g.measureText(title).width;
  g.font = `700 24px ${font}`;
  for (const b of builders) width = Math.max(width, 34 + g.measureText(b.name).width);
  g.fillStyle = 'rgba(16,32,28,0.82)';
  g.beginPath();
  g.roundRect(28, 28, width + 48, 68 + builders.length * 36, 18);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `800 34px ${font}`;
  g.fillText(title, 52, 64);
  g.font = `700 24px ${font}`;
  builders.forEach((b, i) => {
    const y = 106 + i * 36;
    g.fillStyle = b.color;
    g.beginPath();
    g.arc(62, y, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.fillText(b.name, 86, y + 1);
  });

  const url = picture.toDataURL('image/jpeg', 0.9);
  $('memory').querySelector('img')!.src = url;
  const save = $<HTMLAnchorElement>('memory-save');
  save.href = url;
  save.download = `chaos-putt-${new Date().toLocaleDateString('sv-SE')}.jpg`;
  $('memory').hidden = false;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img, () => img);
}

/** Bilder auseinanderschieben, bis sich keine mehr überdecken */
function spread(marks: { x: number; y: number }[]) {
  const gap = R * 2 + 5;
  for (let n = 0; n < 120; n++) {
    let moved = false;
    for (let i = 0; i < marks.length; i++)
      for (let k = i + 1; k < marks.length; k++) {
        const a = marks[i], b = marks[k];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        // genau aufeinander: feste Richtung je Paar
        if (d < 0.01) [dx, dy, d] = [Math.cos(i * 2.4 + k), Math.sin(i * 2.4 + k), 1];
        const push = (gap - Math.min(d, gap)) / 2 + 0.5;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
        moved = true;
      }
    for (const m of marks) {
      m.x = Math.min(W - R - 6, Math.max(R + 6, m.x));
      m.y = Math.min(H - R - 6, Math.max(R + 6, m.y));
    }
    if (!moved) break;
  }
}
