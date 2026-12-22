// Kampagnen: pro Landschaft 9 feste Löcher. Neue Kampagne = Datei mit 9 Löchern + Eintrag hier.
import type { CourseDef, HoleDef } from '../types';
import { AUTUMN } from './autumn';
import { DESERT } from './desert';
import { ISLAND } from './island';
import { MEADOW } from './meadow';
import { NIGHT } from './night';
import { REEF } from './reef';
import { SAKURA } from './sakura';
import { VOLCANO } from './volcano';
import { WINTER } from './winter';

const PREFIX = 'campaign:';

function campaign(theme: string, name: string, build: () => HoleDef[]): CourseDef {
  let holes: HoleDef[] | null = null;
  return {
    id: PREFIX + theme,
    name,
    description: '9 Bahnen',
    theme,
    // erst beim ersten Zugriff bauen, das hält den Start der Seite schnell
    get holes() {
      return (holes ??= build());
    },
  };
}

/** Reihenfolge = Reihenfolge in der Auswahl */
export const CAMPAIGNS: CourseDef[] = [
  campaign('meadow', 'Sommerwiese', MEADOW),
  campaign('autumn', 'Herbstwald', AUTUMN),
  campaign('winter', 'Winterwald', WINTER),
  campaign('island', 'Tropeninsel', ISLAND),
  campaign('desert', 'Wüstencanyon', DESERT),
  campaign('sakura', 'Kirschblütengarten', SAKURA),
  campaign('night', 'Zauberwald', NIGHT),
  campaign('volcano', 'Vulkan', VOLCANO),
  campaign('reef', 'Korallenriff', REEF),
];

export const isCampaignId = (id: string | undefined) => !!id && id.startsWith(PREFIX);
export const getCampaign = (id: string | undefined) => CAMPAIGNS.find((c) => c.id === id);
