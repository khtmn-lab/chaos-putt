// Hinweise auf dem Einstiegsloch (course/einstieg.ts): immer nur der eine, der an dieser Stelle hilft.
import type { Vec3 } from './course';

const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** p = Ball, looked = hat sich schon einmal umgeschaut */
export function lesson(p: Vec3, strokes: number, looked: boolean): string {
  const touch = isTouch();
  if (!strokes) return touch ? 'Ball nach unten ziehen und loslassen' : 'Linke Maustaste halten, nach unten ziehen, loslassen';
  if (!looked) return touch ? 'Wischen: umschauen' : 'Rechte Maustaste halten: umschauen';
  // Nach der Kurve geht es geradeaus Richtung -x
  const along = -p[0];
  if (along < 3) return 'Über die Bande um die Ecke spielen';
  if (along < 14) return 'Die Pfeile schieben dich über die Lücke';
  if (along < 24.8) return 'Sand bremst: kräftig schlagen';
  return 'Kurz ziehen: sanft einlochen';
}
