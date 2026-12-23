// Bahn im gewählten Design: Belag, Banden, Rundhölzer auf den Banden und Schmuck in regelmäßigem Abstand.
import * as THREE from 'three';
import { design } from './designs';
import { applyPattern, type Mat } from './material';
import { fuse } from './models';
import { lit } from '../gfx/glow';

const cache = new Map<string, THREE.Material>();
function lam(d: Mat, pp: boolean, vertexColors = false) {
  const key = JSON.stringify([d, pp, vertexColors]);
  let m = cache.get(key);
  if (!m) {
    const l = new THREE.MeshLambertMaterial({ color: vertexColors ? 0xffffff : d.c, vertexColors, side: THREE.DoubleSide });
    if (d.shine) {
      l.emissive.setHex(d.c);
      l.emissiveIntensity = d.shine;
    }
    cache.set(key, (m = lit(applyPattern(l, d, pp))));
  }
  return m;
}
export const floorMaterial = (track: boolean) => lam(design().floor, track, track);
export const wallMaterials = () => [lam(design().wall, true), lam(design().wallTop, true)];
export const flagMaterial = () => lam(design().flag, false);

export interface PathPoint {
  /** Fußpunkt der Bande (Mitte) auf Bodenhöhe */
  p: THREE.Vector3;
  up: THREE.Vector3;
  /** zeigt von der Bahn weg */
  out: THREE.Vector3;
  dist: number;
}

/** Runde Hölzer/Seile/Zuckerstangen entlang der Bande */
export function railsAlong(path: PathPoint[], h: number) {
  const g = new THREE.Group();
  const N = 12;
  for (const r of design().rails ?? []) {
    const pos: number[] = [], pp: number[] = [], idx: number[] = [];
    path.forEach((s, i) => {
      const c = s.p.clone().addScaledVector(s.up, h * r.y).addScaledVector(s.out, r.off ?? 0);
      for (let k = 0; k <= N; k++) {
        const a = (k / N) * Math.PI * 2;
        const v = c.clone().addScaledVector(s.out, Math.cos(a) * r.r).addScaledVector(s.up, Math.sin(a) * r.r);
        pos.push(v.x, v.y, v.z);
        pp.push(s.dist, k / N / (r.m.s ?? 1), 0);
      }
      if (i) for (let k = 0; k < N; k++) {
        const a = (i - 1) * (N + 1) + k, b = a + 1, c2 = a + N + 1, d = c2 + 1;
        idx.push(a, b, c2, b, d, c2);
      }
    });
    // Enden schließen
    for (const e of [0, path.length - 1]) {
      const b = pos.length / 3, c = path[e].p.clone().addScaledVector(path[e].up, h * r.y).addScaledVector(path[e].out, r.off ?? 0);
      pos.push(c.x, c.y, c.z);
      pp.push(path[e].dist, 0, 0);
      for (let k = 0; k < N; k++) idx.push(b, e * (N + 1) + k, e * (N + 1) + k + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('pp', new THREE.Float32BufferAttribute(pp, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Normalen zeigen nach außen, egal auf welcher Seite der Bahn
    const n = geo.attributes.normal, c0 = path[0].p.clone().addScaledVector(path[0].up, h * r.y);
    const v0 = new THREE.Vector3(pos[0], pos[1], pos[2]).sub(c0.addScaledVector(path[0].out, r.off ?? 0));
    if (v0.dot(new THREE.Vector3(n.getX(0), n.getY(0), n.getZ(0))) < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
      geo.setIndex(idx);
      geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, lam(r.m, true));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Schmuck der ganzen Bahn: je Modell ein gemeinsames Netz, egal auf wie vielen Banden es steht */
let batch = new Map<string, { model: THREE.Object3D; mats: THREE.Matrix4[] }>();

/** Gesammelten Schmuck zeichnen (am Ende von buildHole aufrufen) */
export function flushDecor() {
  const g = new THREE.Group();
  for (const { model, mats } of batch.values()) {
    const parts = model.children as THREE.Mesh[];
    // nur das größte Teil wirft Schatten
    const main = parts.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a));
    for (const c of parts) {
      const inst = new THREE.InstancedMesh(c.geometry, c.material, mats.length);
      mats.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.castShadow = c === main;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      g.add(inst);
    }
  }
  batch = new Map();
  return g;
}

/** Pfosten einer Girlande ohne die Girlande selbst, für das Ende einer Reihe */
function postOnly(o: THREE.Object3D) {
  const posts = o.children.filter((c) => new THREE.Box3().setFromObject(c).max.x < 0.5);
  return new THREE.Group().add(...posts);
}

/**
 * Schmuck auf einem Stück Bande zwischen zwei Ecken. every = Abstand in m; length-Teile (Girlanden) reichen von Pfosten zu Pfosten.
 * fromCorner / toCorner: Hier schließt eine andere Seite an. In der Ecke steht nur das erste Stück der nächsten Seite.
 */
export function decorate(path: PathPoint[], h: number, fromCorner = false, toCorner = false) {
  const lead = fromCorner ? 0 : 0.15;
  const total = path[path.length - 1].dist - path[0].dist;
  const at = (d: number) => {
    let i = 1;
    while (i < path.length - 1 && path[i].dist - path[0].dist < d) i++;
    const a = path[i - 1], b = path[i], f = THREE.MathUtils.clamp((d - (a.dist - path[0].dist)) / Math.max(1e-6, b.dist - a.dist), 0, 1);
    return { p: a.p.clone().lerp(b.p, f), up: a.up, out: a.out };
  };
  const span = total - lead - (toCorner ? 0 : 0.15);
  (design().ornaments ?? []).forEach((o, oi) => {
    const n = Math.max(1, Math.round(span / o.every));
    const step = span / n;
    // kurze Stücke neben einer Einfahrt: der Schmuck der Nachbarseiten reicht
    if (!o.span && fromCorner && toCorner && total < 1.1) return;
    if (o.span && !fromCorner && !toCorner && total < o.every * 0.5) return;
    const count = toCorner ? n : n + 1;
    o.make.forEach((make, mi) => {
      /** Girlande weglassen: am letzten Pfosten und auf ganz kurzen Stücken */
      const bare = (i: number) => !!o.span && (i === n || step < o.every * 0.4);
      const matsFor = (post: boolean) => {
        const key = `${oi}/${mi}${post ? 'p' : ''}`;
        let b = batch.get(key);
        if (!b) batch.set(key, (b = { model: fuse(post ? postOnly(make()) : make()), mats: [] }));
        return b.mats;
      };
      for (let i = 0; i < count; i++) {
        if (i % o.make.length !== mi) continue;
        const d = lead + (i + (o.shift ?? 0)) * step;
        if (d > total) continue;
        const a = at(d), e = at(Math.min(total, d + step));
        const y = a.up.clone(), base = a.p.clone().addScaledVector(y, h);
        const chain = o.span && !bare(i);
        let x = chain ? e.p.clone().addScaledVector(e.up, h).sub(base) : new THREE.Vector3().crossVectors(y, a.out);
        const sx = chain ? x.length() / o.every : 1;
        x.normalize();
        const z = new THREE.Vector3().crossVectors(x, y).normalize();
        // z zeigt immer nach außen
        if (z.dot(a.out) < 0 && !o.span) { x = x.negate(); z.negate(); }
        const s = o.vary ? 0.75 + (((i * 7919) % 13) / 13) * 0.5 : 1;
        const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(base).multiply(new THREE.Matrix4().makeScale(chain ? sx : s, s, s));
        if (o.vary) m.multiply(new THREE.Matrix4().makeRotationY((i * 2.4) % 6.28));
        matsFor(bare(i)).push(m);
      }
    });
  });
}
