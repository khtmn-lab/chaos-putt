// Die Landschaften. Neue Landschaft = neuer Eintrag hier, sie kommt dann automatisch in die Rotation.
import { placesOf } from './ball-places';
import { hash, mulberry } from './geo';
import type { LandmarkKind } from './landmarks';
import type { PondLife } from './life';
import type { PropKind } from './plants';

/** [Art, Gewicht] */
type Mix = [PropKind, number][];

export interface Theme {
  id: string;
  name: string;
  sky: { horizon: number; top: number; stars?: boolean; orb?: { color: number; size: number } };
  fog: [near: number, far: number];
  hemi: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number };
  /** Drei Töne des Bodens, werden fleckig gemischt */
  ground: [number, number, number];
  /** hills = Hügel, dunes = sanfte Dünen, island = ringsum Meer */
  shape: 'hills' | 'dunes' | 'island';
  /** Anteil der Rasterzellen mit Baum im dichten Wald bzw. auf Lichtungen */
  forest: [dense: number, sparse: number];
  trees: Mix;
  treeScale?: number;
  under: Mix;
  grass: PropKind;
  /** Kleines in Grüppchen nah an der Bahn */
  patches: PropKind[];
  /** Möbel und Figuren am Bahnrand */
  wayside: PropKind[];
  landmarks: LandmarkKind[];
  /** glow = leuchtet selbst (Lava) */
  pond?: { water: number; rim: PropKind; lilies?: number; glow?: boolean; life?: PondLife };
  /** Rollende Steppenläufer */
  tumbleweeds?: number;
  /** Schwärme, die neben der Bahn kreisen */
  swimmers?: { kind: PropKind; groups: number; size: number; height: [min: number, max: number]; speed: number }[];
  /** Unter Wasser: Lichtstrahlen von oben und Lichtnetz auf dem Boden */
  underwater?: boolean;
  clouds?: number;
  ridge: { kind: 'hills' | 'peaks' | 'mesas' | 'volcanoes' | 'none'; color: number; cap?: number };
  weather?: 'snow' | 'leaves' | 'petals' | 'fireflies' | 'dust' | 'embers' | 'bubbles';
}

export const THEMES: Theme[] = [
  {
    id: 'meadow',
    name: 'Sommerwiese',
    sky: { horizon: 0xd6eefc, top: 0x4fa8ef },
    fog: [50, 160],
    hemi: { sky: 0xffffff, ground: 0x4a7a44, intensity: 1.25 },
    sun: { color: 0xffffff, intensity: 2.2 },
    ground: [0x6f9f52, 0x7cab5a, 0x628f49],
    shape: 'hills',
    forest: [0.8, 0.14],
    trees: [['oak', 5], ['pine', 3], ['birch', 2]],
    under: [['bush', 5], ['rock', 1.2], ['fern', 1.5]],
    grass: 'grass',
    patches: ['flowers', 'flowers', 'mushroom'],
    wayside: ['bench', 'fence', 'fence', 'lamp', 'sign', 'beehive', 'bale', 'well', 'wheelbarrow', 'picnic', 'haycart'],
    landmarks: ['windmill', 'barn', 'farmhouse'],
    pond: { water: 0x4fa3c0, rim: 'rock', lilies: 0x5da84f, life: 'duck' },
    clouds: 0xffffff,
    ridge: { kind: 'hills', color: 0x86b88c },
  },
  {
    id: 'autumn',
    name: 'Herbstwald',
    sky: { horizon: 0xf8e6cc, top: 0x7fb2d9, orb: { color: 0xfff0c8, size: 16 } },
    fog: [40, 145],
    hemi: { sky: 0xfff3e0, ground: 0x7a5a34, intensity: 1.2 },
    sun: { color: 0xffe0b0, intensity: 2.3 },
    ground: [0x9a8a48, 0xb09a50, 0x857a42],
    shape: 'hills',
    forest: [0.88, 0.2],
    trees: [['autumnOak', 7], ['autumnBirch', 3], ['autumnPine', 1.6]],
    under: [['autumnBush', 4], ['mossRock', 1.5], ['mushroom', 1]],
    grass: 'autumnGrass',
    patches: ['leaves', 'leaves', 'leaves', 'mushroom'],
    wayside: ['pumpkins', 'pumpkins', 'bale', 'logs', 'bench', 'lamp', 'sign', 'scarecrow', 'leafbarrow', 'haycart'],
    landmarks: ['barn', 'farmhouse', 'windmill'],
    pond: { water: 0x5f93a0, rim: 'mossRock', lilies: 0xc99a3a, life: 'duck' },
    clouds: 0xfff4e4,
    ridge: { kind: 'hills', color: 0xc79a68 },
    weather: 'leaves',
  },
  {
    id: 'winter',
    name: 'Winterwald',
    sky: { horizon: 0xe6f0f7, top: 0x86b4dc },
    fog: [35, 135],
    hemi: { sky: 0xeaf4ff, ground: 0x9db4c8, intensity: 1.15 },
    sun: { color: 0xfff4e6, intensity: 1.9 },
    ground: [0xe4edf3, 0xf1f6f9, 0xd3e1eb],
    shape: 'hills',
    forest: [0.84, 0.22],
    trees: [['snowPine', 8], ['bareTree', 1.5]],
    under: [['snowBush', 4], ['snowRock', 1.6]],
    grass: 'frostGrass',
    patches: ['frostGrass'],
    wayside: ['snowman', 'snowman', 'presents', 'lamp', 'lamp', 'snowBench', 'fence', 'sled'],
    landmarks: ['cabin', 'xmasTree', 'chapel'],
    pond: { water: 0xb5dbea, rim: 'snowRock', life: 'skater' },
    clouds: 0xf4f8fb,
    ridge: { kind: 'peaks', color: 0x9fb8cf, cap: 0xf8fbfd },
    weather: 'snow',
  },
  {
    id: 'island',
    name: 'Tropeninsel',
    sky: { horizon: 0xcdf1f7, top: 0x2f9be6, orb: { color: 0xfffbe2, size: 14 } },
    fog: [70, 230],
    hemi: { sky: 0xffffff, ground: 0xc9b27a, intensity: 1.3 },
    sun: { color: 0xfff6e0, intensity: 2.4 },
    ground: [0xe6d2a0, 0xeedcae, 0xd9c48e],
    shape: 'island',
    forest: [0.5, 0.18],
    trees: [['palm', 1]],
    under: [['fern', 4], ['beachRock', 1.5], ['beachGrass', 2]],
    grass: 'beachGrass',
    patches: ['hibiscus', 'starfish', 'starfish'],
    wayside: ['umbrella', 'umbrella', 'surfboards', 'torch', 'torch', 'rowboat'],
    landmarks: ['beachHut', 'lighthouse', 'stiltHouse'],
    clouds: 0xffffff,
    ridge: { kind: 'none', color: 0 },
  },
  {
    id: 'desert',
    name: 'Wüstencanyon',
    sky: { horizon: 0xfbe3c4, top: 0x5aa6d8, orb: { color: 0xfff3cc, size: 15 } },
    fog: [60, 190],
    hemi: { sky: 0xfff4e4, ground: 0xb97a4a, intensity: 1.2 },
    sun: { color: 0xffe8c4, intensity: 2.4 },
    ground: [0xd9a368, 0xe3b27a, 0xc98f58],
    shape: 'dunes',
    forest: [0.34, 0.1],
    trees: [['cactus', 6], ['deadTree', 1]],
    under: [['dryBush', 3], ['barrel', 1.6], ['redRock', 3]],
    grass: 'desertGrass',
    patches: ['desertGrass'],
    wayside: ['skull', 'wheel', 'sign', 'torch', 'barrel', 'wagon'],
    landmarks: ['mesa', 'saloon', 'windpump'],
    tumbleweeds: 5,
    pond: { water: 0x3fa7a8, rim: 'palm' },
    ridge: { kind: 'mesas', color: 0xd48f62 },
    weather: 'dust',
  },
  {
    id: 'sakura',
    name: 'Kirschblütengarten',
    sky: { horizon: 0xfdeaf0, top: 0x8cbfe8 },
    fog: [42, 150],
    hemi: { sky: 0xfff6fa, ground: 0x6b8a55, intensity: 1.25 },
    sun: { color: 0xfff0e8, intensity: 2.1 },
    ground: [0x7fae62, 0x92bd70, 0x70a058],
    shape: 'hills',
    forest: [0.74, 0.18],
    trees: [['cherry', 7], ['bamboo', 2.5], ['pine', 1]],
    under: [['azalea', 5], ['mossRock', 2]],
    grass: 'zenGrass',
    patches: ['tulips', 'tulips'],
    wayside: ['stoneLantern', 'stoneLantern', 'redLantern', 'redLantern', 'bench', 'hanami'],
    landmarks: ['torii', 'pagoda', 'teahouse'],
    pond: { water: 0x5fb0b5, rim: 'mossRock', lilies: 0x6fb45c, life: 'koi' },
    clouds: 0xfffafc,
    ridge: { kind: 'peaks', color: 0xb4c3dd, cap: 0xfdfbff },
    weather: 'petals',
  },
  {
    id: 'night',
    name: 'Zauberwald',
    sky: { horizon: 0x3d5a8c, top: 0x131c44, stars: true, orb: { color: 0xf3f1dc, size: 20 } },
    fog: [30, 130],
    hemi: { sky: 0xa9c4ff, ground: 0x3c4f7c, intensity: 1.35 },
    sun: { color: 0xcfdcff, intensity: 1.5 },
    ground: [0x3b6672, 0x457580, 0x335a6b],
    shape: 'hills',
    forest: [0.85, 0.16],
    trees: [['nightPine', 6], ['nightOak', 4]],
    under: [['nightBush', 4], ['nightRock', 1.5], ['glowshroom', 2], ['crystal', 1]],
    grass: 'nightGrass',
    patches: ['glowshroom'],
    wayside: ['lamp', 'lamp', 'crystal', 'glowshroom', 'stoneLantern', 'cauldron'],
    landmarks: ['wizardTower', 'treehouse', 'stoneCircle'],
    pond: { water: 0x3f8fb8, rim: 'nightRock', lilies: 0x3f8a80, life: 'swan' },
    ridge: { kind: 'peaks', color: 0x31477a, cap: 0x5f7cb0 },
    weather: 'fireflies',
  },
  {
    id: 'volcano',
    name: 'Vulkan',
    sky: { horizon: 0xe0704a, top: 0x2e1a35, orb: { color: 0xffc27a, size: 24 } },
    fog: [38, 150],
    hemi: { sky: 0xffc9ad, ground: 0x6a3a38, intensity: 1.25 },
    sun: { color: 0xffc090, intensity: 2.1 },
    ground: [0x3b3740, 0x4b444c, 0x2c2932],
    shape: 'hills',
    forest: [0.5, 0.14],
    trees: [['basalt', 5], ['charTree', 4], ['emberTree', 1.6]],
    under: [['blackRock', 3], ['lavaRock', 2.4], ['emberBush', 2.4], ['obsidian', 1.2]],
    grass: 'ashGrass',
    patches: ['fireLily', 'ashGrass', 'fireLily'],
    wayside: ['brazier', 'brazier', 'lavaRock', 'obsidian', 'mineCart', 'skull', 'anvil'],
    landmarks: ['volcano', 'forge', 'dragon', 'lavaGate'],
    pond: { water: 0xff7a1e, rim: 'blackRock', glow: true, life: 'bubble' },
    clouds: 0x5a3a42,
    ridge: { kind: 'volcanoes', color: 0x4a2a35, cap: 0xffa040 },
    weather: 'embers',
  },
  {
    id: 'reef',
    name: 'Korallenriff',
    sky: { horizon: 0x6fcfe0, top: 0x1c78c4 },
    fog: [20, 105],
    hemi: { sky: 0xd8fbff, ground: 0x6fa5a8, intensity: 1.35 },
    sun: { color: 0xf0ffff, intensity: 1.9 },
    ground: [0xdccf9f, 0xe8deb4, 0xc3bd95],
    shape: 'dunes',
    forest: [0.72, 0.24],
    trees: [['kelp', 5], ['staghorn', 3.2], ['tableCoral', 2.2], ['tubeSponge', 1.6]],
    treeScale: 1.35,
    under: [['fanCoral', 2.4], ['brainCoral', 2], ['anemone', 2.4], ['reefRock', 1.8]],
    grass: 'seaGrass',
    patches: ['starfish', 'seaStars', 'starfish', 'anemone'],
    wayside: ['chest', 'clam', 'clam', 'amphora', 'anchor', 'tubeSponge'],
    landmarks: ['shipwreck', 'submarine', 'coralArch', 'sunkenTemple'],
    swimmers: [
      { kind: 'fish', groups: 12, size: 12, height: [1.2, 3.8], speed: 1.3 },
      { kind: 'jelly', groups: 6, size: 3, height: [2.6, 6], speed: 0.12 },
      { kind: 'turtle', groups: 2, size: 1, height: [3.5, 5], speed: 0.8 },
      { kind: 'manta', groups: 2, size: 1, height: [3.2, 4.6], speed: 0.9 },
      { kind: 'seahorse', groups: 4, size: 2, height: [1, 1.8], speed: 0.1 },
    ],
    underwater: true,
    ridge: { kind: 'hills', color: 0x3f9dbd },
    weather: 'bubbles',
  },
];

/** Welche Landschaft mit welcher Verteilung gebaut wird */
export interface SceneryPick {
  theme: Theme;
  seed: number;
  /** Strecken-Editor: weniger Pflanzen, damit das Ziehen flüssig bleibt */
  light?: boolean;
  /** Hier liegt ein versteckter Golfball: Platz freihalten */
  keep?: [x: number, z: number][];
}

/**
 * Landschaft für Bahn/Runde Nr. index einer Partie: gemischte Reihenfolge ohne Wiederholung,
 * erst nach allen Landschaften geht es von vorn los. Gleicher seed = gleiche Landschaft bei allen Spielern.
 */
export function pickScenery(seed: number, index: number, avoid: string[] = []): SceneryPick {
  const rand = mulberry(hash(seed, 4711));
  const order = [...THEMES];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const fits = order.filter((t) => !avoid.includes(t.id));
  return { theme: fits[index % fits.length], seed: hash(seed, index) };
}

/** Feste Landschaft für Loch Nr. index einer Kampagne: sieht jedes Mal gleich aus */
export function campaignScenery(themeId: string, index: number): SceneryPick {
  const t = Math.max(0, THEMES.findIndex((x) => x.id === themeId));
  return { theme: THEMES[t], seed: hash(9001, t, index), keep: placesOf(themeId, index) };
}

export const EDITOR_SCENERY: SceneryPick = { theme: THEMES[0], seed: 1, light: true };

/** Schlanke Ansicht einer Landschaft für den Editor; ohne feste Wahl die Sommerwiese */
export const editorScenery = (themeId: string | undefined): SceneryPick => ({ ...EDITOR_SCENERY, theme: THEMES.find((t) => t.id === themeId) ?? THEMES[0] });
