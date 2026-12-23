// Während einer Kampagne: welche Medaille noch drin ist und wie viele Schläge dafür übrig sind.
import type { CourseDef } from './course';
import { MEDAL_NAMES, medalIcon, medalLimit } from './medals';

/** Besser als zwei unter Par rechnet niemand ein */
const bestCase = (par: number) => Math.max(1, par - 2);

/**
 * done = Schläge der fertigen Löcher, current = Schläge im laufenden Loch (null = schon fertig).
 * null = keine Medaille mehr möglich
 */
export function medalChance(course: CourseDef, done: number[], current: number | null): { medal: 1 | 2 | 3; left: number } | null {
  let spent = 0, atLeast = 0;
  let running = current !== null;
  course.holes.forEach((h, i) => {
    if (done[i] != null) {
      spent += done[i];
      return;
    }
    // erstes offenes Loch = das laufende
    const now = running ? current! : 0;
    running = false;
    spent += now;
    atLeast += Math.max(now ? 1 : 0, bestCase(h.par) - now);
  });
  for (const medal of [3, 2, 1] as const) {
    const left = medalLimit(course, medal) - spent;
    if (left >= atLeast) return { medal, left };
  }
  return null;
}

export function renderChance(el: HTMLElement, chance: ReturnType<typeof medalChance>) {
  el.hidden = !chance;
  if (chance) el.innerHTML = `${medalIcon(chance.medal, `${MEDAL_NAMES[chance.medal]}:`)}noch ${chance.left}`;
}
