// Kleine 3D-Ansicht in einem Menü. Grafikspeicher ist nur belegt, solange sie offen ist.
import * as THREE from 'three';

export interface View3D {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  close: () => void;
}

/** frame bekommt die Sekunden seit dem letzten Bild; false = es hat sich nichts geändert, nicht zeichnen */
export function openView(box: HTMLElement, scene: THREE.Scene, fov: number, frame: (dt: number) => boolean | void, resized?: (camera: THREE.PerspectiveCamera) => void): View3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 60);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  box.append(renderer.domElement);
  let dirty = true;
  const fit = () => {
    const w = box.clientWidth || 1, h = box.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    resized?.(camera);
    dirty = true;
  };
  const watch = new ResizeObserver(fit);
  watch.observe(box);
  fit();
  let last = 0;
  renderer.setAnimationLoop((t) => {
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    if (frame(dt) === false && !dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  });
  return {
    renderer,
    camera,
    close: () => {
      watch.disconnect();
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** Ziehen mit Maus oder Finger, Pfeiltasten gehen auch. Werte in Pixeln */
export function onDrag(box: HTMLElement, move: (x: number, y: number) => void) {
  let from: { x: number; y: number } | null = null;
  box.addEventListener('pointerdown', (e) => {
    box.setPointerCapture(e.pointerId);
    from = { x: e.clientX, y: e.clientY };
  });
  box.addEventListener('pointermove', (e) => {
    if (!from) return;
    move(e.clientX - from.x, e.clientY - from.y);
    from = { x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, () => (from = null));
  box.addEventListener('keydown', (e) => {
    const d = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, [number, number]>)[e.key];
    if (!d) return;
    e.preventDefault();
    move(...d);
  });
}

export function disposeTree(root: THREE.Object3D, materials = true) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    if (!materials || !m.material) return;
    for (const mat of [m.material].flat()) {
      (mat as THREE.MeshStandardMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
