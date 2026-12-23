// Einstiegsloch: ein kurzes Loch, an dem man alles Wichtige einmal ausprobiert. Die Hinweise dazu stehen in lessons.ts.
import { gap, go, green, hole, left, thing } from './campaign/kit';
import type { CourseDef } from './types';

export const EINSTIEG: CourseDef = {
  id: 'einstieg',
  name: 'Einstieg',
  description: '1 Loch zum Lernen',
  theme: 'meadow',
  holes: [
    hole('Erste Schritte', 5, 3.6, [
      go(7),
      left(90, 4.5),
      go(7, { on: [thing('booster', 3.4)] }),
      go(2.6, { up: 0.7 }),
      gap(2, -0.7),
      go(4.5),
      go(2.2, { surface: 'sand' }),
      go(2),
      green(5, 5.5, [3.2, 0.8]),
    ]),
  ],
};
