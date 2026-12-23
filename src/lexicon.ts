// Nachschlagen: alle Gegenstände und Kisteninhalte als drehbares 3D-Modell mit einem Satz dazu.
// Neue Gegenstände und Power-Ups erscheinen von selbst.
import './lexicon.css';
import * as THREE from 'three';
import { HIDDEN_ITEMS, ITEMS } from './course/items';
import type { ItemType } from './course/types';
import { effectIcon, EFFECTS, type EffectKind } from './hud-effects';
import type { ItemModel } from './item-thumbs';
import { disposeTree, onDrag, openView, type View3D } from './view3d';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Entry = { item: ItemType } | { effect: EffectKind };

interface Source {
  thumb: (type: ItemType) => string;
  model: (type: ItemType) => ItemModel;
}

/** Münze wie in der Anzeige, nur in 3D */
function coin(kind: EffectKind): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8ad5a, roughness: 0.35, metalness: 0.25 });
  const face = new THREE.MeshStandardMaterial({ color: 0xfbf7ec, roughness: 0.4 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.2, 64).rotateX(Math.PI / 2), brass));
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4 });
  for (const side of [0, Math.PI]) {
    const half = new THREE.Group();
    half.rotation.y = side;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.88, 64), face);
    disc.position.z = 0.102;
    const icon = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), sign);
    icon.position.z = 0.106;
    half.add(disc, icon);
    g.add(half);
  }
  const img = new Image();
  img.onload = () => {
    c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
    map.needsUpdate = true;
  };
  img.src = `data:image/svg+xml,${encodeURIComponent(effectIcon(kind, EFFECTS[kind].anti ? '#c23a36' : '#1d6b44'))}`;
  return g;
}

export class Lexicon {
  private view: View3D | null = null;
  private scene = new THREE.Scene();
  private turntable = new THREE.Group();
  private shown: { root: THREE.Object3D; tick?: (t: number) => void; own: boolean } | null = null;
  private spin = 0.6;
  private time = 0;
  private distance = 4;
  private pick = 0;
  private entries: Entry[] = [];

  constructor(private source: Source) {
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(3, 6, 5);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7d9a86, 2), sun, this.turntable);
    const box = $('lexicon-view');
    onDrag(box, (x, y) => {
      this.spin = 0;
      this.turntable.rotation.y += x * 0.011;
      this.turntable.rotation.x = THREE.MathUtils.clamp(this.turntable.rotation.x + y * 0.008, -0.5, 0.9);
    });
  }

  show() {
    this.close();
    this.view = openView(
      $('lexicon-view'),
      this.scene,
      30,
      (dt) => {
        this.time += dt;
        this.turntable.rotation.y += dt * this.spin;
        this.shown?.tick?.(this.time);
      },
      () => this.frame(),
    );
    this.entries = [
      ...(Object.keys(ITEMS) as ItemType[]).filter((item) => !HIDDEN_ITEMS.includes(item)).map((item) => ({ item })),
      ...(Object.keys(EFFECTS) as EffectKind[]).filter((k) => k !== 'mirror').map((effect) => ({ effect })),
    ];
    const tiles = this.entries.map((e, i) => this.tile(e, i));
    const isEffect = (anti: boolean) => (_: HTMLElement, i: number) => {
      const e = this.entries[i];
      return 'effect' in e && !!EFFECTS[e.effect].anti === anti;
    };
    $('lexicon-items').replaceChildren(...tiles.filter((_, i) => 'item' in this.entries[i]));
    $('lexicon-good').replaceChildren(...tiles.filter(isEffect(false)));
    $('lexicon-bad').replaceChildren(...tiles.filter(isEffect(true)));
    this.select(Math.min(this.pick, this.entries.length - 1));
  }

  close() {
    this.view?.close();
    this.view = null;
    this.clear();
  }

  private clear() {
    if (!this.shown) return;
    this.turntable.remove(this.shown.root);
    // Materialien der Gegenstände teilt sich das Spiel, nur die Münze gehört dieser Seite
    disposeTree(this.shown.root, this.shown.own);
    this.shown = null;
  }

  private tile(e: Entry, i: number) {
    const b = document.createElement('button');
    b.className = 'lexicon-tile';
    const name = 'item' in e ? ITEMS[e.item].name : EFFECTS[e.effect].name;
    if ('item' in e) {
      const img = document.createElement('img');
      img.alt = '';
      b.append(img);
      // Eins nach dem anderen, damit die Seite sofort da ist
      setTimeout(() => b.isConnected && (img.src = this.source.thumb(e.item)), 80 + i * 45);
    } else b.innerHTML = `<span class="coin ${EFFECTS[e.effect].anti ? 'anti' : 'good'}">${effectIcon(e.effect)}</span>`;
    const label = document.createElement('small');
    label.textContent = name;
    b.append(label);
    b.dataset.entry = String(i);
    b.onclick = () => this.select(i);
    return b;
  }

  private select(i: number) {
    this.pick = i;
    const e = this.entries[i];
    this.clear();
    if ('item' in e) {
      const { model, tick, center, radius } = this.source.model(e.item);
      const root = new THREE.Group();
      model.position.sub(center);
      root.add(model);
      this.shown = { root, tick, own: false };
      this.distance = (radius / Math.sin(THREE.MathUtils.degToRad(15))) * 0.95;
      this.turntable.rotation.set(0, 0, 0);
    } else {
      this.shown = { root: coin(e.effect), own: true };
      this.distance = 4.9;
      this.turntable.rotation.set(0, -0.5, 0);
    }
    this.turntable.add(this.shown.root);
    this.spin = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.6;
    this.frame();
    const info = 'item' in e ? { name: ITEMS[e.item].name, text: ITEMS[e.item].description } : { name: EFFECTS[e.effect].name, text: EFFECTS[e.effect].text ?? '' };
    $('lexicon-name').textContent = info.name;
    $('lexicon-text').textContent = info.text;
    $('lexicon').querySelectorAll<HTMLElement>('.lexicon-tile').forEach((t) => {
      t.classList.toggle('active', t.dataset.entry === String(i));
      t.setAttribute('aria-pressed', String(t.dataset.entry === String(i)));
    });
  }

  private frame() {
    const cam = this.view?.camera;
    if (!cam) return;
    const isItem = this.shown && !this.shown.own;
    cam.position.set(0, isItem ? 0.5 : 0.12, 1).normalize().multiplyScalar(this.distance);
    cam.near = this.distance / 50;
    cam.far = this.distance * 5;
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
  }
}
