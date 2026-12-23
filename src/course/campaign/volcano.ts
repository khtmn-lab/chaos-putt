import { finale, gap, go, green, hole, left, right, room, roomLeft, roomRight, thing } from './kit';

/** Vulkan: Spalten im Boden, schmale Grate, Sprünge und ein Ausbruch. */
export const VOLCANO = () => [
  hole('Aschepfad', 4, 4.2, [go(6), right(90, 5), go(3), left(90, 5), go(4), green()]),
  hole('Lavaspalte', 4, 4, [go(5), room(9, 8, { pit: [3.4, -1.2, 6, 4], on: [thing('pin', 1.8, 2.6, { size: 0.45 }), thing('pin', 7.4, -2.6)] }), go(4), green()]),
  hole('Kraterrand', 5, 4.4, [go(5), go(5, { up: 1.2 }), right(180, 8, { walls: false }), go(5, { up: -1.2 }), go(3), green(6, 6)]),
  hole('Funkenflug', 4, 4.6, [go(9, { on: [thing('launchpad', 7.8)] }), gap(4, 1), go(10), right(90, 5), go(4, { up: -1 }), go(3), green(6, 6, [4, -1.2])]),
  hole('Erdbeben', 4, 4.6, [
    go(9, { on: [thing('gate', 6, 0, { size: 2.2, speed: 0.3 })] }),
    left(90, 5),
    go(9, { on: [thing('gate', 2.5, 0, { size: 2, speed: 0.38 }), thing('gate', 6.5, 0, { size: 2.2, speed: 0.24 })] }),
    right(90, 5),
    go(3),
    green(),
  ]),
  hole('Glutkammer', 4, 4, [
    go(5),
    roomRight(9, 9, 6.6, { pit: [2.8, -2.2, 5, 1.6], on: [thing('mill', 6.8, -1.2, { size: 3.4, speed: 0.9 })] }),
    go(4),
    roomLeft(7, 7, 4.6, { pit: [1.8, 1, 5.2, 3.5], on: [thing('pin', 5.4, -1.8)] }),
    go(3),
    green(),
  ]),
  hole('Eruption', 5, 3.8, [
    go(9, { on: [thing('booster', 7)] }),
    go(5, { up: 0.6 }),
    right(180, 5.8, { up: 1, bridge: true }),
    right(180, 5.8, { up: 1, bridge: true }),
    go(8, { bridge: true }),
    gap(4, -2.6),
    go(11),
    green(6, 6),
  ]),
  hole('Basaltsäulen', 4, 4, [
    go(5),
    roomRight(11, 9, 8.6, {
      on: [
        [2.4, -2.4], [2.4, 0.9], [2.4, 3.2], [4.5, -0.8], [4.5, 2.2], [4.5, -3.4], [6.6, -2.2], [6.6, 0.8], [6.6, 3.4], [8.8, -0.8],
      ].map(([a, s], i) => thing('post', a, s, { size: i % 2 ? 0.32 : 0.45 })),
    }),
    go(4),
    green(),
  ]),
  hole(
    'Herz des Vulkans',
    6,
    4.6,
    [
      go(9, { on: [thing('booster', 6)] }),
      go(3.5, { up: 0.9 }),
      gap(4.5, -0.9),
      go(8),
      right(90, 6),
      room(9, 9, { pit: [3, -1.6, 6, 1.6], on: [thing('mine', 4.5, -3), thing('pin', 7.6, 0, { size: 0.45 })] }),
      go(4),
      right(90, 6, { walls: false }),
      go(7, { bridge: true, on: [thing('gate', 4, 0, { size: 2, speed: 0.28 })] }),
      finale('volcano', 16),
      green(6, 6, [4, 1.3]),
    ],
    { boxes: true },
  ),
];
