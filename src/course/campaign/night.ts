import { finale, gap, go, green, hole, left, right, room, roomLeft, roomRight, thing } from './kit';

/** Zauberwald bei Nacht: Magnete, Trampoline, Strudel. Das verrückte Finale. */
export const NIGHT = () => [
  hole('Irrlichter', 3, 5, [go(16, { on: [thing('magnet', 6, -1.7), thing('magnet', 11, 1.7)] }), left(90, 5), go(3), green()]),
  hole('Pilzkreis', 3, 4, [
    go(5),
    room(9, 9, {
      on: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => thing('pin', 4.5 + Math.cos((i / 8 + 1 / 16) * Math.PI * 2) * 3, Math.sin((i / 8 + 1 / 16) * Math.PI * 2) * 3, { size: 0.35 })).concat(thing('trampoline', 4.5)),
    }),
    go(4),
    green(),
  ]),
  hole('Mondsichel', 4, 4.6, [go(5), go(3, { pipe: true }), left(180, 9, { pipe: true }), go(3, { pipe: true }), go(4), green(6, 6)]),
  hole('Hexentanz', 4, 4, [
    go(5),
    room(7, 7, { on: [thing('mill', 3.5, 0, { size: 5.6, speed: 1.1 })] }),
    go(4),
    room(7, 7, { on: [thing('mill', 3.5, 0, { size: 5.6, speed: -1.4 })] }),
    go(4),
    right(90, 4),
    go(2),
    green(),
  ]),
  hole('Sternschnuppe', 4, 4.8, [go(8, { on: [thing('launchpad', 6.8)] }), gap(5.5, 0), go(11, { on: [thing('launchpad', 9.6)] }), gap(5.5, 0), go(9), green(7, 7)]),
  hole('Nebelpfad', 5, 3.4, [go(5), left(60, 6, { walls: false }), right(120, 6, { walls: false }), left(120, 6, { walls: false }), right(60, 6, { walls: false }), go(4), green()]),
  hole('Kristallhöhle', 5, 4, [
    go(5),
    room(12, 9, { inner: [[3, -4.5, 3, 1.4], [6, -1.4, 6, 4.5], [9, -4.5, 9, 1.4]], on: [thing('pin', 4.5, 3.6), thing('pin', 7.5, -3.6)] }),
    go(4),
    green(),
  ]),
  hole(
    'Der Strudel',
    5,
    3.8,
    [
      go(5, { bridge: true }),
      go(4, { up: -0.6, bridge: true }),
      left(180, 6.5, { up: -1, bridge: true }),
      left(180, 6.5, { up: -1, bridge: true }),
      left(180, 6.5, { up: -1 }),
      go(6, { up: -1.4 }),
      go(4),
      green(),
    ],
    { y: 5 },
  ),
  hole(
    'Geisterstunde',
    6,
    4.6,
    [
      go(9, { on: [thing('magnet', 6, 1.6)] }),
      roomRight(8, 8, 5, { on: [thing('mill', 4.4, 0, { size: 5, speed: 1 })] }),
      go(6),
      go(3, { up: 0.8 }),
      gap(4, -0.8),
      go(7),
      right(90, 7, { pipe: true }),
      go(3, { pipe: true }),
      go(5, { on: [thing('gate', 2.5, 0, { size: 2, speed: 0.3 })] }),
      roomLeft(8, 8, 5, { on: [thing('pin', 2.6, -1.5), thing('pin', 2.6, 1.8), thing('pin', 5, 0, { size: 0.45 }), thing('pin', 6.6, 2.2)] }),
      finale('giantTree'),
      green(6, 6, [4, 1.3]),
    ],
    { boxes: true },
  ),
];
