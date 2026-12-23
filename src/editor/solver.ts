// Prüf-Ball: spielt eine Bahn mit der echten Physik durch und findet heraus, ob und mit wie vielen Schlägen sie zu schaffen ist.
import * as THREE from 'three';
import { Route } from '../course/route';
import { sampleTrack } from '../course/track';
import type { HoleDef, TrackPiece, Vec3 } from '../course/types';
import type { Game } from '../game';
import { mulberry } from '../scenery/geo';

export interface Solution {
  ok: boolean;
  strokes: number;
  /** Weg des Balls, ein Eintrag pro Schlag */
  shots: Vec3[][];
  /** Wo es nicht weiterging (nur wenn ok = false) */
  stuck: Vec3;
}

interface Node {
  pos: Vec3;
  strokes: number;
  left: number;
  t: number;
  path: Vec3[];
  parent: Node | null;
}

const TICK = 1 / 60;
/** Länger rollt kein vernünftiger Schlag (z.B. Ball, der ewig zwischen Boostern pendelt) */
const MAX_TICKS = 25 * 60;
/** So lange am Stück rechnen, dann darf der Browser wieder zeichnen */
const SLICE_MS = 14;
/** So viele Ruhepunkte höchstens untersuchen */
const MAX_NODES = 36;
/** Grobe Weite eines Schlags in Metern: gewichtet, was zuerst untersucht wird */
const PER_STROKE = 9;

/**
 * Die Bahn muss schon im Editor geladen sein (editLoad). onProgress bekommt die Nummer des Schlags, an dem gerade
 * gesucht wird. null = abgebrochen.
 */
export async function solve(game: Game, def: HoleDef, cancelled: () => boolean, onProgress: (stroke: number) => void): Promise<Solution | null> {
  const track = def.pieces.find((p): p is TrackPiece => p.type === 'track')!;
  const samples = sampleTrack(track);
  const cup = new THREE.Vector3(...def.cup);
  const route = new Route(samples, new THREE.Vector3(...def.start), cup);
  const rand = mulberry(1);
  const max = def.maxStrokes ?? 10;

  let sliceEnd = performance.now() + SLICE_MS;
  const breathe = async () => {
    if (performance.now() < sliceEnd) return;
    await new Promise((r) => setTimeout(r));
    sliceEnd = performance.now() + SLICE_MS;
  };

  const shoot = async (from: Node, yaw: number, power: number): Promise<{ node: Node; sunk: boolean } | null> => {
    // verschiedene Zeitpunkte, damit auch mal eine Lücke zwischen bewegten Hindernissen dabei ist
    let t = from.t + 0.5 + rand() * 4;
    game.probeShot(from.pos, yaw, power);
    const path: Vec3[] = [from.pos];
    for (let i = 0; i < MAX_TICKS; i++) {
      const state = game.probeStep((t += TICK));
      const p = game.probeBall;
      if (i % 4 === 0 || state !== 'rolling') path.push(p);
      if (state === 'out') return null;
      if (state !== 'rolling') return { node: { pos: p, strokes: from.strokes + 1, left: state === 'sunk' ? 0 : route.remaining(new THREE.Vector3(...p)), t, path, parent: from }, sunk: state === 'sunk' };
      await breathe();
      if (cancelled()) return null;
    }
    return null;
  };

  /** Vernünftige Schläge von hier: auf Punkte weiter vorn auf der Bahn und aufs Loch */
  const aims = (n: Node): [yaw: number, power: number][] => {
    const here = new THREE.Vector3(...n.pos);
    const yawTo = (p: THREE.Vector3) => Math.atan2(-(p.x - here.x), -(p.z - here.z));
    const out: [number, number][] = [];
    const toCup = Math.hypot(cup.x - here.x, cup.z - here.z);
    if (toCup < 9) for (const off of [0, 0.025, -0.025]) for (const p of [0.07, 0.11, 0.16, 0.22, 0.3, 0.42]) out.push([yawTo(cup) + off, p]);
    let at = 0;
    samples.forEach((s, i) => {
      if (s.center.distanceToSquared(here) < samples[at].center.distanceToSquared(here)) at = i;
    });
    const yaws: number[] = [];
    for (const d of [3, 6, 10, 15, 21, 29]) {
      const s = samples.find((x) => x.dist >= samples[at].dist + d);
      const yaw = yawTo(s?.center ?? cup);
      if (yaws.every((y) => Math.abs(Math.sin((y - yaw) / 2)) > 0.02)) yaws.push(yaw);
      if (!s) break;
    }
    for (const yaw of yaws) for (const p of [0.25, 0.42, 0.6, 0.8, 1]) out.push([yaw, p]);
    return out;
  };

  const start: Node = { pos: [def.start[0], def.start[1] + 0.1, def.start[2]], strokes: 0, left: route.length, t: 0, path: [], parent: null };
  const chain = (n: Node): Vec3[][] => (n.parent ? [...chain(n.parent), n.path] : []);
  let best = start;
  const open: Node[] = [start];
  try {
    for (let k = 0; k < MAX_NODES && open.length; k++) {
      open.sort((a, b) => a.strokes + a.left / PER_STROKE - (b.strokes + b.left / PER_STROKE));
      const n = open.shift()!;
      onProgress(n.strokes + 1);
      const found: Node[] = [];
      const tryAll = async (list: [number, number][]) => {
        for (const [yaw, power] of list) {
          const r = await shoot(n, yaw, power);
          if (cancelled()) return null;
          if (r?.sunk) return r.node;
          if (r) found.push(r.node);
        }
        return null;
      };
      const list = aims(n);
      let sunk = await tryAll(list);
      // kaum vorangekommen: auch über Bande und mit krummen Winkeln probieren
      if (!sunk && !cancelled() && !found.some((f) => f.left < n.left - 1.5)) {
        const base = list[list.length - 1][0];
        sunk = await tryAll(Array.from({ length: 30 }, (): [number, number] => [base + (rand() - 0.5) * 2.6, 0.2 + rand() * 0.8]));
      }
      if (cancelled()) return null;
      if (sunk) return { ok: true, strokes: sunk.strokes, shots: chain(sunk), stuck: sunk.pos };
      found.sort((a, b) => a.left - b.left);
      const kept: Node[] = [];
      for (const f of found) {
        if (kept.length >= 3) break;
        if (kept.every((x) => Math.hypot(x.pos[0] - f.pos[0], x.pos[2] - f.pos[2]) > 1.2)) kept.push(f);
      }
      if (kept[0] && kept[0].left < best.left) best = kept[0];
      if (n.strokes + 1 < max) open.push(...kept);
    }
    return { ok: false, strokes: best.strokes, shots: chain(best), stuck: best.pos };
  } finally {
    // wurde inzwischen umgebaut, hat der Editor die Bahn schon neu geladen
    if (!cancelled()) game.probeEnd();
  }
}
