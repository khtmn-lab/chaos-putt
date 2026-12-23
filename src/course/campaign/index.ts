// Kampagnen: pro Landschaft 9 feste Löcher. Neue Kampagne = Datei mit 9 Löchern + Eintrag hier.
import type { CourseDef, HoleDef } from '../types';
import { AUTUMN } from './autumn';
import { DESERT } from './desert';
import { HARD } from './hard';
import { ISLAND } from './island';
import { buildHard } from './kit';
import { MEADOW } from './meadow';
import { NIGHT } from './night';
import { REEF } from './reef';
import { SAKURA } from './sakura';
import { VOLCANO } from './volcano';
import { WINTER } from './winter';

const PREFIX = 'campaign:';

/** Anhang der Kennung einer schweren Fassung */
const HARD_MARK = 'Hard';

function campaign(theme: string, name: string, build: () => HoleDef[], mark = ''): CourseDef {
  let holes: HoleDef[] | null = null;
  return {
    id: PREFIX + theme + mark,
    name,
    description: '9 Bahnen',
    theme,
    // erst beim ersten Zugriff bauen, das hält den Start der Seite schnell
    get holes() {
      return (holes ??= build());
    },
  };
}

const LIST: [theme: string, name: string, build: () => HoleDef[]][] = [
  ['meadow', 'Sommerwiese', MEADOW],
  ['autumn', 'Herbstwald', AUTUMN],
  ['winter', 'Winterwald', WINTER],
  ['island', 'Tropeninsel', ISLAND],
  ['desert', 'Wüstencanyon', DESERT],
  ['sakura', 'Kirschblütengarten', SAKURA],
  ['night', 'Zauberwald', NIGHT],
  ['volcano', 'Vulkan', VOLCANO],
  ['reef', 'Korallenriff', REEF],
];

/** Reihenfolge = Reihenfolge in der Auswahl */
export const CAMPAIGNS: CourseDef[] = LIST.map(([theme, name, build]) => campaign(theme, name, build));
/** Schwere Fassungen in derselben Reihenfolge, frei nach Gold in der normalen Kampagne */
export const HARD_CAMPAIGNS: CourseDef[] = LIST.map(([theme, name, build]) => campaign(theme, `${name} schwer`, () => buildHard(HARD[theme], build), HARD_MARK));

export const isCampaignId = (id: string | undefined) => !!id && id.startsWith(PREFIX);
export const getCampaign = (id: string | undefined) => [...CAMPAIGNS, ...HARD_CAMPAIGNS].find((c) => c.id === id);
/** Schwere Fassung zu einer normalen Kampagne und umgekehrt */
export const hardId = (id: string) => id + HARD_MARK;
export const isHardId = (id: string | undefined) => isCampaignId(id) && id!.endsWith(HARD_MARK);
export const normalId = (id: string) => (isHardId(id) ? id.slice(0, -HARD_MARK.length) : id);
