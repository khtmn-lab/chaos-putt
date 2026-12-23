// Schild am Abschlag: Nummer, Name und Par, in Farben und Holz des Designs der Landschaft.
import * as THREE from 'three';
import { brass, fuse, green, knob, mesh, oak, rbox, walnut, white } from '../course/models';

export interface TeeLabel {
  /** Groß im Kreis: Nummer von Loch oder Runde */
  n: number;
  name: string;
  par: number;
  /** Bestwerte unter dem Par: der eigene und der des besten Freundes */
  best?: { name: string; strokes: number }[];
}

const css = (c: THREE.Color) => `#${c.getHexString()}`;
/** Lesbare Schriftfarbe auf diesem Grund */
const inkOn = (c: THREE.Color) => {
  const { r, g, b } = c.clone().convertLinearToSRGB();
  return r * 0.3 + g * 0.59 + b * 0.11 > 0.55 ? '#22281f' : '#fffaf0';
};
const FONT = 'Fredoka, "Trebuchet MS", sans-serif';

function face(label: TeeLabel, paper: THREE.Color, accent: THREE.Color) {
  const cv = document.createElement('canvas');
  cv.width = 768;
  cv.height = 448;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  draw(cv, label, paper, accent);
  // Schrift noch nicht geladen: nachladen und neu malen
  const font = `600 82px ${FONT}`;
  if (!document.fonts.check(font))
    void document.fonts.load(font).then(() => {
      draw(cv, label, paper, accent);
      tex.needsUpdate = true;
    });
  return tex;
}

function draw(cv: HTMLCanvasElement, { n, name, par, best }: TeeLabel, paper: THREE.Color, accent: THREE.Color) {
  const c = cv.getContext('2d')!;
  c.fillStyle = css(paper);
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = css(accent);
  c.beginPath();
  c.arc(166, 164, 112, 0, Math.PI * 2);
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = inkOn(accent);
  c.font = `600 150px ${FONT}`;
  c.fillText(String(n), 166, 172);
  c.fillStyle = inkOn(paper);
  c.font = `600 124px ${FONT}`;
  c.fillText(`Par ${par}`, 520, best?.length ? 118 : 170);
  // verkleinern, bis es passt
  const fit = (text: string, x: number, y: number, size: number, width: number) => {
    do c.font = `600 ${size}px ${FONT}`;
    while (c.measureText(text).width > width && (size -= 4) > 34);
    c.fillText(text, x, y, width + 10);
  };
  if (best?.length) fit(best.map((b) => `${b.name} ${b.strokes}`).join('  ·  '), 520, 232, 74, 440);
  fit(name, cv.width / 2, 366, 82, 700);
}

/** legs = Höhe vom Boden bis zur Unterkante der Tafel */
export function teeSign(label: TeeLabel, legs: number): { group: THREE.Group; dispose: () => void } {
  const W = 1.36, H = 0.8;
  const mid = legs + H / 2;
  const group = fuse(
    ...[-1, 1].map((s) => mesh(rbox(0.09, legs + H + 0.14, 0.09, 0.025), walnut(), s * (W / 2 - 0.02), (legs + H + 0.14) / 2, -0.05)),
    mesh(rbox(W + 0.14, H + 0.14, 0.07, 0.03), oak(), 0, mid, 0.01),
    mesh(rbox(W + 0.22, 0.07, 0.17, 0.025), walnut(), 0, legs + H + 0.1, 0.01),
    ...[-1, 1].flatMap((x) => [-1, 1].map((y) => mesh(new THREE.SphereGeometry(0.022, 8, 6), brass(), x * (W / 2 + 0.03), mid + y * (H / 2 + 0.03), 0.045, false))),
    ...[-1, 1].map((s) => knob(0.09, s * (W / 2 - 0.02), legs + H + 0.22, 0)),
  );
  const tex = face(label, white().color, green().color);
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  board.position.set(0, mid, 0.048);
  board.receiveShadow = true;
  group.add(board);
  return {
    group,
    dispose: () => {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      mat.dispose();
      tex.dispose();
    },
  };
}
