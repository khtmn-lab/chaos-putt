import { bumper, floor, slopeWall, spinner, straight, walls } from './builder';
import { gap, go, green, hole, left, right, room, thing } from './campaign/kit';
import type { CourseDef, Vec3 } from './types';

export const CLASSIC: CourseDef = {
  id: 'classic',
  name: 'Klassisch',
  description: '9 kurze Bahnen',
  holes: [
    {
      name: 'Aufwärmen',
      par: 2,
      start: [0, 0, 5],
      cup: [0, 0, -5],
      pieces: [floor(-1.5, -6.5, 1.5, 6.5), ...walls([[-1.5, 6.5], [1.5, 6.5], [1.5, -6.5], [-1.5, -6.5]])],
    },
    {
      name: 'Um die Ecke',
      par: 3,
      start: [0, 0, 4.5],
      cup: [7.5, 0, -4.5],
      pieces: [
        floor(-1.5, -3, 1.5, 6),
        floor(-1.5, -6, 9, -3),
        ...walls([[-1.5, 6], [1.5, 6], [1.5, -3], [9, -3], [9, -6], [-1.5, -6]]),
        bumper(1.5, 0, -4.5, 0.35),
      ],
    },
    {
      name: 'Die Mühle',
      par: 3,
      start: [0, 0, 8],
      cup: [0, 0, -8],
      pieces: [
        floor(-1.5, -9.5, 1.5, 9.5),
        ...walls([[-1.5, 9.5], [1.5, 9.5], [1.5, -9.5], [-1.5, -9.5]]),
        spinner(0, 0, 0, 2.7, 1.4),
        spinner(0, 0, -4.5, 2.7, -2.0),
      ],
    },
    {
      name: 'Bergauf',
      par: 3,
      start: [0, 0, 6.5],
      cup: [0, 0.9, -7.5],
      pieces: [
        floor(-1.75, 0, 1.75, 8),
        // Rampe als eigenes Bauteil: straight() erzeugt die Schräge automatisch aus den Höhen
        ...rampWithWalls(),
        floor(-1.75, -9, 1.75, -3, 0.9),
        ...walls([[-1.75, 0], [-1.75, 8], [1.75, 8], [1.75, 0]], 0.4, 0, false),
        ...walls([[1.75, -3], [1.75, -9], [-1.75, -9], [-1.75, -3]], 0.4, 0.9, false),
      ],
    },
    {
      name: 'Flipper',
      par: 3,
      start: [0, 0, 5],
      cup: [0, 0, -4.8],
      pieces: [
        floor(-4, -6, 4, 6),
        ...walls([[-4, 6], [4, 6], [4, -6], [-4, -6]]),
        bumper(0, 0, 1.5, 0.45),
        bumper(-1.6, 0, -0.5, 0.45),
        bumper(1.6, 0, -0.5, 0.45),
        bumper(0, 0, -2.6, 0.45),
        bumper(-2.6, 0, -3.5, 0.35),
        bumper(2.6, 0, -3.5, 0.35),
      ],
    },
    hole('Der Sprung', 3, 3, [go(6), go(2.6, { up: 0.7 }), gap(2, -0.7), go(5), green(4.5, 4.5)]),
    hole('Schiebetore', 3, 3.4, [go(11, { on: [thing('gate', 4, 0, { size: 1.5, speed: 0.25 }), thing('gate', 8, 0, { size: 1.6, speed: 0.33 })] }), green(4.5, 4.5)]),
    hole('Inselputt', 4, 3, [go(4), room(7, 6.5, { pit: [2.2, -1.6, 4.8, 1.6] }), go(2), green(4, 4.5)]),
    hole('Schlusskurve', 3, 3.2, [go(5, { on: [thing('booster', 3.4)] }), left(90, 4), go(2.5, { surface: 'sand' }), go(2), right(90, 4, { on: [thing('pin', 3.2, 0.5)] }), go(2), green(4.5, 5, [2.8, 1])]),
  ],
};

function rampWithWalls() {
  const a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0.9, -3];
  return [...straight(a, b, { width: 3.5, walls: 'none' }), slopeWall(-1.75, a, b), slopeWall(1.75, a, b)];
}
