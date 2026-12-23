// Einstellungen der Lobby: dasselbe Formular beim Erstellen und beim Ändern durch den Host.
import { isCampaignId, isCustomId, type HoleDef } from '../course';
import { fillCourseSelect } from '../editor/courses';
import type { LobbyMeta } from '../net';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Zeitlimit und Höchstzahl der Schläge aus der Lobby auf alle Löcher anwenden */
export function limitHoles(holes: HoleDef[], meta: LobbyMeta | null): HoleDef[] {
  if (!meta?.time && !meta?.strokes) return holes;
  // Dieselbe Bahn muss dasselbe Objekt bleiben, sonst baut der Chaos-Modus sie jede Runde neu
  const changed = new Map<HoleDef, HoleDef>();
  return holes.map((h) => {
    if (!changed.has(h)) changed.set(h, { ...h, timeLimit: meta.time ?? h.timeLimit, maxStrokes: meta.strokes ?? h.maxStrokes });
    return changed.get(h)!;
  });
}

export function limitText(meta: LobbyMeta | undefined): string {
  const parts: string[] = [];
  if (meta?.time) parts.push(meta.time % 60 ? `${meta.time} s` : `${meta.time / 60} min`);
  if (meta?.strokes) parts.push(`höchstens ${meta.strokes} Schläge`);
  if (meta?.noBump) parts.push('kein Rempeln');
  return parts.join(' · ');
}

function choose(id: string, value: string) {
  $(id).querySelector<HTMLElement>(`button[data-value="${value}"]`)?.click();
}

function setLimit(id: string, value: number | undefined) {
  const select = $<HTMLSelectElement>(id);
  select.value = value ? String(value) : '';
  if (select.selectedIndex < 0) select.value = '';
}

const limit = (id: string) => Number($<HTMLSelectElement>(id).value) || undefined;

export class LobbyForm {
  /** Der Host ändert gerade eine offene Lobby */
  editing = false;

  create(name: string) {
    this.setEditing(false);
    $<HTMLInputElement>('lobby-name').value = name;
  }

  edit(meta: LobbyMeta) {
    this.setEditing(true);
    $<HTMLInputElement>('lobby-name').value = meta.name;
    const kind = isCustomId(meta.mode) ? 'custom' : isCampaignId(meta.mode) ? 'campaign' : meta.mode;
    if (kind === 'custom') fillCourseSelect($<HTMLSelectElement>('mode-custom'), true, meta.mode);
    if (kind === 'campaign') {
      const select = $<HTMLSelectElement>('mode-campaign');
      select.value = meta.mode;
      select.dispatchEvent(new Event('change'));
    }
    choose('mode', kind);
    choose('visibility', meta.isPublic ? 'public' : 'private');
    choose('max-players', String([2, 4, 6, 8].find((n) => n >= meta.maxPlayers) ?? 8));
    if (meta.rounds) choose('rounds', String(meta.rounds));
    choose('bumps', meta.noBump ? 'off' : 'on');
    setLimit('limit-time', meta.time);
    setLimit('limit-strokes', meta.strokes);
  }

  /** Zeitlimit und Schläge, wie im Formular gewählt */
  get limits(): Pick<LobbyMeta, 'time' | 'strokes'> {
    return { time: limit('limit-time'), strokes: limit('limit-strokes') };
  }

  private setEditing(on: boolean) {
    this.editing = on;
    $('create-title').textContent = on ? 'Lobby ändern' : 'Lobby erstellen';
    $('create-confirm').textContent = on ? 'Übernehmen' : 'Lobby erstellen';
    $('create').querySelector<HTMLElement>('.back')!.dataset.go = on ? 'lobby' : 'play';
  }
}
