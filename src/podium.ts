// Siegerehrung: die drei besten Bälle auf einem Podest, das als kleine Insel über dem letzten Loch schwebt.
// So steht nie ein Baum oder Hindernis im Bild und die Landschaft ist rundherum zu sehen.
import * as THREE from 'three';
import { playCupEffect } from './ball-effects';
import type { Effects } from './effects';
import type { TagTarget } from './nametags';
import { ballMaterial } from './skins';

export interface PodiumPlayer {
  id: string;
  name: string;
  color: string;
  skin?: string;
  cup?: string;
  /** 1 bis 3; bei Gleichstand haben mehrere denselben Platz und stehen gleich hoch */
  place: number;
}

const BALL_R = 0.34;
const HEIGHTS = [0, 1.15, 0.78, 0.45];
const WIDTH = 1.15;
const TROPHY = ['', '#e8b53a', '#c3ccd2', '#c07d47'];

function numberTexture(place: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = TROPHY[place];
  g.beginPath();
  g.arc(64, 64, 58, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#17231c';
  g.font = '700 84px Fredoka, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(place), 64, 69);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Podium {
  group = new THREE.Group();
  tags: TagTarget[];
  private balls: { mesh: THREE.Mesh; rest: number; place: number; delay: number }[] = [];
  private t = 0;
  private nextCheer = 1.4;

  constructor(private players: PodiumPlayer[], ground: number, at: THREE.Vector3) {
    this.group.position.copy(at);
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    const lambert = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });
    const turf = new THREE.Color(ground).getHex();
    mesh(new THREE.CylinderGeometry(2.7, 2.5, 0.3, 24), lambert(turf), 0, -0.15);
    mesh(new THREE.ConeGeometry(2.45, 2.2, 11).rotateX(Math.PI), lambert(0x7a5638), 0, -1.4);

    // Mitte = Erster, links = Zweiter, rechts = Dritter
    players.slice(0, 3).forEach((p, i) => {
      const x = [0, -WIDTH, WIDTH][i];
      const h = HEIGHTS[p.place];
      mesh(new THREE.BoxGeometry(WIDTH - 0.02, h, 1.1), lambert(0xf2efe6), x, h / 2);
      mesh(new THREE.BoxGeometry(WIDTH + 0.02, 0.07, 1.18), lambert(0xb98d5c), x, h + 0.035);
      mesh(new THREE.CircleGeometry(0.17, 28), new THREE.MeshBasicMaterial({ map: numberTexture(p.place), transparent: true }), x, h / 2, 0.56).castShadow = false;
      const rest = h + 0.07 + BALL_R;
      const ball = mesh(new THREE.SphereGeometry(BALL_R, 40, 26), ballMaterial(p.color, p.skin), x, rest);
      // Vorderseite der Textur zur Kamera
      ball.rotation.y = -Math.PI / 2;
      // Der Dritte landet zuerst, der Sieger zuletzt
      this.balls.push({ mesh: ball, rest, place: p.place, delay: (3 - p.place) * 0.45 });
    });
    this.tags = this.balls.map((b, i) => ({ id: players[i].id, name: players[i].name, color: players[i].color, pos: new THREE.Vector3() }));
  }

  update(dt: number, camera: THREE.PerspectiveCamera, fx: Effects) {
    this.t += dt;
    this.balls.forEach((b, i) => {
      const t = this.t - b.delay;
      let y = b.rest;
      if (t < 0.5) y += 5 * (1 - Math.max(0, t) / 0.5) ** 2;
      else if (b.place === 1) y += Math.abs(Math.sin((t - 0.5) * 3.4)) * 0.32;
      b.mesh.visible = t > 0;
      b.mesh.position.y = y;
      if (b.place === 1 && t > 0.5) b.mesh.rotation.y += dt * 0.9;
      this.tags[i].pos.copy(this.group.position).add(b.mesh.position);
      this.tags[i].pos.y += BALL_R;
    });
    if (this.t > this.nextCheer) {
      this.nextCheer += 2.6;
      const i = this.players.findIndex((p) => p.place === 1);
      playCupEffect(fx, this.players[i]?.cup, this.tags[i].pos.clone().setY(this.group.position.y + 1.5));
    }
    const c = this.group.position;
    const a = Math.sin(this.t * 0.35) * 0.4;
    // Hochformat: weiter weg, damit alle drei ins Bild passen
    const d = 5.6 * Math.max(1, 1.25 / camera.aspect);
    camera.position.set(c.x + Math.sin(a) * d, c.y + 1.7, c.z + Math.cos(a) * d);
    camera.lookAt(c.x, c.y + 0.95, c.z);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
