import { bumper, floor, spinner, straight, wall, walls } from './builder';
import type { CourseDef } from './types';

export const CLASSIC: CourseDef = {
  id: 'classic',
  name: 'Klassisch',
  description: '5 kurze Bahnen, ideal zum Aufwärmen',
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
  ],
};

function rampWithWalls() {
  return [...straight([0, 0, 0], [0, 0.9, -3], { width: 3.5, walls: 'none' }), wall(-1.75, 0, -1.75, -3, 1.3), wall(1.75, 0, 1.75, -3, 1.3)];
}
