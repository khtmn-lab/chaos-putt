// Ball zum Anstupsen auf der Startseite: rollt weg, prallt an den Rändern ab und bleibt irgendwo liegen.
import './home-ball.css';
import * as THREE from 'three';
import { ballMaterial } from './skins';
import { sfx } from './sound';
import { openView, type View3D } from './view3d';

const SIZE = 72;
const EDGE = 18;
/** Anfangstempo in Pixeln pro Sekunde und Bremsung pro Sekunde */
const KICK = 1150;
const DRAG = 0.85;

export class HomeBall {
  private el = document.createElement('button');
  private view: View3D | null = null;
  private scene = new THREE.Scene();
  private ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32));
  /** Mitte des Balls */
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private placed = false;

  constructor(private root: HTMLElement, private look: () => { color: string; skin: string }, private poked: () => void) {
    this.el.className = 'home-ball';
    this.el.setAttribute('aria-label', 'Ball anstupsen');
    this.el.onclick = (e) => this.poke(e);
    root.append(this.el);
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-2, 3, 4);
    this.scene.add(this.ball, sun, new THREE.HemisphereLight(0xffffff, 0x6d8a70, 1.5));
    this.ball.rotation.set(0.15, -Math.PI / 2, 0);
  }

  show(on: boolean) {
    if (on === !!this.view) return;
    if (!on) {
      this.view!.close();
      this.view = null;
      (this.ball.material as THREE.Material).dispose();
      this.vx = this.vy = 0;
      return;
    }
    this.view = openView(this.el, this.scene, 30, (dt) => this.step(dt), (cam) => (cam.position.z = 4.05));
    this.paint();
    if (!this.placed) {
      this.x = this.root.clientWidth * 0.2;
      this.y = this.root.clientHeight - EDGE - SIZE / 2;
      this.placed = true;
    }
    this.place();
  }

  /** Farbe oder Design hat sich geändert */
  paint() {
    if (!this.view) return;
    (this.ball.material as THREE.Material).dispose();
    const { color, skin } = this.look();
    this.ball.material = ballMaterial(color, skin);
    this.view.renderer.render(this.scene, this.view.camera);
  }

  private poke(e: MouseEvent) {
    const box = this.el.getBoundingClientRect();
    // Weg vom Mauszeiger; mit der Tastatur oder genau mittig in eine zufällige Richtung
    let dx = e.detail ? box.left + box.width / 2 - e.clientX : 0;
    let dy = e.detail ? box.top + box.height / 2 - e.clientY : 0;
    if (Math.hypot(dx, dy) < 6) [dx, dy] = [Math.random() - 0.35, -Math.random()];
    const len = Math.hypot(dx, dy) || 1;
    this.vx = (dx / len) * KICK;
    this.vy = (dy / len) * KICK;
    sfx.play('putt', 0.6);
    this.poked();
  }

  private step(dt: number) {
    if (!this.vx && !this.vy) return this.inside();
    const r = SIZE / 2 + EDGE;
    let nx = this.x + this.vx * dt;
    let ny = this.y + this.vy * dt;
    const w = this.root.clientWidth, h = this.root.clientHeight;
    let bounce = false;
    if (nx < r || nx > w - r) {
      this.vx *= -0.8;
      bounce = true;
    }
    if (ny < r || ny > h - r) {
      this.vy *= -0.8;
      bounce = true;
    }
    nx = THREE.MathUtils.clamp(nx, r, Math.max(r, w - r));
    ny = THREE.MathUtils.clamp(ny, r, Math.max(r, h - r));
    const speed = Math.hypot(this.vx, this.vy);
    if (bounce) sfx.play('wall', Math.min(1, speed / KICK));
    // Rollt so weit, wie er sich dreht
    const mx = nx - this.x, my = ny - this.y;
    this.ball.rotateOnWorldAxis(new THREE.Vector3(my, mx, 0).normalize(), Math.hypot(mx, my) / (SIZE / 2));
    this.x = nx;
    this.y = ny;
    const next = speed * Math.exp(-DRAG * dt) - 70 * dt;
    const k = next > 8 ? next / speed : 0;
    this.vx *= k;
    this.vy *= k;
    this.place();
    return true;
  }

  /** Nach einer Größenänderung des Fensters im Bild halten */
  private inside() {
    const r = SIZE / 2 + EDGE;
    const x = Math.min(this.x, Math.max(r, this.root.clientWidth - r));
    const y = Math.min(this.y, Math.max(r, this.root.clientHeight - r));
    if (x === this.x && y === this.y) return false;
    this.x = x;
    this.y = y;
    this.place();
    return true;
  }

  private place() {
    this.el.style.transform = `translate(${this.x - SIZE / 2}px, ${this.y - SIZE / 2}px)`;
  }
}
