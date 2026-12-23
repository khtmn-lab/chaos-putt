// Übungsseite: jedes schon gespielte Loch einer Kampagne oder des klassischen Kurses einzeln wählen.
import './practice.css';
import { localBest } from './account/sync';
import { campaignProgress } from './campaign';
import { courseBest } from './editor/records';
import { ballIcon, foundBalls } from './hidden';
import { getCourse, isCampaignId } from './course';

/** Bestes Ergebnis pro Loch, null = noch nicht gespielt */
export function bestScores(course: string): (number | null)[] {
  const best = isCampaignId(course) ? campaignProgress(course).best : course.startsWith('custom:') ? courseBest(course) : localBest(course);
  return getCourse(course).holes.map((_, i) => best[i] ?? null);
}

export const canPractice = (course: string) => bestScores(course).some((b) => b != null);

export function renderPractice(title: HTMLElement, list: HTMLElement, course: string, play: (hole: number) => void) {
  const { name, holes } = getCourse(course);
  const best = bestScores(course);
  const found = isCampaignId(course) ? foundBalls(course) : null;
  title.textContent = name;
  list.replaceChildren(
    ...holes.map((h, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const text = (className: string, value: string) => {
        const s = document.createElement('span');
        s.className = className;
        s.textContent = value;
        return s;
      };
      const mine = best[i];
      b.className = 'practice-hole';
      b.disabled = mine == null;
      b.append(text('practice-number', String(i + 1)), text('practice-name', h.name), text('practice-par', `Par ${h.par}`));
      b.append(text(`practice-best${mine != null && mine <= h.par ? ' good' : ''}`, mine == null ? '' : String(mine)));
      if (found) b.lastElementChild!.insertAdjacentHTML('beforebegin', ballIcon(found.includes(i), found.includes(i) ? 'Golfball gefunden' : 'Golfball versteckt'));
      if (mine != null) b.setAttribute('aria-label', `${h.name}, Par ${h.par}, Bestes ${mine}`);
      b.onclick = () => play(i);
      li.append(b);
      return li;
    }),
  );
}
