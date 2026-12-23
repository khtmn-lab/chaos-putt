// Großer Ball auf „Mein Ball“, den man mit der Maus dreht. Der Grafikspeicher ist nur belegt, solange die Seite offen ist.
import * as THREE from 'three';
import { ballMaterial } from './skins';

const SPIN = 0.5;
/** Drehtempo nach dem Anstupsen */
const POKE = 9;

export class BallView {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  private ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40));
  private look = { color: '#ffffff', skin: '' };
  private spin = SPIN;
  private last = 0;

  /** poked = angetippt, ohne zu ziehen */
  constructor(private box: HTMLElement, poked: () => void) {
    this.camera.position.z = 4.3;
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-2, 3, 4);
    this.scene.add(this.ball, sun, new THREE.HemisphereLight(0xffffff, 0x6d8a70, 1.5));
    // Startstellung: Vorderseite der Textur (mit den Buchstaben) zum Betrachter
    this.ball.rotation.set(0.15, -Math.PI / 2, 0);
    let from: { x: number; y: number } | null = null;
    let moved = 0;
    box.onpointerdown = (e) => {
      box.setPointerCapture(e.pointerId);
      from = { x: e.clientX, y: e.clientY };
      moved = 0;
      this.spin = 0;
    };
    box.onpointermove = (e) => {
      if (!from) return;
      moved += Math.hypot(e.clientX - from.x, e.clientY - from.y);
      this.turn((e.clientX - from.x) * 0.012, (e.clientY - from.y) * 0.012);
      from = { x: e.clientX, y: e.clientY };
    };
    box.onpointercancel = () => (from = null);
    box.onpointerup = () => {
      if (from && moved < 6) {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.spin = POKE;
        poked();
      }
      from = null;
    };
    box.onkeydown = (e) => {
      const d = { arrowleft: [-0.2, 0], arrowright: [0.2, 0], arrowup: [0, -0.2], arrowdown: [0, 0.2] }[e.key.toLowerCase()];
      if (!d) return;
      e.preventDefault();
      this.spin = 0;
      this.turn(d[0], d[1]);
    };
  }

  private turn(x: number, y: number) {
    this.ball.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), x);
    this.ball.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), y);
  }

  set(color: string, skin: string) {
    this.look = { color, skin };
    if (this.renderer) this.paint();
  }

  private paint() {
    this.clean();
    this.ball.material = ballMaterial(this.look.color, this.look.skin);
  }

  private clean() {
    (this.ball.material as THREE.Material).dispose();
  }

  show(on: boolean) {
    if (on === !!this.renderer) return;
    if (!on) {
      this.clean();
      this.renderer!.setAnimationLoop(null);
      this.renderer!.dispose();
      this.renderer!.forceContextLoss();
      this.renderer!.domElement.remove();
      this.renderer = null;
      return;
    }
    const size = this.box.clientWidth || 160;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setSize(size, size);
    this.box.append(r.domElement);
    this.spin = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SPIN;
    this.last = 0;
    this.paint();
    r.setAnimationLoop((t) => {
      const dt = this.last ? (t - this.last) / 1000 : 0;
      if (this.spin) this.ball.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), dt * this.spin);
      if (this.spin > SPIN) this.spin = Math.max(SPIN, this.spin * Math.exp(-1.6 * dt));
      this.last = t;
      r.render(this.scene, this.camera);
    });
  }
}
