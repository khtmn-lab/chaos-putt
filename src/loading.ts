// Ladebildschirm: Bild der Landschaft mit Namen und Par, bis die erste Bahn einer Runde aufgebaut ist.
import './loading.css';
import { coursePreview } from './previews';

/** So lange bleibt er mindestens stehen (ms), sonst blitzt er nur kurz auf */
const MIN = 900;

const root = document.createElement('div');
root.id = 'loading';
root.hidden = true;
root.setAttribute('role', 'status');
root.innerHTML = '<img class="loading-back" alt=""><div class="loading-card"><img alt=""><div><b></b><span></span></div></div>';
document.body.append(root);

let timer = 0;

/** Nächstes gezeichnetes Bild; in einem Tab im Hintergrund zeichnet der Browser nicht, dort reicht der Timer */
const painted = () =>
  new Promise<void>((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    setTimeout(done, 150);
  });

/** Zeigt den Ladebildschirm, baut dahinter auf und blendet ihn dann aus */
export async function withLoading(theme: string, name: string, par: number, build: () => void) {
  clearTimeout(timer);
  const image = coursePreview(`campaign:${theme}`) ?? '';
  root.querySelectorAll('img').forEach((img) => (img.src = image));
  root.querySelector('b')!.textContent = name;
  root.querySelector('span')!.textContent = `Par ${par}`;
  root.classList.remove('done');
  root.hidden = false;
  const started = performance.now();
  await painted();
  try {
    build();
  } finally {
    await painted();
    timer = window.setTimeout(() => {
      root.classList.add('done');
      timer = window.setTimeout(() => (root.hidden = true), 400);
    }, Math.max(0, MIN - (performance.now() - started)));
  }
}
