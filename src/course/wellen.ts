// Hügelgrüns: kurze Bahnen, bei denen Hügel rund ums Loch den Putt in Kurven lenken.
import { gap, go, green, hole, left, right, thing } from './campaign/kit';
import type { Hill } from './mound';
import type { CourseDef } from './types';

const hill = (at: number, side: number, r: number, high: number, wide?: number): Hill => ({ at, side, r, high, wide });
/** Ring aus Hügeln um einen Punkt */
export const ring = (at: number, side: number, radius: number, n: number, r: number, high: number, turn = 0): Hill[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return hill(at + Math.cos(a) * radius, side + Math.sin(a) * radius, r, high);
  });

let holes: CourseDef['holes'] | null = null;

export const WELLEN: CourseDef = {
  id: 'wellen',
  name: 'Hügelgrüns',
  description: '9 Bahnen mit welligen Grüns',
  get holes() {
    return (holes ??= [
      hole('Kleiner Buckel', 2, 3.4, [go(4), green(8, 5.5, [6, 0], { hills: [hill(3.2, 0, 1.7, 0.32)] })]),
      hole('Rechtsdrall', 2, 3.4, [go(4), green(9.5, 6, [7, 0.9], { hills: [hill(4.4, -2.4, 3, 0.55)] })]),
      hole('Wellenbad', 3, 3.6, [go(4), green(11, 5.5, [8.8, 0], { hills: [hill(2.4, 0, 1.2, 0.26, 4), hill(4.8, 0, 1.2, 0.26, 4), hill(7, 0, 1, 0.2, 4)] })]),
      hole('Suppenteller', 3, 3.4, [go(5), right(90, 4), go(1.5), green(8, 7.4, [4.2, 0], { hills: ring(4.2, 0, 2.2, 8, 1.35, 0.3), crown: -0.18 })]),
      hole('Zipfelmütze', 3, 3.6, [go(5), left(90, 4), go(1.5), green(8.5, 7, [4.6, 0], { hills: [hill(4.6, 0, 2.8, 0.42)], crown: 0.38 })]),
      hole('Schlängelpfad', 3, 3.6, [go(4), green(12.5, 6, [10.4, 0.8], { hills: [hill(2.8, -1.5, 1.9, 0.5), hill(5.6, 1.5, 1.9, 0.5), hill(8.3, -1.5, 1.9, 0.5)] })]),
      hole('Kamelrücken', 3, 3.6, [go(5), go(2.6, { up: 0.6 }), gap(2, -0.6), go(4.5), green(8, 7, [6, 0], { hills: [hill(3, -1.25, 1.35, 0.5), hill(3, 1.25, 1.35, 0.5)] })]),
      hole('Buckelpiste', 3, 4, [
        go(4, { on: [thing('mill', 2.6)] }),
        green(12, 7, [9.6, -1.2], { hills: [2, 3.8, 5.6, 7.4].flatMap((at, row) => [-2.4, 0, 2.4].map((side) => hill(at, side + (row % 2 ? 1.2 : 0), 1, 0.24))) }),
      ]),
      hole('Hohe See', 4, 4, [
        go(5),
        right(90, 4.5),
        go(3),
        green(15, 9, [11.6, 1.6], { hills: [hill(3, -2, 2.4, 0.5), hill(5.6, 1.6, 2.2, -0.3), hill(7.6, -1.4, 2, 0.45), hill(8.4, 3.2, 1.8, 0.4), hill(12.6, -1.4, 2.2, 0.5)], crown: 0.16 }),
      ]),
    ]);
  },
};
