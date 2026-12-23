// Die Musikstücke: eines fürs Menü und eines je Landschaft (gleicher Name wie in scenery/themes.ts).

export type Lead = 'bell' | 'marimba' | 'pluck' | 'flute' | 'steel' | 'reed' | 'glass';
export type Drums = 'none' | 'soft' | 'groove' | 'shaker' | 'sleigh' | 'bongo' | 'trot' | 'taiko';

export interface Song {
  bpm: number;
  /** Akkorde als MIDI-Noten, tiefster Ton zuerst, je ein Takt */
  chords: number[][];
  /** Tonleiter der Melodie als Abstände zu root */
  scale: number[];
  root: number;
  /** Bass-Anschläge im Takt (Sechzehntel) und Tonlänge in Sechzehnteln, leer = kein Bass */
  bass: { at: number[]; len: number };
  drums: Drums;
  lead: Lead;
  leadGain: number;
  /** Begleitung: Instrument und Anschläge, roll = Akkord nacheinander statt zusammen */
  comp?: { by: Lead; at: number[]; gain: number; roll?: boolean };
  pad?: number;
  /** Anteil der Achtel mit Melodieton */
  density: number;
  /** Achtel-Verschiebung für wiegenden Rhythmus (0 = gerade) */
  swing?: number;
  seed: number;
  /** Zufallsmelodie der ersten beiden Stücke, bleibt unverändert */
  classic?: boolean;
}

export const MAJOR5 = [0, 2, 4, 7, 9], MINOR5 = [0, 3, 5, 7, 10];

export const SONGS = {
  // Fmaj7 – Em7 – Dm7 – Cmaj7, entspannt
  menu: {
    bpm: 88,
    chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
    scale: MAJOR5,
    root: 72,
    bass: { at: [0, 8], len: 6 },
    drums: 'soft',
    lead: 'bell',
    leadGain: 0.07,
    comp: { by: 'bell', at: [0, 2, 4, 6, 8, 10, 12, 14], gain: 0.05, roll: true },
    pad: 0.035,
    density: 0.28,
    seed: 3,
    classic: true,
  },
  // Am – F – C – G, schnell und dringend: große Finalrunde
  final: {
    bpm: 138,
    chords: [[45, 48, 52, 57], [41, 45, 48, 53], [48, 52, 55, 60], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53], [40, 44, 47, 52], [40, 44, 47, 52]],
    scale: MINOR5,
    root: 69,
    bass: { at: [0, 3, 6, 8, 11, 14], len: 1.5 },
    drums: 'groove',
    lead: 'marimba',
    leadGain: 0.11,
    comp: { by: 'marimba', at: [2, 6, 10, 14], gain: 0.04 },
    pad: 0.03,
    density: 0.5,
    seed: 23,
  },
  // C – Am – F – G, verspielt
  meadow: {
    bpm: 116,
    chords: [[48, 52, 55, 60], [45, 48, 52, 57], [41, 45, 48, 53], [43, 47, 50, 55], [48, 52, 55, 60], [45, 48, 52, 57], [41, 45, 48, 53], [43, 47, 50, 55]],
    scale: MAJOR5,
    root: 72,
    bass: { at: [0, 6, 8, 11, 14], len: 1.6 },
    drums: 'groove',
    lead: 'marimba',
    leadGain: 0.11,
    comp: { by: 'marimba', at: [2, 10], gain: 0.04 },
    density: 0.45,
    seed: 11,
    classic: true,
  },
  // Am – F – C – G, gemütlicher Folk mit gezupften Saiten
  autumn: {
    bpm: 96,
    chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 52, 55, 60], [43, 50, 55, 59], [45, 52, 57, 60], [41, 48, 53, 57], [50, 53, 57, 62], [40, 52, 56, 59]],
    scale: MINOR5,
    root: 69,
    bass: { at: [0, 8], len: 5 },
    drums: 'shaker',
    lead: 'reed',
    leadGain: 0.05,
    comp: { by: 'pluck', at: [0, 2, 4, 6, 8, 10, 12, 14], gain: 0.07, roll: true },
    density: 0.42,
    swing: 0.3,
    seed: 21,
  },
  // G – Em – C – D, Spieluhr und Schellen
  winter: {
    bpm: 104,
    chords: [[43, 50, 55, 59], [40, 47, 52, 55], [48, 52, 55, 60], [50, 54, 57, 62], [43, 50, 55, 59], [47, 50, 54, 59], [48, 52, 55, 60], [50, 54, 57, 60]],
    scale: MAJOR5,
    root: 79,
    bass: { at: [0, 8], len: 4 },
    drums: 'sleigh',
    lead: 'bell',
    leadGain: 0.075,
    comp: { by: 'pluck', at: [4, 12], gain: 0.05 },
    pad: 0.02,
    density: 0.46,
    seed: 34,
  },
  // F – B♭ – C, Steeldrum
  island: {
    bpm: 108,
    chords: [[41, 53, 57, 60], [46, 53, 58, 62], [48, 52, 58, 60], [41, 53, 57, 60], [50, 53, 57, 62], [46, 53, 58, 62], [48, 52, 55, 60], [41, 53, 57, 60]],
    scale: MAJOR5,
    root: 77,
    bass: { at: [0, 6, 12], len: 3 },
    drums: 'bongo',
    lead: 'steel',
    leadGain: 0.09,
    comp: { by: 'pluck', at: [2, 6, 10, 14], gain: 0.045 },
    density: 0.5,
    seed: 47,
  },
  // Dm – C – B♭ – A, Ritt durch die Wüste
  desert: {
    bpm: 120,
    chords: [[38, 50, 53, 57], [38, 50, 53, 57], [36, 48, 52, 55], [36, 48, 52, 55], [34, 50, 53, 58], [36, 48, 52, 55], [33, 49, 52, 57], [38, 50, 53, 57]],
    scale: MINOR5,
    root: 74,
    bass: { at: [0, 4, 8, 12], len: 2 },
    drums: 'trot',
    lead: 'flute',
    leadGain: 0.06,
    comp: { by: 'pluck', at: [0, 3, 6, 8, 11, 14], gain: 0.065, roll: true },
    density: 0.34,
    seed: 58,
  },
  // leere Quinten, japanische Tonleiter (Hirajoshi)
  sakura: {
    bpm: 76,
    chords: [[45, 52, 57, 59], [41, 48, 53, 57], [45, 52, 57, 60], [40, 47, 52, 59]],
    scale: [0, 2, 3, 7, 8],
    root: 69,
    bass: { at: [0], len: 10 },
    drums: 'none',
    lead: 'pluck',
    leadGain: 0.15,
    comp: { by: 'flute', at: [0], gain: 0.012 },
    pad: 0.016,
    density: 0.42,
    seed: 63,
  },
  // Cmaj7#11 – Bm7, schwebend
  night: {
    bpm: 80,
    chords: [[48, 55, 59, 66], [47, 54, 57, 62], [45, 52, 55, 59], [43, 50, 54, 59]],
    scale: [0, 2, 4, 7, 11],
    root: 79,
    bass: { at: [0, 10], len: 6 },
    drums: 'soft',
    lead: 'glass',
    leadGain: 0.055,
    comp: { by: 'bell', at: [2, 6, 10, 14], gain: 0.025, roll: true },
    pad: 0.03,
    density: 0.34,
    seed: 75,
  },
  // Em – F – Em – D, Trommeln und tiefe Töne
  volcano: {
    bpm: 112,
    chords: [[40, 47, 52, 55], [41, 48, 53, 57], [40, 47, 52, 55], [38, 45, 50, 53], [40, 47, 52, 55], [41, 48, 53, 57], [43, 50, 55, 59], [35, 47, 51, 54]],
    scale: [0, 1, 4, 5, 7, 10],
    root: 64,
    bass: { at: [0, 3, 6, 8, 11, 14], len: 1.8 },
    drums: 'taiko',
    lead: 'reed',
    leadGain: 0.055,
    comp: { by: 'marimba', at: [0, 3, 6, 10, 12], gain: 0.04, roll: true },
    density: 0.36,
    seed: 86,
  },
  // B♭maj7 – Gm7 – E♭maj7 – F, weich und blubbernd
  reef: {
    bpm: 92,
    chords: [[46, 53, 57, 62], [43, 50, 53, 58], [39, 51, 55, 58], [41, 48, 53, 57]],
    scale: MAJOR5,
    root: 70,
    bass: { at: [0, 7, 10], len: 4 },
    drums: 'soft',
    lead: 'marimba',
    leadGain: 0.1,
    comp: { by: 'glass', at: [0, 3, 6, 9, 12], gain: 0.022, roll: true },
    pad: 0.032,
    density: 0.4,
    seed: 97,
  },
} satisfies Record<string, Song>;

export type SongName = keyof typeof SONGS;
export const hasSong = (id: string): id is SongName => Object.hasOwn(SONGS, id);
