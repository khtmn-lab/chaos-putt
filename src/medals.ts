// Medaillen der Kampagnen und die Ball-Designs, die sie freischalten.
// Gespeichert wird hier nichts: alles folgt aus dem besten Gesamtergebnis pro Kampagne (siehe campaign.ts).
import { campaignProgress } from './campaign';
import type { CourseDef } from './course';
import { CAMPAIGNS, getCampaign } from './course/campaign';
import type { SkinId } from './skins';

/** 0 = keine, 1 = Bronze, 2 = Silber, 3 = Gold */
export type Medal = 0 | 1 | 2 | 3;
export const MEDAL_NAMES = ['Keine Medaille', 'Bronze', 'Silber', 'Gold'] as const;
const CLASSES = ['none', 'bronze', 'silver', 'gold'] as const;

/** Abstand zum Par der ganzen Kampagne, mit dem es die Medaille gerade noch gibt */
const LIMITS = { 1: 9, 2: 0, 3: -4 } as const;

export const campaignPar = (c: CourseDef) => c.holes.reduce((a, h) => a + h.par, 0);

/** Höchstens so viele Schläge für die Medaille */
export const medalLimit = (c: CourseDef, medal: 1 | 2 | 3) => campaignPar(c) + LIMITS[medal];

export function medalFor(c: CourseDef, total: number | undefined): Medal {
  if (total == null) return 0;
  return ([3, 2, 1] as const).find((m) => total <= medalLimit(c, m)) ?? 0;
}

/** Beste bisher geholte Medaille */
export function campaignMedal(id: string): Medal {
  const c = getCampaign(id);
  return c ? medalFor(c, campaignProgress(id).total) : 0;
}

/** Medaille als Münze mit Fahne; die Farbe kommt aus dem CSS */
export function medalIcon(medal: Medal, label: string = MEDAL_NAMES[medal]): string {
  return `<svg class="medal ${CLASSES[medal]}" viewBox="0 0 32 32" role="img" aria-label="${label}">
    <circle class="rim" cx="16" cy="16" r="15"/><circle class="face" cx="16" cy="16" r="11.5"/>
    <path class="sign" d="M12.6 8.5v15h1.8v-6.2l7.6-3.6-7.6-3.9V8.5z"/>
  </svg>`;
}

/** Bedingung: so viele Medaillen dieser Stufe oder besser, wahlweise in einer bestimmten Kampagne */
interface Unlock {
  medal: 1 | 2 | 3;
  campaign?: string;
  count: number;
}

const inCampaign = (theme: string): Unlock => ({ medal: 1, campaign: `campaign:${theme}`, count: 1 });

/** Designs, die hier fehlen, sind von Anfang an frei */
export const UNLOCKS: Partial<Record<SkinId, Unlock>> = {
  ladybug: inCampaign('meadow'),
  leaves: inCampaign('autumn'),
  snow: inCampaign('winter'),
  beach: inCampaign('island'),
  canyon: inCampaign('desert'),
  blossom: inCampaign('sakura'),
  stars: inCampaign('night'),
  lava: inCampaign('volcano'),
  clownfish: inCampaign('reef'),
  silver: { medal: 2, count: 3 },
  gold: { medal: 3, count: 3 },
  champion: { medal: 3, count: 9 },
};

function reached(u: Unlock): number {
  const ids = u.campaign ? [u.campaign] : CAMPAIGNS.map((c) => c.id);
  return ids.filter((id) => campaignMedal(id) >= u.medal).length;
}

export function isUnlocked(skin: SkinId): boolean {
  const u = UNLOCKS[skin];
  return !u || reached(u) >= u.count;
}

/** Kurz, was für ein gesperrtes Design fehlt, z. B. „Bronze: Vulkan“ oder „Gold: 1/3“ */
export function unlockHint(skin: SkinId): string {
  const u = UNLOCKS[skin];
  if (!u) return '';
  return `${MEDAL_NAMES[u.medal]}: ${u.campaign ? getCampaign(u.campaign)!.name : `${reached(u)}/${u.count}`}`;
}
