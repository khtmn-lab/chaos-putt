// Datenformat für Bahnen. Alles hier ist reine Beschreibung, gebaut wird in game.ts.
// Einheiten ≈ Meter, y zeigt nach oben.

export type Vec3 = [number, number, number];
/** Quaternion [x, y, z, w] */
export type Quat = [number, number, number, number];

/** Untergründe bestimmen Grip, Abprall und Rollwiderstand, siehe surfaces.ts */
export type SurfaceId = 'grass' | 'wall' | 'bumper' | 'ice' | 'sand' | 'rubber';

export interface BoxPiece {
  type: 'box';
  /** floor = befahrbare Fläche, wall = Bande */
  role: 'floor' | 'wall';
  pos: Vec3;
  size: Vec3;
  quat?: Quat;
  surface?: SurfaceId;
  color?: number;
}

export interface BumperPiece {
  type: 'bumper';
  /** Mittelpunkt unten (auf dem Boden) */
  pos: Vec3;
  radius: number;
  height: number;
  surface?: SurfaceId;
  color?: number;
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
  effect: 'surface' | 'boost';
  surface?: SurfaceId;
  pos: Vec3;
  /** Flächennormale (für schräge Untergründe) */
  normal: Vec3;
  yaw: number;
  size: [number, number];
  color: number;
}

export type Piece = BoxPiece | BumperPiece | SpinnerPiece | TrackPiece | ZonePiece;

export interface HoleDef {
  name: string;
  par: number;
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
}

export interface CourseDef {
  id: string;
  name: string;
  description: string;
  holes: HoleDef[];
  /** Party-Modus: dieselbe Bahn wird mehrmals gespielt, vor jeder weiteren Runde platziert jeder einen Gegenstand */
  party?: { rounds: number };
}

export type ItemType = 'block' | 'bumper' | 'spinner' | 'kicker' | 'ice' | 'sand' | 'booster' | 'bomb';

/** Von Spielern platzierter Gegenstand */
export interface PlacedItem {
  id: string;
  type: ItemType;
  pos: Vec3;
  normal: Vec3;
  yaw: number;
  owner: string;
}
