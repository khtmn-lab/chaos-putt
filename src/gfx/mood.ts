// Farbstimmung je Landschaft: feine Töne für Schatten und Lichter, Sättigung, Kontrast. 1 = unverändert.
type RGB = [number, number, number];
export interface Mood {
  shadow: RGB;
  light: RGB;
  sat: number;
  contrast: number;
  /** Abdunkeln zum Bildrand */
  vignette: number;
  /** Stärke des Lichts von Lampen, Pilzen und Lava auf ihre Umgebung */
  lamps: number;
  /** Sichtbare Lichtstrahlen zwischen den Bäumen */
  shafts: number;
}

const MOODS: Record<string, Mood> = {
  meadow: { shadow: [0.96, 1, 1.05], light: [1.03, 1.01, 0.95], sat: 1.06, contrast: 1.04, vignette: 0.1, lamps: 0.35, shafts: 0.75 },
  autumn: { shadow: [1.03, 0.97, 0.98], light: [1.07, 1.01, 0.88], sat: 1.08, contrast: 1.05, vignette: 0.16, lamps: 0.5, shafts: 1.1 },
  winter: { shadow: [0.92, 0.99, 1.1], light: [1.01, 1, 0.99], sat: 1.02, contrast: 1.05, vignette: 0.1, lamps: 0.45, shafts: 0.6 },
  island: { shadow: [0.94, 1.02, 1.06], light: [1.04, 1.01, 0.95], sat: 1.1, contrast: 1.04, vignette: 0.08, lamps: 0.3, shafts: 0.5 },
  desert: { shadow: [1.04, 0.97, 1], light: [1.06, 1, 0.9], sat: 1.05, contrast: 1.05, vignette: 0.14, lamps: 0.35, shafts: 0 },
  sakura: { shadow: [1, 0.97, 1.06], light: [1.04, 0.99, 1.01], sat: 1.05, contrast: 1.02, vignette: 0.1, lamps: 0.45, shafts: 0.75 },
  night: { shadow: [0.9, 0.96, 1.14], light: [1, 1.02, 1.05], sat: 1.12, contrast: 1.08, vignette: 0.22, lamps: 1.5, shafts: 0.55 },
  volcano: { shadow: [1.06, 0.93, 0.98], light: [1.07, 0.99, 0.9], sat: 1.08, contrast: 1.03, vignette: 0.18, lamps: 1.5, shafts: 0 },
  reef: { shadow: [0.9, 1.02, 1.08], light: [0.98, 1.03, 1.02], sat: 1.08, contrast: 1.03, vignette: 0.14, lamps: 0.4, shafts: 1 },
};
export const mood = (themeId: string): Mood => MOODS[themeId] ?? MOODS.meadow;
