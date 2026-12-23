import { finale, go, green, hole, left, right, roomLeft, thing } from './kit';

/** Herbstwald: Wellen, tiefer Boden, Tore und Wind. */
export const AUTUMN = () => [
  hole('Waldweg', 3, 4, [go(6), left(60, 6), right(120, 6), left(60, 6), go(3), green()]),
  hole('Laubhaufen', 3, 4.4, [
    go(6),
    go(3, { surface: 'sand' }),
    go(4),
    right(90, 5),
    go(3, { surface: 'sand' }),
    go(4),
    green(6, 6, [4, 0], { patches: [['sand', [1.2, -3, 2.4, 0.2]]] }),
  ]),
  hole('Fassrollen', 4, 4.6, [go(18, { on: [thing('beer', 6, -1.1), thing('block', 6, 1.3, { size: 2 }), thing('beer', 13, 1.1)] }), right(180, 5.5), go(8, { on: [thing('beer', 4, -1.1)] }), green()]),
  hole('Drei Wellen', 3, 4, [
    go(6),
    go(3.5, { up: 0.6 }), go(3.5, { up: -0.6 }),
    go(3.5, { up: 0.8 }), go(3.5, { up: -0.8 }),
    go(4, { up: 1 }), go(4, { up: -1 }),
    go(4),
    green(),
  ]),
  hole('Scheunentore', 4, 4.4, [
    go(16, { on: [thing('gate', 6, 0, { size: 2, speed: 0.22 }), thing('gate', 11, 0, { size: 2.2, speed: 0.3 })] }),
    left(90, 4.5),
    go(6, { on: [thing('gate', 3, 0, { size: 1.8, speed: 0.36 })] }),
    green(),
  ]),
  hole('Kürbisfeld', 3, 4, [
    go(5),
    roomLeft(11, 9, 8.5, {
      on: [
        thing('pin', 2.6, -1.6, { size: 0.55 }), thing('pin', 3.4, 2.2, { size: 0.7 }), thing('pin', 5.4, 0, { size: 0.75 }),
        thing('pin', 6, -3, { size: 0.5 }), thing('pin', 7.8, 2.6, { size: 0.5 }), thing('pin', 9.4, 0.4, { size: 0.6 }),
      ],
    }),
    go(4),
    green(),
  ]),
  hole('Holzsteg', 4, 3.6, [
    go(6),
    go(5, { up: 1.3 }),
    go(9, { walls: false, bridge: true }),
    right(90, 6, { walls: false, bridge: true }),
    go(4, { bridge: true }),
    go(5, { up: -1.3 }),
    go(3),
    green(),
  ]),
  hole('Erntekreis', 4, 4, [go(6), roomLeft(9, 9, 6.4, { on: [thing('mill', 4.5, 0, { size: 7.6, speed: 0.75 }), thing('pin', 1.5, -3.6), thing('pin', 1.5, 3.6), thing('pin', 7.5, 3.6), thing('pin', 7.5, -3.6)] }), go(4), right(90, 4), go(2), green()]),
  hole(
    'Herbststurm',
    6,
    4.4,
    [
      go(9),
      left(90, 6),
      go(11, { walls: false, on: [thing('fan', 5.5, 4.6, { yaw: 90 })] }),
      right(90, 6),
      go(4, { up: 0.8 }), go(4, { up: -0.8 }),
      go(5, { on: [thing('movingwall', 2.5)] }),
      right(90, 6),
      go(4, { surface: 'sand' }),
      finale('barn'),
      green(6, 6, [4, 1.3]),
    ],
    { boxes: true },
  ),
];
