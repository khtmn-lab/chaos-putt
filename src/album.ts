// Sammelalbum: welche versteckten Golfbälle noch fehlen, eine Zeile pro Kampagne.
import './album.css';
import { bonusFor, CAMPAIGNS } from './course';
import { foundBalls } from './hidden';
import { bestScores } from './practice';

interface Hooks {
  /** Ein schon gespieltes Loch direkt öffnen, um dort zu suchen */
  search: (course: string, hole: number) => void;
  bonus: (id: string) => void;
}

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5-5.8-3.2-5.8 3.2 1.3-6.5L2.6 9.4l6.6-.8z"/></svg>';

export function renderAlbum(count: HTMLElement, list: HTMLElement, hooks: Hooks) {
  let sum = 0;
  list.replaceChildren(
    ...CAMPAIGNS.map((c) => {
      const found = foundBalls(c.id);
      sum += found.length;
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'album-name';
      name.textContent = c.name;
      li.append(name);
      const best = bestScores(c.id);
      c.holes.forEach((h, i) => {
        const b = document.createElement('button');
        const has = found.includes(i);
        b.className = `album-ball${has ? ' found' : ''}`;
        b.textContent = String(i + 1);
        b.title = h.name;
        b.setAttribute('aria-label', `Loch ${i + 1}, ${h.name}: ${has ? 'gefunden' : 'fehlt'}`);
        // noch nicht gespielt: dort kommt man über die Kampagne hin
        b.disabled = has || best[i] == null;
        b.onclick = () => hooks.search(c.id, i);
        li.append(b);
      });
      const open = found.length === c.holes.length;
      const secret = document.createElement('button');
      secret.className = `album-ball album-secret${open ? ' found' : ''}`;
      secret.disabled = !open;
      secret.innerHTML = open ? STAR : '?';
      secret.setAttribute('aria-label', open ? 'Geheimes Loch spielen' : 'Geheimes Loch, noch zu');
      secret.onclick = () => hooks.bonus(bonusFor(c.id).id);
      li.append(secret);
      return li;
    }),
  );
  count.textContent = `${sum}/${CAMPAIGNS.length * 9}`;
}
