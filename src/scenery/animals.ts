// Tiere neben der Bahn: Rehe, Hasen, Krebse ... laufen kleine Runden, Schmetterlinge und Möwen kreisen.
// Alles hängt nur von Startwert und Uhrzeit ab, dadurch sehen alle Spieler dieselben Tiere an derselben Stelle.
import * as THREE from 'three';
import { blob, box, cone, cyl, join, mulberry, part, tube, type Geo } from './geo';
import { lit } from './kit';
import { headOf, torso, type Look } from './people';

// ---------- Vierbeiner ----------

/** Einzelteile eines Tiers, schaut nach +z. Körper und Kopf stehen auf Hüfthöhe hip. */
interface Walker {
  body: Geo;
  head?: Geo;
  /** Leuchtende Teile am Kopf (Geweih im Zauberwald) */
  headGlow?: Geo;
  neck?: [y: number, z: number];
  /** Ein Bein, Drehpunkt oben */
  leg?: Geo;
  hips?: [x: number, z: number][];
  hip: number;
  gait: 'walk' | 'hop' | 'crawl' | 'side';
  speed: number;
  rest: [min: number, max: number];
  /** Wie tief der Kopf in Pausen sinkt (Winkel) */
  graze?: number;
}

interface Fur {
  dark: number;
  light: number;
  belly: number;
}
const EYE = 0x1b1a18;

function antlers(c: number, r = 0.018) {
  return join([-1, 1].flatMap((s) => [
    part(tube([[s * 0.05, 0.42, 0.12], [s * 0.2, 0.62, 0.06], [s * 0.22, 0.88, 0.12]], r, r * 0.6, 4), c),
    part(tube([[s * 0.16, 0.57, 0.07], [s * 0.3, 0.72, 0.16]], r * 0.8, r * 0.5, 4), c),
    part(tube([[s * 0.21, 0.7, 0.07], [s * 0.12, 0.86, 0.0]], r * 0.8, r * 0.5, 4), c),
  ]));
}

function deer({ dark, light, belly }: Fur, horns?: number, glow = false): Walker {
  const head = [
    part(tube([[0, -0.06, -0.04], [0, 0.18, 0.06], [0, 0.34, 0.12]], 0.11, 0.07, 6), dark, light),
    part(blob(0.105, 0, 0.38, 0.17, 1, 0).scale(1, 1, 1), light),
    part(blob(0.07, 0, 0.35, 0.29, 0, 0, 0.8), light, belly),
    part(blob(0.025, 0, 0.36, 0.355, 0, 0), EYE),
    ...[-1, 1].flatMap((s) => [part(cone(0.045, 0.17, 0, 0, 0, 5).rotateZ(-s * 1.05).translate(s * 0.08, 0.44, 0.11), light), part(blob(0.018, s * 0.085, 0.41, 0.23, 0, 0), EYE)]),
  ];
  return {
    body: join(part(blob(0.24, 0, 0.02, 0, 1, 0.04, 0.95).scale(0.82, 1, 1.75), belly, dark), part(blob(0.07, 0, 0.1, -0.42, 0, 0), 0xf6f1e6)),
    head: horns !== undefined && !glow ? join(head, antlers(horns)) : join(head),
    headGlow: horns !== undefined && glow ? antlers(horns, 0.022) : undefined,
    neck: [0.12, 0.33],
    leg: part(tube([[0, 0.04, 0], [0, -0.28, 0.02], [0, -0.56, 0]], 0.055, 0.028, 5), dark, light),
    hips: [[-0.12, 0.26], [0.12, 0.26], [-0.12, -0.28], [0.12, -0.28]],
    hip: 0.56,
    gait: 'walk',
    speed: 0.55,
    rest: [4, 11],
  };
}

function hare({ dark, light, belly }: Fur, tail: 'puff' | 'bush' = 'puff'): Walker {
  const ears = tail === 'puff' ? 0.2 : 0.07;
  return {
    body: join(
      part(blob(0.13, 0, 0.12, -0.03, 1, 0, 0.95).scale(0.85, 1, 1.25), belly, dark),
      tail === 'puff' ? part(blob(0.071, 0, 0.13, -0.2, 0, 0), 0xfaf6ee) : part(tube([[0, 0.06, -0.15], [0, 0.24, -0.26], [0, 0.4, -0.2], [0, 0.42, -0.1]], 0.06, 0.07, 6), dark, light),
      [-1, 1].map((s) => part(box(0.05, 0.04, 0.14, s * 0.07, 0, 0.08), light)),
    ),
    head: join(
      part(blob(0.085, 0, 0.03, 0.03, 1, 0), light),
      [-1, 1].flatMap((s) => [part(blob(0.03, 0, 0, 0, 0, 0).scale(0.9, ears / 0.05, 0.6).translate(s * 0.035, 0.1 + ears * 0.45, -0.01).rotateZ(-s * 0.15), dark, light), part(blob(0.014, s * 0.065, 0.05, 0.075, 0, 0), EYE)]),
      part(blob(0.014, 0, 0.03, 0.115, 0, 0), 0xd98a8a),
    ),
    neck: [0.2, 0.12],
    hip: 0,
    gait: 'hop',
    speed: 0.9,
    rest: [2, 8],
  };
}

function fox({ dark, light, belly }: Fur): Walker {
  return {
    body: join(part(blob(0.13, 0, 0, 0, 1, 0, 0.95).scale(0.85, 1, 1.9), belly, dark), part(tube([[0, 0.02, -0.2], [0, -0.02, -0.4], [0, 0.04, -0.58]], 0.045, 0.085, 6), dark), part(blob(0.08, 0, 0.05, -0.6, 0, 0), 0xf8f3ea)),
    head: join(part(blob(0.1, 0, 0.05, 0.04, 1, 0, 0.9), light), part(cone(0.055, 0.16, 0, 0, 0, 6).rotateX(Math.PI / 2).translate(0, 0.02, 0.1), 0xf8f3ea), part(blob(0.018, 0, 0.02, 0.26, 0, 0), EYE), [-1, 1].flatMap((s) => [part(cone(0.045, 0.12, s * 0.06, 0.1, 0.01, 4), dark), part(blob(0.015, s * 0.055, 0.075, 0.12, 0, 0), EYE)])),
    neck: [0.06, 0.22],
    leg: part(tube([[0, 0.03, 0], [0, -0.26, 0]], 0.035, 0.022, 5), 0x3a2a24, dark),
    hips: [[-0.07, 0.15], [0.07, 0.15], [-0.07, -0.16], [0.07, -0.16]],
    hip: 0.26,
    gait: 'walk',
    speed: 0.8,
    rest: [3, 8],
  };
}

const camel = (): Walker => ({
  body: join(part(blob(0.34, 0, 0.02, 0, 1, 0.04, 0.95).scale(0.85, 1, 1.75), 0xe0bb84, 0xb98549), part(blob(0.2, 0, 0.3, 0.18, 1, 0, 1.1).scale(0.8, 1, 1), 0xb98549, 0x9a6a38), part(blob(0.2, 0, 0.3, -0.26, 1, 0, 1.1).scale(0.8, 1, 1), 0xb98549, 0x9a6a38), part(box(0.5, 0.05, 0.22, 0, 0.29, -0.04), 0xb3372e)),
  head: join(part(tube([[0, -0.1, -0.1], [0, -0.02, 0.2], [0, 0.35, 0.36], [0, 0.66, 0.4]], 0.14, 0.09, 6), 0xb98549, 0xd2a266), part(blob(0.13, 0, 0.72, 0.46, 1, 0, 0.85), 0xd2a266), part(blob(0.09, 0, 0.67, 0.61, 1, 0, 0.85), 0xe8cfa2), [-1, 1].flatMap((s) => [part(blob(0.04, s * 0.1, 0.83, 0.37, 0, 0), 0x9a6a38), part(blob(0.02, s * 0.105, 0.76, 0.53, 0, 0), EYE)])),
  neck: [0.05, 0.45],
  leg: part(tube([[0, 0.05, 0], [0, -0.4, 0.03], [0, -0.82, 0]], 0.08, 0.045, 5), 0xb98549, 0xd2a266),
  hips: [[-0.16, 0.38], [0.16, 0.38], [-0.16, -0.42], [0.16, -0.42]],
  hip: 0.82,
  gait: 'walk',
  speed: 0.45,
  rest: [5, 14],
});

function lizard(dark: number, light: number, stripe: number): Walker {
  return {
    body: join(part(blob(0.09, 0, 0, 0, 1, 0, 0.7).scale(0.8, 1, 1.7), light, dark), part(tube([[0, 0, -0.12], [0.03, -0.01, -0.3], [-0.02, -0.03, -0.5]], 0.05, 0.008, 5), dark, light), part(blob(0.065, 0, 0.02, 0.19, 1, 0, 0.8).scale(1, 1, 1.15), dark, light), [-0.08, 0.02, 0.11].map((z) => part(box(0.09, 0.012, 0.035, 0, 0.052, z), stripe)), [-1, 1].map((s) => part(blob(0.015, s * 0.045, 0.05, 0.24, 0, 0), EYE))),
    leg: part(tube([[0, 0, 0], [0.09, 0, 0.02], [0.12, -0.06, 0.05]], 0.02, 0.014, 4), dark, light),
    hips: [[0.05, 0.1], [-0.05, 0.1], [0.05, -0.1], [-0.05, -0.1]],
    hip: 0.07,
    gait: 'crawl',
    speed: 0.75,
    rest: [2, 7],
  };
}

const crab = (dark: number, light: number): Walker => ({
  body: join(
    part(blob(0.13, 0, 0.1, 0, 1, 0, 0.6).scale(1.25, 1, 0.9), light, dark),
    [-1, 1].flatMap((s) => [
      part(tube([[s * 0.12, 0.1, 0.06], [s * 0.2, 0.11, 0.14]], 0.022, 0.022, 4), dark),
      part(blob(0.071, s * 0.2, 0.13, 0.2, 0, 0, 0.8), light),
      part(tube([[s * 0.04, 0.14, 0.08], [s * 0.045, 0.21, 0.1]], 0.01, 0.01, 4), dark),
      part(blob(0.022, s * 0.045, 0.22, 0.1, 0, 0), EYE),
      ...[-0.07, 0, 0.07].map((z) => part(tube([[s * 0.13, 0.1, z], [s * 0.22, 0.12, z * 1.4], [s * 0.27, 0, z * 1.8]], 0.016, 0.01, 4), dark)),
    ]),
  ),
  hip: 0,
  gait: 'side',
  speed: 0.7,
  rest: [1, 5],
});

const FOUR = (x: number, front: number, back = front): [number, number][] => [[-x, front], [x, front], [-x, -back], [x, -back]];

const sheep = (wool: number, face: number): Walker => ({
  body: join(part(blob(0.25, 0, 0.06, 0, 2, 0.16, 0.9).scale(0.85, 1, 1.35), 0xcfc8ba, wool), [0, 1, 2, 3, 4, 5, 6].map((i) => part(blob(0.12, Math.sin(i * 2.2) * 0.11, 0.2 + (i % 2) * 0.03, -0.25 + i * 0.085, 1, 0.15), wool)), part(blob(0.08, 0, 0.1, -0.36, 1, 0), wool)),
  head: join(part(blob(0.1, 0, 0.05, 0.1, 1, 0, 1).scale(0.85, 1, 1.25), face), part(blob(0.11, 0, 0.14, 0.04, 1, 0.15, 0.7), wool), [-1, 1].flatMap((s) => [part(blob(0.071, 0, 0, 0, 0, 0).scale(1.1, 0.4, 0.5).translate(s * 0.12, 0.08, 0.05), face), part(blob(0.018, s * 0.075, 0.08, 0.17, 0, 0), 0xf4e9c8)])),
  neck: [0.1, 0.27],
  leg: part(tube([[0, 0.02, 0], [0, -0.27, 0]], 0.035, 0.03, 5), 0x2e2a28, face),
  hips: FOUR(0.12, 0.17, 0.2),
  hip: 0.27,
  gait: 'walk',
  speed: 0.35,
  rest: [6, 14],
  graze: 1.05,
});

const cow = (base: number, spot: number): Walker => ({
  body: join(
    part(blob(0.3, 0, 0, 0, 2, 0.02, 0.95).scale(0.85, 1, 1.75), base),
    // Flecken liegen knapp auf dem Fell
    [[0.17, 0.12, 0.22, 0.17], [-0.18, 0.08, -0.12, 0.19], [0.18, 0.02, -0.3, 0.14], [-0.14, 0.14, 0.34, 0.13], [0.02, 0.25, -0.05, 0.13]].map(([x, y, z, r]) => part(blob(r, x, y, z, 1, 0.2, 0.9).scale(1, 1, 1), spot)),
    part(blob(0.1, 0, -0.27, -0.24, 1, 0, 0.7), 0xf0b0a8),
    part(tube([[0, 0.15, -0.5], [0, 0, -0.6], [0, -0.3, -0.58]], 0.025, 0.015, 4), base), part(blob(0.045, 0, -0.33, -0.58, 0, 0, 1.5), spot),
  ),
  head: join(
    part(tube([[0, -0.02, -0.12], [0, 0.12, 0.1]], 0.16, 0.12, 7), base), part(blob(0.14, 0, 0.16, 0.18, 1, 0, 0.95).scale(0.9, 1, 1.25), base, spot), part(blob(0.1, 0, 0.09, 0.35, 1, 0, 0.8), 0xf0b8ac),
    [-1, 1].flatMap((s) => [part(blob(0.071, 0, 0, 0, 0, 0).scale(1.3, 0.5, 0.6).translate(s * 0.18, 0.21, 0.1), spot), part(tube([[s * 0.08, 0.27, 0.1], [s * 0.16, 0.34, 0.12], [s * 0.15, 0.42, 0.13]], 0.025, 0.01, 4), 0xe9dfc4), part(blob(0.022, s * 0.115, 0.2, 0.27, 0, 0), EYE), part(blob(0.012, s * 0.04, 0.11, 0.445, 0, 0), 0x8a4a48)]),
    part(cyl(0.03, 0.055, 0.08, 0, -0.16, 0.1, 7), 0xd9a83a),
  ),
  neck: [0.12, 0.46],
  leg: part(tube([[0, 0.05, 0], [0, -0.25, 0.015], [0, -0.5, 0]], 0.075, 0.045, 6), 0x3a302c, base),
  hips: FOUR(0.16, 0.34, 0.38),
  hip: 0.52,
  gait: 'walk',
  speed: 0.35,
  rest: [8, 18],
  graze: 1.15,
});

const horse = (coat: number, light: number, mane: number): Walker => ({
  body: join(part(blob(0.27, 0, 0, 0, 2, 0.02, 0.95).scale(0.8, 1, 1.75), coat, light), part(tube([[0, 0.14, -0.44], [0, 0.02, -0.6], [0, -0.35, -0.62]], 0.05, 0.06, 6), mane), part(blob(0.2, 0, 0.16, -0.02, 1, 0, 0.5).scale(1.05, 1, 0.9), 0x7a3f24, 0x9c5a34), part(box(0.46, 0.04, 0.42, 0, 0.17, -0.02), 0xb3372e)),
  head: join(part(tube([[0, -0.08, -0.12], [0, 0.18, 0.08], [0, 0.42, 0.2]], 0.16, 0.09, 7), coat, light), part(tube([[0, 0.46, 0.18], [0, 0.42, 0.32], [0, 0.3, 0.48]], 0.105, 0.065, 7), light), [0, 1, 2, 3, 4].map((i) => part(blob(0.071, 0, 0.12 + i * 0.1, -0.09 + i * 0.055, 0, 0.1, 1.2), mane)), [-1, 1].flatMap((s) => [part(cone(0.035, 0.12, s * 0.06, 0.5, 0.18, 4), coat), part(blob(0.02, s * 0.085, 0.44, 0.27, 0, 0), EYE)])),
  neck: [0.12, 0.38],
  leg: part(tube([[0, 0.05, 0], [0, -0.32, 0.02], [0, -0.64, 0]], 0.07, 0.035, 6), 0x3a2a22, coat),
  hips: FOUR(0.13, 0.33, 0.36),
  hip: 0.66,
  gait: 'walk',
  speed: 0.6,
  rest: [5, 14],
  graze: 1.5,
});

const hen = (body: number, tail: number): Walker => ({
  body: join(part(blob(0.12, 0, 0.05, 0, 1, 0, 0.95).scale(0.85, 1, 1.25), body, lit(body, 1.1)), [-0.05, 0, 0.05].map((x) => part(tube([[x, 0.09, -0.1], [x * 1.6, 0.24, -0.2]], 0.035, 0.015, 4), tail)), [-1, 1].map((s) => part(blob(0.071, 0, 0, 0, 0, 0).scale(0.4, 0.8, 1.2).translate(s * 0.1, 0.06, -0.01), lit(body, 0.85)))),
  head: join(part(tube([[0, -0.03, -0.02], [0, 0.1, 0.03]], 0.06, 0.045, 6), body), part(blob(0.071, 0, 0.14, 0.04, 1, 0).scale(0.85, 1, 0.9), body), part(box(0.018, 0.05, 0.08, 0, 0.18, 0.04), 0xd0342c), part(blob(0.02, 0, 0.09, 0.095, 0, 0), 0xd0342c), part(new THREE.ConeGeometry(0.02, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0.135, 0.125), 0xf0a030), [-1, 1].map((s) => part(blob(0.011, s * 0.045, 0.155, 0.08, 0, 0), EYE))),
  neck: [0.12, 0.1],
  leg: join(part(tube([[0, 0, 0], [0, -0.13, 0]], 0.014, 0.012, 4), 0xe0a030), part(box(0.05, 0.012, 0.08, 0, -0.14, 0.02), 0xe0a030)),
  hips: [[-0.045, 0], [0.045, 0]],
  hip: 0.14,
  gait: 'walk',
  speed: 0.5,
  rest: [2, 6],
  graze: 1.5,
});

const penguin = (): Walker => ({
  body: join(part(blob(0.17, 0, 0.17, 0, 2, 0, 1.3).scale(0.95, 1, 0.9), 0x232a36, 0x2f3a4c), part(blob(0.15, 0, 0.15, 0.045, 1, 0, 1.25).scale(0.85, 1, 0.9), 0xffffff), [-1, 1].map((s) => part(blob(0.071, 0, 0, 0, 1, 0).scale(0.4, 2, 0.9).rotateZ(s * 0.35).translate(s * 0.18, 0.18, 0), 0x232a36)), part(cyl(0.11, 0.12, 0.05, 0, 0.35, 0, 9), 0xc8262b), part(tube([[0.06, 0.37, 0.1], [0.08, 0.22, 0.15]], 0.03, 0.025, 4), 0xc8262b)),
  head: join(part(blob(0.12, 0, 0.09, 0, 1, 0), 0x232a36, 0x2f3a4c), part(new THREE.ConeGeometry(0.03, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0.07, 0.15), 0xf0a030), [-1, 1].flatMap((s) => [part(blob(0.04, s * 0.05, 0.1, 0.085, 0, 0), 0xffffff), part(blob(0.016, s * 0.05, 0.105, 0.125, 0, 0), EYE)])),
  neck: [0.36, 0],
  leg: part(box(0.09, 0.03, 0.14, 0, -0.045, 0.03), 0xf0a030),
  hips: [[-0.07, 0], [0.07, 0]],
  hip: 0.045,
  gait: 'walk',
  speed: 0.3,
  rest: [2, 7],
  graze: 0.35,
});

/** Kranich, Flamingo */
const wader = (body: number, wing: number, neck: number, cap: number, beak: number, legs: number): Walker => ({
  body: join(part(blob(0.15, 0, 0.03, 0, 1, 0, 0.85).scale(0.8, 1, 1.5), body), [-1, 1].map((s) => part(blob(0.1, 0, 0, 0, 1, 0).scale(0.4, 0.8, 1.7).translate(s * 0.1, 0.06, -0.05), body)), [-0.05, 0, 0.05].map((x) => part(tube([[x, 0.05, -0.18], [x * 1.4, -0.03, -0.36]], 0.04, 0.012, 4), wing))),
  head: join(part(tube([[0, -0.02, -0.04], [0, 0.12, 0.1], [0, 0.3, 0.04], [0, 0.46, 0.08]], 0.05, 0.035, 6), body, neck), part(blob(0.071, 0, 0.48, 0.1, 1, 0).scale(0.8, 0.8, 1), body), part(blob(0.045, 0, 0.53, 0.09, 0, 0, 0.5), cap), part(new THREE.ConeGeometry(0.022, 0.18, 5).rotateX(Math.PI / 2 + 0.25).translate(0, 0.45, 0.23), beak), [-1, 1].map((s) => part(blob(0.013, s * 0.052, 0.495, 0.13, 0, 0), EYE))),
  neck: [0.08, 0.16],
  leg: part(tube([[0, 0.02, 0], [0, -0.24, -0.02], [0, -0.5, 0.01]], 0.018, 0.013, 4), legs),
  hips: [[-0.05, -0.02], [0.05, -0.02]],
  hip: 0.51,
  gait: 'walk',
  speed: 0.4,
  rest: [4, 11],
  graze: 1.9,
});

const tortoise = (): Walker => ({
  body: join(part(blob(0.24, 0, 0.05, 0, 1, 0, 0.7).scale(0.95, 1, 1.15), 0x5a6b35, 0x9aa85a), [[0, 0], [0.12, 0.1], [-0.12, 0.1], [0.12, -0.12], [-0.12, -0.12]].map(([x, z]) => part(blob(0.071, x, x ? 0.17 : 0.215, z, 0, 0, 0.35), 0xb8bf70)), part(cyl(0.24, 0.22, 0.05, 0, -0.03, 0, 11).scale(0.95, 1, 1.15), 0xd6c48a)),
  head: part(blob(0.08, 0, 0.02, 0.1, 1, 0).scale(0.9, 0.9, 1.3), 0x8a9a5a, 0xb8c47f),
  neck: [0.04, 0.2],
  leg: part(blob(0.071, 0, -0.03, 0, 0, 0).scale(1, 0.8, 1.2), 0x8a9a5a),
  hips: FOUR(0.18, 0.16, 0.18),
  hip: 0.09,
  gait: 'walk',
  speed: 0.12,
  rest: [3, 9],
  graze: 0.3,
});

type Tool = 'rake' | 'fork' | 'basket' | 'parasol' | 'staff' | 'pickaxe' | 'camera' | 'shovel';
/** Gegenstand in der rechten Hand, Hüfte bei y = 0 */
function tool(kind: Tool, c = 0xa97c50): Geo {
  const x = -0.2, pole = (h: number, y = -0.26) => part(cyl(0.013, 0.015, h, x, y, 0.1, 5), c);
  switch (kind) {
    case 'rake': return join(pole(0.95), part(box(0.24, 0.02, 0.02, x, 0.68, 0.1), 0x6b7274), [-0.1, -0.05, 0, 0.05, 0.1].map((d) => part(box(0.012, 0.06, 0.012, x + d, 0.69, 0.1), 0x6b7274)));
    case 'fork': return join(pole(0.85), [-0.05, 0, 0.05].map((d) => part(cyl(0.008, 0.01, 0.18, x + d, 0.6, 0.1, 4), 0x8f979a)), part(box(0.12, 0.018, 0.018, x, 0.59, 0.1), 0x8f979a), part(blob(0.09, x, 0.76, 0.1, 0, 0.25), 0xe6c26c));
    case 'shovel': return join(pole(0.8), part(box(0.16, 0.2, 0.02, x, 0.5, 0.1), 0x8f979a, 0xc3cbcd));
    case 'basket': return join(part(cyl(0.1, 0.07, 0.1, x, -0.16, 0.1, 9), 0x9a6b3a, 0xc79a5c), part(new THREE.TorusGeometry(0.085, 0.01, 4, 9, Math.PI).translate(x, -0.06, 0.1), 0x8a5a30), [0, 1, 2].map((i) => part(blob(0.04, x + Math.sin(i * 2.1) * 0.045, -0.05, 0.1 + Math.cos(i * 2.1) * 0.045, 0, 0), [0xd0342c, 0xe8a030, 0xb5421e][i])));
    case 'parasol': return join(part(cyl(0.01, 0.01, 0.85, x, 0, 0.09, 4), 0x5f3a28), Array.from({ length: 10 }, (_, i) => part(new THREE.ConeGeometry(0.36, 0.14, 1, 1, true, (i / 10) * Math.PI * 2, Math.PI / 5).translate(x, 0.84, 0.09), i % 2 ? c : 0xfff3f0)));
    case 'staff': return join(pole(1.05), part(new THREE.TorusGeometry(0.06, 0.014, 4, 9, 4.6).translate(x, 0.84, 0.1), c), part(blob(0.045, x, 0.84, 0.1, 0, 0), 0x9ff5e9, 0xe4fffb));
    case 'pickaxe': return join(part(tube([[x, 0, 0.1], [x - 0.03, 0.5, -0.12]], 0.016, 0.016, 5), c), part(tube([[x - 0.03, 0.4, -0.33], [x - 0.03, 0.52, -0.12], [x - 0.03, 0.46, 0.11]], 0.022, 0.016, 5), 0x9aa3a8));
    case 'camera': return join(part(box(0.13, 0.09, 0.07, 0, 0.12, 0.15), 0x2b3036), part(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8).rotateX(Math.PI / 2).translate(0, 0.165, 0.2), 0x5f676c), part(tube([[-0.06, 0.2, 0.15], [-0.05, 0.33, 0.06]], 0.008, 0.008, 3), 0x8a3a30), part(tube([[0.06, 0.2, 0.15], [0.05, 0.33, 0.06]], 0.008, 0.008, 3), 0x8a3a30));
  }
}

/** Bewohner: spaziert umher, bleibt stehen, schaut sich um */
const person = (look: Look, holds: Tool, c?: number): Walker => ({
  body: join(torso(look), tool(holds, c)),
  head: headOf(look),
  neck: [0.33, 0],
  leg: join(part(cyl(0.055, 0.045, 0.24, 0, -0.24, 0, 7), look.trousers), part(box(0.08, 0.05, 0.14, 0, -0.27, 0.025), 0x3a2a22)),
  hips: [[-0.065, 0], [0.065, 0]],
  hip: 0.27,
  gait: 'walk',
  speed: 0.5,
  rest: [4, 12],
  graze: 0.45,
});

const WALKERS = {
  sheep: () => sheep(0xf8f3e6, 0x3a3432),
  blackSheep: () => sheep(0x5a5048, 0x2a2422),
  cow: () => cow(0xf4efe6, 0x4a342a),
  redCow: () => cow(0xb0673a, 0xf0e4d0),
  horse: () => horse(0x8a5430, 0xa86c40, 0x3a2418),
  paleHorse: () => horse(0xd8c09a, 0xf0e2c4, 0xffffff),
  hen: () => hen(0xf4ede0, 0xd8cbb4),
  brownHen: () => hen(0xb06a34, 0x3f5f4a),
  penguin,
  flamingo: () => wader(0xf58fa8, 0xd85a7a, 0xffb0c4, 0xf58fa8, 0x2b2024, 0xe07a94),
  crane: () => wader(0xffffff, 0x23262b, 0x2f3338, 0xd0342c, 0x8a8a70, 0x3a3f42),
  tortoise,
  farmer: () => person({ shirt: 0xc2453a, trousers: 0x3f5f8a, hat: 'straw' }, 'fork'),
  gardener: () => person({ shirt: 0xf0b63c, trousers: 0x4f7a55, hat: 'straw', skin: 0xc98c60 }, 'basket'),
  raker: () => person({ shirt: 0x7a3b2a, trousers: 0x4a3b30, hat: 'beanie', hatColor: 0xd9722b }, 'rake'),
  gatherer: () => person({ shirt: 0x5f6b3a, trousers: 0x5a4030, hat: 'beanie', hatColor: 0xb5421e, skin: 0xe8b78f }, 'basket'),
  shoveler: () => person({ shirt: 0x2d5f8a, trousers: 0x2f3a4a, hat: 'beanie', hatColor: 0xc8262b }, 'shovel'),
  tourist: () => person({ shirt: 0x2fb3c4, trousers: 0xf2e2b8, hat: 'straw', skin: 0xe8b78f }, 'camera'),
  surfer: () => person({ shirt: 0xf08a5a, trousers: 0x3f79c0, hat: 'straw', skin: 0x9a6440 }, 'parasol', 0x2fb3c4),
  cowboy: () => person({ shirt: 0x3c6a8c, trousers: 0x5a4030, hat: 'cowboy' }, 'shovel'),
  prospector: () => person({ shirt: 0xa8412c, trousers: 0x4a4a52, hat: 'cowboy', beard: 0xc9c2b4, skin: 0xe8b78f }, 'pickaxe'),
  stroller: () => person({ shirt: 0xe07a9c, trousers: 0xb8486c, hat: 'flower', gown: true }, 'parasol', 0xe0566f),
  monk: () => person({ shirt: 0x6f8fd0, trousers: 0x4a5f9a, hat: 'straw', gown: true, skin: 0xe8b78f }, 'rake'),
  wizard: () => person({ shirt: 0x5b4aa8, trousers: 0x3a2f78, hat: 'wizard', gown: true, beard: 0xe8e8f0 }, 'staff', 0x8a6a58),
  apprentice: () => person({ shirt: 0x2f8a94, trousers: 0x2f4f6a, hat: 'wizard', gown: true, skin: 0xc98c60 }, 'basket'),
  dwarf: () => person({ shirt: 0x8a3a30, trousers: 0x4a3f3a, hat: 'miner', beard: 0xd8772a }, 'pickaxe'),
  greyDwarf: () => person({ shirt: 0x5a5560, trousers: 0x3a3438, hat: 'miner', beard: 0xb8b0a8, skin: 0xe8b78f }, 'shovel'),
  deer: () => deer({ dark: 0xa9693a, light: 0xc98a55, belly: 0xefdcc0 }),
  stag: () => deer({ dark: 0x7d4a2a, light: 0xa56c40, belly: 0xe0c8a4 }, 0xd9c39a),
  reindeer: () => deer({ dark: 0x6d5a4c, light: 0xa08c7a, belly: 0xe9e2d8 }, 0xcbb592),
  sika: () => deer({ dark: 0xb8743f, light: 0xd89a62, belly: 0xf6e6cc }),
  spirit: () => deer({ dark: 0x5f86c8, light: 0xa8ccf4, belly: 0xdaf0ff }, 0x9ff5e9, true),
  hare: () => hare({ dark: 0x8f7355, light: 0xb89a78, belly: 0xe8dcc8 }),
  snowHare: () => hare({ dark: 0xdfe8ee, light: 0xf7fafc, belly: 0xffffff }),
  squirrel: () => hare({ dark: 0xa4451f, light: 0xcf6a33, belly: 0xf6e8d4 }, 'bush'),
  fox: () => fox({ dark: 0xcf5f24, light: 0xe57d3a, belly: 0xf6ead8 }),
  snowFox: () => fox({ dark: 0xdbe5ec, light: 0xf4f8fa, belly: 0xffffff }),
  camel,
  lizard: () => lizard(0x8a7a3c, 0xc9b45e, 0x5d4a2a),
  salamander: () => lizard(0x24202a, 0x4a3f4a, 0xff8a2a),
  crab: () => crab(0xc23f2c, 0xef7a52),
  reefCrab: () => crab(0x7a3fb0, 0xc48af0),
} satisfies Record<string, () => Walker>;

// ---------- Flieger ----------

/** Körper und ein rechter Flügel (Drehpunkt bei x = 0), beide schauen nach +z */
interface Flyer {
  body: Geo;
  wing: Geo;
  glow?: boolean;
  /** Flügelschläge pro Sekunde und Ausschlag */
  flap: number;
  lift: number;
}

export function flatShape(points: [number, number][]) {
  return new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(Math.PI / 2);
}
const butterfly = (glow = false): Flyer => ({
  body: part(blob(0.02, 0, 0, 0, 0, 0).scale(0.7, 0.7, 3), glow ? 0xf2ffd8 : 0x2b2420),
  wing: join(part(flatShape([[0, 0.02], [0.07, 0.11], [0.13, 0.09], [0.11, 0.0], [0, -0.01]]), 0xffffff), part(flatShape([[0, 0], [0.09, -0.01], [0.08, -0.09], [0.03, -0.1]]), 0xe4e4e4)),
  glow,
  flap: 5,
  lift: 1.15,
});
export const bird = (back: number, belly: number, wing: number, tip: number, beak = 0xf0a030): Flyer => ({
  body: join(part(blob(0.12, 0, 0, 0, 1, 0, 0.8).scale(0.75, 1, 2), belly, back), part(blob(0.08, 0, 0.04, 0.24, 1, 0), belly, back), part(cone(0.025, 0.1, 0, 0, 0, 5).rotateX(Math.PI / 2).translate(0, 0.03, 0.31), beak), part(flatShape([[-0.05, -0.18], [0.05, -0.18], [0.09, -0.38], [-0.09, -0.38]]), back)),
  wing: join(part(flatShape([[0, 0.1], [0.32, 0.13], [0.32, -0.04], [0, -0.1]]), wing), part(flatShape([[0.32, 0.13], [0.68, -0.02], [0.32, -0.04]]), tip)),
  flap: 1.6,
  lift: 0.5,
});

const FLYERS = {
  butterfly: () => butterfly(),
  moth: () => butterfly(true),
  gull: () => bird(0xdfe5ea, 0xffffff, 0xcfd8de, 0x3a4148),
  vulture: () => bird(0x4a3528, 0x6a4c38, 0x3e2c22, 0x231913, 0xe0b060),
  bat: () => bird(0x2c2028, 0x43303a, 0x35262e, 0x1f161b, 0x2c2028),
} satisfies Record<string, () => Flyer>;

type Fauna = {
  walk?: { kind: keyof typeof WALKERS; n: number; size: number; near: number; far: number }[];
  /** flutter = nah am Boden von Blüte zu Blüte, circle = kreist über einer Stelle */
  fly?: { kind: keyof typeof FLYERS; n: number; size: number; path: 'flutter' | 'circle'; height: [number, number]; colors?: number[] }[];
};

const FAUNA: Record<string, Fauna> = {
  meadow: { walk: [{ kind: 'deer', n: 3, size: 1.5, near: 4, far: 12 }, { kind: 'hare', n: 4, size: 1.5, near: 2.2, far: 7 }, { kind: 'sheep', n: 5, size: 1.35, near: 3.5, far: 14 }, { kind: 'blackSheep', n: 1, size: 1.35, near: 3.5, far: 14 }, { kind: 'cow', n: 2, size: 1.45, near: 5, far: 14 }, { kind: 'hen', n: 4, size: 1.3, near: 1.8, far: 8 }, { kind: 'farmer', n: 1, size: 1.25, near: 2.5, far: 9 }, { kind: 'gardener', n: 2, size: 1.2, near: 2.5, far: 9 }], fly: [{ kind: 'butterfly', n: 16, size: 1.3, path: 'flutter', height: [0.5, 1.4], colors: [0xffffff, 0xf7c93a, 0xf08a35, 0x6fb4f0] }] },
  autumn: { walk: [{ kind: 'stag', n: 2, size: 1.6, near: 4.5, far: 12 }, { kind: 'fox', n: 2, size: 1.5, near: 3, far: 9 }, { kind: 'squirrel', n: 4, size: 1.3, near: 2, far: 7 }, { kind: 'redCow', n: 2, size: 1.45, near: 5, far: 14 }, { kind: 'brownHen', n: 5, size: 1.3, near: 1.8, far: 8 }, { kind: 'raker', n: 2, size: 1.25, near: 2.5, far: 9 }, { kind: 'gatherer', n: 2, size: 1.2, near: 2.5, far: 9 }] },
  winter: { walk: [{ kind: 'reindeer', n: 3, size: 1.6, near: 4, far: 12 }, { kind: 'snowHare', n: 4, size: 1.5, near: 2.2, far: 7 }, { kind: 'snowFox', n: 1, size: 1.5, near: 3, far: 9 }, { kind: 'penguin', n: 7, size: 1.2, near: 1.8, far: 8 }, { kind: 'shoveler', n: 2, size: 1.25, near: 2.5, far: 9 }] },
  island: { walk: [{ kind: 'crab', n: 8, size: 1.5, near: 1.6, far: 7 }, { kind: 'flamingo', n: 6, size: 1.35, near: 2.5, far: 11 }, { kind: 'tortoise', n: 3, size: 1.5, near: 2, far: 9 }, { kind: 'tourist', n: 2, size: 1.25, near: 2.5, far: 9 }, { kind: 'surfer', n: 2, size: 1.25, near: 2.5, far: 9 }], fly: [{ kind: 'gull', n: 7, size: 1.2, path: 'circle', height: [4.5, 8] }, { kind: 'butterfly', n: 6, size: 1.4, path: 'flutter', height: [0.6, 1.5], colors: [0x3fc4e0, 0xf0b63c] }] },
  desert: { walk: [{ kind: 'camel', n: 2, size: 1.4, near: 5, far: 13 }, { kind: 'lizard', n: 6, size: 1.7, near: 1.6, far: 6 }, { kind: 'horse', n: 2, size: 1.3, near: 4, far: 12 }, { kind: 'paleHorse', n: 1, size: 1.3, near: 4, far: 12 }, { kind: 'cowboy', n: 2, size: 1.25, near: 2.5, far: 9 }, { kind: 'prospector', n: 2, size: 1.2, near: 2.5, far: 9 }], fly: [{ kind: 'vulture', n: 3, size: 1.7, path: 'circle', height: [8, 12] }] },
  sakura: { walk: [{ kind: 'sika', n: 3, size: 1.4, near: 4, far: 12 }, { kind: 'hare', n: 2, size: 1.4, near: 2.2, far: 7 }, { kind: 'crane', n: 5, size: 1.4, near: 2.5, far: 11 }, { kind: 'stroller', n: 3, size: 1.25, near: 2.5, far: 9 }, { kind: 'monk', n: 1, size: 1.25, near: 2.5, far: 9 }], fly: [{ kind: 'butterfly', n: 16, size: 1.3, path: 'flutter', height: [0.5, 1.5], colors: [0xffffff, 0xffb3cc, 0xc9a0f0, 0xffe08a] }] },
  night: { walk: [{ kind: 'spirit', n: 3, size: 1.6, near: 4, far: 12 }, { kind: 'hare', n: 3, size: 1.5, near: 2.2, far: 7 }, { kind: 'wizard', n: 2, size: 1.3, near: 2.5, far: 9 }, { kind: 'apprentice', n: 2, size: 1.1, near: 2.5, far: 9 }], fly: [{ kind: 'moth', n: 16, size: 1.2, path: 'flutter', height: [0.6, 1.9], colors: [0x7df0e0, 0xb8a0ff, 0xd9ff8a] }] },
  volcano: { walk: [{ kind: 'salamander', n: 8, size: 2, near: 1.6, far: 7 }, { kind: 'dwarf', n: 3, size: 1.1, near: 2.5, far: 9 }, { kind: 'greyDwarf', n: 2, size: 1.1, near: 2.5, far: 9 }], fly: [{ kind: 'bat', n: 7, size: 1, path: 'circle', height: [4, 7.5] }] },
  reef: { walk: [{ kind: 'reefCrab', n: 8, size: 1.6, near: 1.6, far: 7 }] },
};

/** Freie Stelle neben der Bahn suchen, null = nichts gefunden */
export type FindSpot = (rand: () => number, minD: number, maxD: number, r: number) => { x: number; z: number } | null;

export interface World {
  find: FindSpot;
  /** Geländehöhe */
  ground: (x: number, z: number) => number;
  /** Abstand zur Bahn */
  clearance: (x: number, z: number) => number;
  /** Noch nichts Großes hier? */
  free: (x: number, z: number, r: number) => boolean;
  /** Stelle freihalten: hier wachsen keine Bäume und Büsche */
  reserve: (x: number, z: number, r: number) => void;
  /** für instanzierte Netze */
  material: THREE.Material;
  /** für einzelne Netze */
  single: THREE.Material;
  glow: THREE.Material;
}

export interface Live {
  group: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
}

const WHITE = new THREE.Color(1, 1, 1);

export function buildAnimals(themeId: string, seed: number, world: World): Live {
  const group = new THREE.Group();
  const rand = mulberry(seed ^ 0x5a11);
  const updates: ((t: number) => void)[] = [];
  const owned: { dispose: () => void }[] = [];
  const between = (a: number, b: number) => a + rand() * (b - a);

  /** Ein Netz für alle Tiere einer Art */
  const instances = (geo: Geo, mat: THREE.Material, n: number, shadow: boolean, color?: (i: number) => THREE.Color) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) m.setColorAt(i, color?.(i) ?? WHITE);
    m.castShadow = shadow;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    owned.push(m, geo);
    return m;
  };
  const fauna = FAUNA[themeId] ?? {};
  const root = new THREE.Matrix4(), local = new THREE.Matrix4(), full = new THREE.Matrix4();
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
  const ONE = new THREE.Vector3(1, 1, 1);
  const place = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    local.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), ONE);
    m.setMatrixAt(i, full.multiplyMatrices(root, local));
  };

  for (const w of fauna.walk ?? []) {
    const model: Walker = WALKERS[w.kind]();
    const routes: Route[] = [];
    for (let i = 0; i < w.n; i++) {
      const roam = model.gait === 'walk' ? 2.4 : 1.4;
      const home = world.find(rand, w.near, w.far, roam * 0.9);
      if (!home) continue;
      world.reserve(home.x, home.z, roam + 0.4);
      routes.push(makeRoute(home, roam, model, world, between));
    }
    const n = routes.length;
    if (!n) continue;
    const sizes = routes.map(() => w.size * between(0.85, 1.1));
    const body = instances(model.body, world.material, n, true);
    const head = model.head && instances(model.head, world.material, n, true);
    const glow = model.headGlow && instances(model.headGlow, world.glow, n, false);
    const hips = model.hips ?? [];
    const legs = model.leg && instances(model.leg, world.material, n * hips.length, true);
    updates.push((t) => {
      routes.forEach((r, i) => {
        const s = follow(r, t);
        const step = s.gone * 9 / w.size;
        let y = s.y, pitch = 0, yaw = s.yaw, roll = 0;
        if (model.gait === 'hop') {
          const h = Math.abs(Math.sin(step * 0.55));
          y += s.pace * h * 0.22 * w.size;
          pitch = -s.pace * Math.cos(step * 1.1) * 0.25;
        } else if (model.gait === 'crawl') yaw += Math.sin(step * 1.4) * 0.22 * s.pace;
        else if (model.gait === 'side') {
          yaw += Math.PI / 2;
          roll = Math.sin(step * 2.2) * 0.07 * s.pace;
        } else y += Math.abs(Math.sin(step)) * 0.02 * s.pace;
        const k = sizes[i];
        root.compose(p.set(s.x, y + model.hip * k, s.z), q.setFromEuler(e.set(pitch, yaw, roll, 'YXZ')), sc.setScalar(k));
        e.order = 'XYZ';
        body.setMatrixAt(i, root);
        if (model.neck && head) {
          // steht das Tier, senkt es den Kopf zum Fressen oder schaut sich um
          const graze = s.rest * THREE.MathUtils.smoothstep(Math.sin(t * 0.45 + i * 2.1), 0.05, 0.5);
          const look = s.rest * (1 - graze) * Math.sin(t * 0.8 + i * 1.7) * 0.7;
          const bend = graze * (model.graze ?? (model.gait === 'walk' ? 1.75 : 0.5)) + Math.sin(step) * 0.05 * s.pace;
          for (const m of [head, glow]) if (m) place(m, i, 0, model.neck[0], model.neck[1], bend, look, 0);
        }
        if (legs)
          hips.forEach(([x, z], j) => {
            // gegenüberliegende Beine schwingen zusammen
            const phase = j === 0 || j === 3 ? 0 : Math.PI;
            const swing = Math.sin(step + phase) * 0.5 * s.pace;
            if (model.gait === 'crawl') place(legs, i * hips.length + j, x, 0, z, 0, (x < 0 ? Math.PI : 0) + swing * 1.4, 0);
            else place(legs, i * hips.length + j, x, 0, z, swing, 0, 0);
          });
      });
      for (const m of [body, head, glow, legs]) if (m) m.instanceMatrix.needsUpdate = true;
    });
  }

  for (const f of fauna.fly ?? []) {
    const model: Flyer = FLYERS[f.kind]();
    const flock: { x: number; y: number; z: number; r: number; a: number; dir: number; size: number }[] = [];
    let home: { x: number; z: number } | null = null;
    for (let i = 0; i < f.n; i++) {
      // Schmetterlinge zu viert an einer Stelle, Vögel in zwei Kreisen
      if (!home || i % (f.path === 'flutter' ? 4 : Math.ceil(f.n / 2)) === 0) home = world.find(rand, f.path === 'flutter' ? 1.4 : 4, f.path === 'flutter' ? 6 : 12, 0);
      if (!home) continue;
      flock.push({ x: home.x, z: home.z, y: world.ground(home.x, home.z) + between(...f.height), r: f.path === 'flutter' ? between(0.5, 1.1) : between(3.5, 6), a: rand() * 50, dir: i < f.n / 2 ? 1 : -1, size: f.size * between(0.85, 1.15) });
    }
    if (!flock.length) continue;
    const mat = model.glow ? world.glow : world.material;
    const tint = f.colors ? (i: number) => new THREE.Color(f.colors![i % f.colors!.length]) : undefined;
    const body = instances(model.body, mat, flock.length, false);
    const right = instances(model.wing, mat, flock.length, f.path === 'circle', tint);
    const left = instances(model.wing.clone().scale(-1, 1, 1), mat, flock.length, f.path === 'circle', tint);
    updates.push((t) => {
      flock.forEach((b, i) => {
        let x: number, y: number, z: number, yaw: number, roll = 0, flap: number;
        if (f.path === 'flutter') {
          const at = (s: number): [number, number, number] => [b.x + Math.sin(s * 0.53) * b.r + Math.sin(s * 1.31) * 0.35, b.y + Math.sin(s * 1.9) * 0.18 + Math.sin(s * 4.7) * 0.05, b.z + Math.cos(s * 0.41) * b.r + Math.cos(s * 1.13) * 0.35];
          const s = t + b.a, next = at(s + 0.05);
          [x, y, z] = at(s);
          yaw = Math.atan2(next[0] - x, next[2] - z);
          flap = Math.sin(s * model.flap * Math.PI * 2) * model.lift;
        } else {
          const a = b.a + (t * 0.32 * b.dir * 5) / b.r;
          x = b.x + Math.cos(a) * b.r;
          z = b.z + Math.sin(a) * b.r;
          y = b.y + Math.sin(t * 0.4 + i) * 0.5;
          yaw = b.dir > 0 ? -a : Math.PI - a;
          roll = b.dir * 0.25;
          // schlägt ein paarmal, gleitet dann
          const glide = THREE.MathUtils.smoothstep(Math.sin(t * 0.7 + i * 2.3), -0.2, 0.3);
          flap = Math.sin(t * model.flap * Math.PI * 2 + i) * model.lift * glide + 0.12;
        }
        root.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, roll, 'YXZ')), sc.setScalar(b.size));
        e.order = 'XYZ';
        body.setMatrixAt(i, root);
        place(right, i, 0, 0, 0, 0, 0, flap);
        place(left, i, 0, 0, 0, 0, 0, -flap);
      });
      for (const m of [body, right, left]) m.instanceMatrix.needsUpdate = true;
    });
  }

  const update = (t: number) => updates.forEach((f) => f(t));
  update(0);
  return { group, update, dispose: () => owned.forEach((o) => o.dispose()) };
}

// ---------- Wege ----------

interface Leg {
  from: number;
  walk: number;
  rest: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  len: number;
  /** Geländehöhe in gleichmäßigen Schritten entlang des Wegs */
  y: number[];
  yaw: number;
  gone: number;
}
interface Route {
  legs: Leg[];
  total: number;
  offset: number;
}

/** Rundweg aus geraden Stücken mit Pausen, bleibt immer neben der Bahn */
function makeRoute(home: { x: number; z: number }, roam: number, model: Walker, world: World, between: (a: number, b: number) => number): Route {
  const pts: [number, number][] = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI * 2) / n + between(-0.4, 0.4), r = roam * between(0.45, 1);
    const x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
    pts.push(world.clearance(x, z) > 0.8 ? [x, z] : [home.x, home.z]);
  }
  const legs: Leg[] = [];
  let at = 0, gone = 0;
  pts.forEach(([x0, z0], i) => {
    const [x1, z1] = pts[(i + 1) % n];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.05) return;
    const walk = len / model.speed, rest = between(...model.rest);
    const y = Array.from({ length: 7 }, (_, k) => world.ground(x0 + ((x1 - x0) * k) / 6, z0 + ((z1 - z0) * k) / 6));
    legs.push({ from: at, walk, rest, x0, z0, x1, z1, len, y, yaw: Math.atan2(x1 - x0, z1 - z0), gone });
    at += walk + rest;
    gone += len;
  });
  return { legs, total: at, offset: between(0, 100) };
}

/** Wo ist das Tier gerade? pace = 1 beim Laufen, rest = 1 beim Stehen (dazwischen weich) */
function follow(r: Route, t: number) {
  const at = (((t + r.offset) % r.total) + r.total) % r.total;
  let i = r.legs.length - 1;
  while (i > 0 && r.legs[i].from > at) i--;
  const l = r.legs[i], next = r.legs[(i + 1) % r.legs.length];
  const s = at - l.from, k = Math.min(1, s / l.walk);
  const f = k * 6, a = Math.min(5, Math.floor(f));
  const left = l.walk + l.rest - s;
  // am Ende der Pause in die neue Richtung drehen
  let turn = next.yaw - l.yaw;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const pace = Math.min(1, s / 0.3, Math.max(0, (l.walk - s) / 0.3));
  return {
    x: l.x0 + (l.x1 - l.x0) * k,
    y: l.y[a] + (l.y[a + 1] - l.y[a]) * (f - a),
    z: l.z0 + (l.z1 - l.z0) * k,
    yaw: l.yaw + turn * THREE.MathUtils.smoothstep(0.9 - left, 0, 0.9),
    gone: l.gone + l.len * k,
    pace,
    rest: Math.max(0, Math.min(1, (s - l.walk) / 0.6, (left - 0.9) / 0.5)),
  };
}

