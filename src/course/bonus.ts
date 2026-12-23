// Geheimes zehntes Loch jeder Kampagne: offen, sobald alle neun versteckten Golfbälle gefunden sind.
import { gap, go, green, hole, left, right, room, thing } from './campaign/kit';
import { normalId } from './campaign';
import type { Hill } from './mound';
import type { CourseDef, HoleDef } from './types';
import { ring } from './wellen';

const PREFIX = 'bonus:';
const hill = (at: number, side: number, r: number, high: number, wide?: number): Hill => ({ at, side, r, high, wide });

const HOLES: Record<string, () => HoleDef> = {
  // Lauter Maulwurfshügel
  meadow: () =>
    hole('Maulwurfsparty', 4, 4, [
      go(6),
      right(90, 4.5),
      room(11, 8, { hills: [2, 4.4, 6.8, 9].flatMap((at, row) => [-2.6, 0, 2.6].map((side) => hill(at, side + (row % 2 ? 1.1 : -0.3), 0.85, 0.3))) }),
      left(90, 4.5),
      go(2),
      green(7.5, 6.5, [5, 0], { hills: [hill(2.6, -1.3, 1, 0.32), hill(2.6, 1.3, 1, 0.32), hill(6.4, 0, 0.9, 0.3)] }),
    ]),
  autumn: () =>
    hole(
      'Die lange Laubrutsche',
      4,
      4,
      [go(5), go(12, { up: -1.5, pipe: true }), left(90, 7, { up: -0.8, pipe: true }), go(8, { up: -0.7, pipe: true }), go(4), green(9, 7, [6.2, 0], { hills: [hill(3, 0, 1.6, 0.35, 2.4)], crown: 0.15 })],
      { y: 3 },
    ),
  winter: () =>
    hole('Eisbuckel', 4, 4.2, [
      go(5),
      left(90, 5.5, { surface: 'ice' }),
      go(9, { surface: 'ice', on: [thing('pin', 3, -0.9), thing('pin', 6, 0.9)] }),
      right(90, 5.5, { surface: 'ice' }),
      go(3),
      green(9, 7, [6, 0], { hills: [hill(6, 0, 2.7, 0.4)], crown: 0.36 }),
    ]),
  island: () =>
    hole('Schatzbucht', 4, 4, [
      go(8),
      go(3, { up: 0.8 }),
      gap(2.6, -0.8),
      go(6),
      room(7.5, 7.5, { pit: [2.6, -1.4, 5.2, 1.4] }),
      go(3),
      green(8, 7.4, [4.4, 0], { hills: ring(4.4, 0, 2.2, 8, 1.35, 0.3), crown: -0.18 }),
    ]),
  desert: () =>
    hole('Dünenmeer', 4, 4, [
      go(4),
      room(15, 9, { hills: [hill(3.4, -1.4, 2, 0.5, 1.6), hill(7, 1.6, 2, 0.55, 1.6), hill(10.8, -1.2, 2, 0.5, 1.6)] }),
      go(3),
      right(90, 4.5),
      go(2),
      green(7.5, 6.5, [5.2, 1], { hills: [hill(2.8, 0.6, 1.6, 0.35, 1.4)] }),
    ]),
  sakura: () =>
    hole('Der stille Garten', 4, 3.8, [
      go(5),
      room(9, 8, { patches: [['sand', [2, -4, 7, -1.3]], ['sand', [2, 1.3, 7, 4]]], on: [thing('post', 3.2, 0.5, { size: 0.3 }), thing('post', 5.6, -0.5, { size: 0.3 })] }),
      left(90, 4.5),
      right(90, 4.5),
      go(2),
      green(9, 7, [6.4, -1], { hills: [hill(3.4, 1.4, 2.2, 0.42), hill(4.4, -2.4, 1.4, 0.3)] }),
    ]),
  night: () =>
    hole('Irrlichterweg', 4, 4, [
      go(5),
      right(90, 5),
      go(8, { on: [thing('magnet', 4, 1.1)] }),
      left(180, 5),
      go(5, { on: [thing('mill', 2.5)] }),
      green(9, 7.4, [6, 0], { hills: ring(6, 0, 2.3, 3, 1.7, 0.42, 0.5) }),
    ]),
  volcano: () =>
    hole('Am Kraterrand', 5, 4, [
      go(6, { on: [thing('booster', 4.4)] }),
      left(180, 7, { up: 1.3 }),
      go(6, { up: 0.4 }),
      go(3),
      green(10, 9, [5.4, 0], { hills: ring(5.4, 0, 2.7, 10, 1.5, 0.36), crown: -0.25 }),
    ]),
  reef: () =>
    hole('Perlentaucher', 4, 4, [
      go(5),
      right(90, 6, { pipe: true }),
      left(90, 6, { pipe: true }),
      go(4),
      green(12, 8, [9.4, 0], { hills: [hill(2.2, 0, 1.1, 0.24, 5), hill(4.4, 0, 1.1, 0.28, 5), hill(6.6, 0, 1.1, 0.24, 5)] }),
    ]),
};

export const bonusId = (campaign: string) => PREFIX + normalId(campaign).replace('campaign:', '');
export const isBonusId = (id: string | undefined) => !!id && id.startsWith(PREFIX);

export const BONUS: CourseDef[] = Object.entries(HOLES).map(([theme, build]) => {
  let holes: HoleDef[] | null = null;
  return {
    id: PREFIX + theme,
    name: 'Geheimes Loch',
    description: '1 Bahn',
    theme,
    get holes() {
      return (holes ??= [build()]);
    },
  };
});

/** Geheimes Loch einer Kampagne */
export const bonusFor = (campaign: string) => BONUS.find((c) => c.id === bonusId(campaign))!;
