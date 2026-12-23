import { finale, gap, go, green, hole, left, right, roomLeft, roomRight, thing } from './kit';

/** Wüstencanyon: Sand, Öl, Panzer und Abrissbirnen. */
export const DESERT = () => [
  hole('Erste Düne', 2, 4.4, [go(6), go(4, { up: 0.8 }), go(4, { up: -0.8 }), go(3, { surface: 'sand' }), go(4), green()]),
  hole('Kakteenallee', 4, 4.6, [
    go(16, { on: [thing('post', 4, 0, { size: 0.35 }), thing('post', 6.5, -1.3), thing('post', 6.5, 1.3), thing('post', 9, 0, { size: 0.35 }), thing('post', 11.5, -1.3), thing('post', 11.5, 1.3)] }),
    left(90, 4.6),
    go(4),
    green(),
  ]),
  hole('Der Canyon', 4, 4.4, [go(5), go(4, { pipe: true }), right(90, 7, { pipe: true }), left(90, 7, { pipe: true }), go(4, { pipe: true }), go(4), green()]),
  hole('Treibsand', 3, 4.6, [
    go(6),
    go(4, { surface: 'sand', on: [thing('booster', 2, -1.4)] }),
    go(4),
    right(90, 5),
    go(2.5, { surface: 'sticky', on: [thing('booster', 1.2, 1.4)] }),
    go(5),
    green(6, 6, [4, -1.4]),
  ]),
  hole('Ölquelle', 4, 4.6, [go(6), go(4, { surface: 'oil' }), left(90, 7, { walls: true }), go(3), go(3, { surface: 'oil' }), left(90, 7), go(4), green(6, 6)]),
  hole('Minenfeld', 3, 4, [
    go(5),
    roomRight(10, 8, 7.6, {
      on: [thing('mine', 2.6, -1.4), thing('mine', 2.6, 1.6), thing('mine', 4.6, 0.2), thing('mine', 5, -2.8), thing('mine', 5.2, 2.8), thing('mine', 7.2, -1.4), thing('mine', 7.4, 1.4)],
    }),
    go(4),
    green(),
  ]),
  hole('Panzerpass', 4, 5, [go(8), go(14, { on: [thing('tanks', 7)] }), go(3), left(90, 5), go(4), green(6, 6)]),
  hole('Abrissgelände', 4, 5, [
    go(9, { on: [thing('wrecker', 7)] }),
    go(8, { on: [thing('wrecker', 6)] }),
    roomLeft(8, 8, 5, { on: [thing('block', 3, 0), thing('block', 6.2, -1.4, { yaw: 40 }), thing('post', 4, 2.6)] }),
    go(4),
    green(),
  ]),
  hole(
    'Wüstenrallye',
    5,
    4.6,
    [
      go(9, { on: [thing('booster', 6)] }),
      left(90, 8),
      go(8, { on: [thing('booster', 4)] }),
      go(3.5, { up: 0.9 }),
      gap(5, -0.9),
      go(12),
      left(90, 7, { pipe: true }),
      go(3, { pipe: true }),
      go(5),
      go(3, { surface: 'sand' }),
      finale('mesa', 15),
      green(6, 6, [4, 1.4]),
    ],
    { boxes: true },
  ),
];
