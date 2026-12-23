// Datenformat für Bahnen. Alles hier ist reine Beschreibung, gebaut wird in game.ts.
// Einheiten ≈ Meter, y zeigt nach oben.

import type { Punch } from '../glove';
import type { Object3D } from 'three';

export type Vec3 = [number, number, number];
/** Quaternion [x, y, z, w] */
export type Quat = [number, number, number, number];

/** Untergründe bestimmen Grip, Abprall und Rollwiderstand, siehe surfaces.ts */
export type SurfaceId = 'grass' | 'wall' | 'bumper' | 'ice' | 'sand' | 'rubber' | 'sticky' | 'oil';

export interface BoxPiece {
  type: 'box';
  /** floor = befahrbare Fläche, wall = Bande */
  role: 'floor' | 'wall';
  pos: Vec3;
  size: Vec3;
  quat?: Quat;
  surface?: SurfaceId;
  color?: number;
  /** null = unsichtbar (Grafik kommt z.B. von einem Modell) */
  visual?: null;
}

export interface BumperPiece {
  type: 'bumper';
  /** Mittelpunkt unten (auf dem Boden) */
  pos: Vec3;
  radius: number;
  height: number;
  surface?: SurfaceId;
  color?: number;
  visual?: null;
}

export interface SpinnerPiece {
  type: 'spinner';
  /** Mittelpunkt unten (auf dem Boden) */
  pos: Vec3;
  length: number;
  /** rad/s, negativ = andere Richtung */
  speed: number;
  color?: number;
}

/** Abschnitt einer Strecke: gilt für das Stück zwischen zwei Kontrollpunkten */
export interface TrackSegment {
  /** flat = ebene Fahrbahn, pipe = Halfpipe-Rinne (Übergänge werden weich überblendet) */
  kind: 'flat' | 'pipe';
  /** Banden links und rechts (nur bei flat) */
  walls?: boolean;
  surface?: SurfaceId;
  color?: number;
  /** Eigene Breite, ohne = Breite der Strecke (Übergänge laufen schräg zu) */
  width?: number;
  /** Lücke: hier wird nichts gebaut (Sprung, oder eine Bodenplatte aus anderen Bauteilen liegt hier) */
  gap?: boolean;
  /** Brücke auf Pfosten statt Erdsockel: darunter kann eine andere Bahn durchführen */
  bridge?: boolean;
}

/**
 * Durchgehende, glatte Strecke entlang von Kontrollpunkten (Catmull-Rom-Kurve).
 * Physik und Grafik sind ein einziges nahtloses Dreiecksnetz, dadurch keine Kanten.
 */
export interface TrackPiece {
  type: 'track';
  /** Mittellinie auf Bodenhöhe */
  points: Vec3[];
  /** Ein Eintrag pro Stück zwischen zwei Punkten (points.length - 1) */
  segments: TrackSegment[];
  width: number;
  wallHeight?: number;
}

/** Fläche ohne Kollision, die den Ball beeinflusst (Eis, Sand, Booster) */
export interface ZonePiece {
  type: 'zone';
  /**
   * surface = anderer Untergrund, boost = beschleunigt in Pfeilrichtung,
   * launch = schleudert nach oben, launchpad = schießt schräg nach oben in Pfeilrichtung,
   * magnet = zieht zur Mitte, wind = wie ein leichter Booster in Pfeilrichtung (auch in der Luft),
   * turn = Drehscheibe (strength in rad/s), pipe = Rohr (path), fakebox = Falle, die wie eine Kiste aussieht,
   * hammer = Riesenhammer (strength = Phase im Takt), glove = Boxhandschuh (punch), spray = Rasensprenger (strength = Phase),
   * fakehole = Falsches Loch
   */
  effect: 'surface' | 'boost' | 'launch' | 'launchpad' | 'magnet' | 'wind' | 'mine' | 'beer' | 'conveyor' | 'banana' | 'turn' | 'pipe' | 'fakebox' | 'hammer' | 'glove' | 'spray' | 'fakehole';
  surface?: SurfaceId;
  pos: Vec3;
  /** Flächennormale (für schräge Untergründe) */
  normal: Vec3;
  yaw: number;
  size: [number, number];
  color: number;
  /** Stärke des Effekts (m/s² bzw. m/s beim Trampolin) */
  strength?: number;
  /** Regler aus dem Strecken-Editor, wirkt auf Schub und Höchsttempo (1 = normal) */
  gain?: number;
  /** Höhenbereich über der Fläche, in dem die Zone wirkt (Standard -0.1 bis 0.5) */
  height?: [number, number];
  /** Kennung, z.B. die Id des Gegenstands (Mine wird nach dem Auslösen entfernt) */
  tag?: string;
  /** Rohr: Weg des Balls von dieser Öffnung bis zum Ausgang */
  path?: Vec3[];
  /** Boxhandschuh: gemeinsamer Zustand von Modell und Regel */
  punch?: Punch;
  visual?: null;
}

/**
 * Bewegtes Hindernis (kinematisch). Die Bewegung hängt nur von der Uhrzeit ab,
 * dadurch sieht jeder Spieler dasselbe.
 * spin  = dreht um die lokale y-Achse (freq = Umdrehungen/s, negativ = andersrum)
 * swing = pendelt um die lokale z-Achse durch pos (amp in Radiant)
 * slide = gleitet entlang der lokalen x-Achse (amp in Metern)
 * flip  = Flipperhebel: schlägt im Takt um die lokale y-Achse von -amp bis amp aus
 */
export interface MoverPiece {
  type: 'mover';
  motion: 'spin' | 'swing' | 'slide' | 'flip';
  /** Drehpunkt bzw. Mitte der Bewegung */
  pos: Vec3;
  quat?: Quat;
  /** Kollisionsform: Box mit vollen Maßen size, oder Kugel mit Radius size[0] */
  shape?: 'box' | 'sphere';
  size: Vec3;
  offset: Vec3;
  amp: number;
  freq: number;
  phase?: number;
  surface?: SurfaceId;
  color?: number;
  /** Eigene Grafik in lokalen Koordinaten des bewegten Teils */
  visual?: Object3D;
}

/** Reine Deko ohne Physik (z.B. Modell eines Gegenstands), schon in Weltkoordinaten */
export interface DecoPiece {
  type: 'deco';
  visual: Object3D;
}

/** Welliger Boden als Dreiecksnetz (siehe mound.ts) */
export interface MoundPiece {
  type: 'mound';
  /** Höhe der Bahn, auf die der Rand ausläuft */
  y: number;
  positions: number[];
  /** Höhe über y, ein Wert je Ecke (für die Schattierung) */
  heights: number[];
  /** Ort im Muster des Belags */
  pattern: number[];
  indices: number[];
  /** Dreiecke je Reihe */
  row: number;
}

export type Piece = BoxPiece | BumperPiece | SpinnerPiece | TrackPiece | ZonePiece | MoverPiece | DecoPiece | MoundPiece;

export interface HoleDef {
  name: string;
  par: number;
  /** Eigene Strecken: Kennung der Bauweise, siehe src/editor/records.ts */
  key?: string;
  /** Startpunkt auf dem Boden */
  start: Vec3;
  /** Loch-Mitte auf Bodenhöhe. Muss auf einer flachen, nicht gedrehten Bodenplatte liegen. */
  cup: Vec3;
  pieces: Piece[];
  /** Blickrichtung am Start in Radiant (0 = Richtung -z). Standard: Richtung Loch */
  startYaw?: number;
  /** Zeitlimit im Multiplayer in Sekunden (Standard 120) */
  timeLimit?: number;
  /** Maximale Schläge (Standard 10) */
  maxStrokes?: number;
  /** Überraschungskisten auf der Strecke (Standard an) */
  powerups?: boolean;
  /** Große Finalrunde: goldene Fahne */
  final?: boolean;
  /** Fest aufgestellte Gegenstände, liegen zu Beginn jedes Lochs wieder da */
  items?: PlacedItem[];
  /** Fest eingebaute Gegenstände eigener Strecken: erst beim Aufbau erzeugt, damit sie das Design der Landschaft haben */
  fixtures?: () => Piece[];
  /** Hafenbecken: Umriss [x, z] einer Wasserfläche, über der die Bahn auf Stegen liegt */
  basin?: [number, number][];
  /** Von Hand gesetzte Deko neben der Bahn */
  deco?: DecoSpot[];
}

/** Deko aus dem Strecken-Editor, steht immer auf dem Gelände (Auswahl in scenery/deco.ts) */
export interface DecoSpot {
  kind: string;
  x: number;
  z: number;
  yaw: number;
  size: number;
  /** Welche Form- oder Farbvariante */
  v: number;
}

export interface CourseDef {
  id: string;
  name: string;
  description: string;
  holes: HoleDef[];
  /** Party-Modus: dieselbe Bahn wird mehrmals gespielt, vor jeder weiteren Runde platziert jeder einen Gegenstand */
  party?: { rounds: number; /** Rundenzahl beim Erstellen wählbar */ choose?: boolean };
  /** Kampagne oder eigene Strecke: alle Löcher spielen fest in dieser Landschaft (id aus scenery/themes.ts) */
  theme?: string;
  /** Landschaften, die zu dieser Strecke nicht passen (ids aus scenery/themes.ts) */
  avoid?: string[];
  /** Selbst gebaut (Strecken-Editor) */
  custom?: boolean;
  /** Löcher werden für jede Runde neu ausgelost (mix.ts) */
  mix?: boolean;
  /** Ausgelost: woher jedes Loch stammt */
  sources?: HoleSource[];
}

export interface HoleSource {
  course: string;
  hole: number;
  theme?: string;
}

export type ItemType =
  | 'block'
  | 'bumper'
  | 'spinner'
  | 'kicker'
  | 'ice'
  | 'sand'
  | 'booster'
  | 'bomb'
  | 'trampoline'
  | 'magnet'
  | 'wrecker'
  | 'launchpad'
  | 'movingwall'
  | 'sticky'
  | 'oil'
  | 'mine'
  | 'beer'
  | 'fan'
  | 'conveyor'
  | 'tanks'
  | 'hammer'
  | 'wave'
  | 'turntable'
  | 'flipper'
  | 'pipe'
  | 'fogger'
  | 'fakebox'
  | 'fakehole'
  | 'glove'
  | 'sprinkler'
  /** Bananenschale aus dem Power-Up (wird nicht in der Bau-Phase angeboten) */
  | 'banana';

/** Von Spielern platzierter Gegenstand */
export interface PlacedItem {
  id: string;
  type: ItemType;
  pos: Vec3;
  normal: Vec3;
  yaw: number;
  owner: string;
}
