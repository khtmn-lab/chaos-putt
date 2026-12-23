import { finale, gap, go, green, hole, left, right, room, roomRight, thing } from './kit';

/** Sommerwiese: der sanfte Einstieg. Mühlen, Hügel, Bumper und ein erster Sprung. */
export const MEADOW = () => [
  hole('Erster Abschlag', 3, 4, [go(8), left(45, 5), right(45, 5), go(4), green()]),
  hole('Bienenstock', 3, 4, [
    go(6),
    room(8.5, 8, {
      on: [thing('pin', 2.2, -1.6), thing('pin', 2.2, 1.6), thing('pin', 4.2, 0, { size: 0.45 }), thing('pin', 4.2, -2.8), thing('pin', 4.2, 2.8), thing('pin', 6.2, -1.6), thing('pin', 6.2, 1.6)],
    }),
    go(3),
    green(),
  ]),
  hole('Die Windmühlen', 3, 4, [go(9, { on: [thing('mill', 5.5)] }), right(90, 4), go(9, { on: [thing('mill', 4.5, 0, { speed: -1.7 })] }), green()]),
  hole('Hügelkuppe', 4, 4, [go(5), go(6, { up: 1.2 }), go(3), go(6, { up: -1.2 }), go(2), left(90, 4), go(4), green(6, 6, [4, -1.2])]),
  hole('Heuballen', 4, 5, [
    go(20, { on: [thing('block', 5, -1.4), thing('block', 8.5, 1.4), thing('block', 12, -1.4), thing('block', 15.5, 1.4)] }),
    right(90, 4.5),
    go(3),
    green(),
  ]),
  hole('Bachsprung', 4, 4, [go(9), go(3.5, { up: 0.9 }), gap(3.2, -0.7), go(9), left(90, 4), go(3), green()]),
  hole('Schneckenhaus', 5, 3.6, [go(4), left(180, 10), left(180, 7.6), left(90, 3.5), go(1.2), green(4.6, 4.6, [2.6, 0])]),
  hole(
    'Bergab-Slalom',
    4,
    4.4,
    [
      go(5),
      go(8, { up: -1.1, on: [thing('pin', 4, -0.9)] }),
      left(60, 7, { up: -0.6, on: [thing('pin', 4, 0.9)] }),
      right(120, 7, { up: -0.9, on: [thing('pin', 5, -0.9), thing('pin', 10, 0.8)] }),
      left(60, 7, { up: -0.4 }),
      go(4),
      green(6, 6, [4, 1.2]),
    ],
    { y: 3 },
  ),
  hole(
    'Über Stock und Stein',
    5,
    4.2,
    [
      go(8, { on: [thing('booster', 6)] }),
      go(11, { up: 2.4, walls: true }),
      right(90, 6, { walls: true }),
      go(7, { bridge: true, walls: true }),
      right(90, 6, { walls: true }),
      go(11, { up: -2.4 }),
      right(90, 5),
      go(4),
      roomRight(7, 7, 4.5, { on: [thing('pin', 3, 1.5), thing('pin', 4.5, -1.8), thing('pin', 5.6, 0.4)], shift: 0 }),
      finale('windmill', 11),
      green(4.5, 5),
    ],
    { boxes: true },
  ),
];
