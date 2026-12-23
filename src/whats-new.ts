// „Was ist neu“: nach einem Update erscheint einmal ein Hinweis, die Liste steht auch in den Einstellungen.
import './whats-new.css';
import { dismiss, notify } from './online/notice';

/** Neueste zuerst. id zählt hoch; ein neuer Eintrag löst den Hinweis aus */
const NEWS: { id: number; date: string; items: string[] }[] = [
  {
    id: 3,
    date: '23.12.2026',
    items: [
      'Neu zum Aufstellen: Falsches Loch, Boxhandschuh und Rasensprenger',
      'Neu in den Kisten: Flummi, Lochdeckel und Kraft verdeckt',
      'Elf alte Gegenstände und Kisteninhalte sind raus',
    ],
  },
  {
    id: 2,
    date: '23.12.2026',
    items: ['Menüs mit mehr Platz und Bildern', 'Pokale für schwere Kampagnen im Pokalzimmer'],
  },
  {
    id: 1,
    date: '23.12.2026',
    items: [
      'Spielerrang mit Punkten für jede Runde',
      'Pokalzimmer mit deinen Medaillen',
      'Namensschild mit Farbe, Rahmen und Titel',
      'Profile deiner Freunde',
      'Bis zu 6 eigene Bälle',
      'Geheime Erfolge und eine goldene Ballspur',
      'Alle Gegenstände zum Nachschlagen',
      'Zeichen für jede Spielerfarbe',
      'Einstellungen im Account',
      'Neue Klänge und mehr Musik',
      'Weltkarte, Sammelalbum und neue Löcher',
      'Strecken gemeinsam bauen',
      'Chaos-Hafen, Riesenhammer, Wellenboden und Schild',
      'Stechen bei Gleichstand',
      'Schöneres Licht, Wasser und Gras',
    ],
  },
];

const SEEN = 'cp-news';

/** known = hat hier schon gespielt; wer neu ist, braucht keinen Hinweis */
export function announceNews(known: boolean, open: () => void) {
  const latest = NEWS[0].id;
  const seen = Number(localStorage.getItem(SEEN)) || 0;
  if (seen >= latest) return;
  const done = () => localStorage.setItem(SEEN, String(latest));
  if (!known) return done();
  notify({ key: 'news', text: 'Es gibt Neues', action: 'Ansehen', run: open, closed: done });
}

export function renderNews() {
  dismiss('news');
  localStorage.setItem(SEEN, String(NEWS[0].id));
  document.getElementById('news-list')!.replaceChildren(
    ...NEWS.map((n) => {
      const section = document.createElement('section');
      section.className = 'field news-entry';
      const date = document.createElement('span');
      date.className = 'field-label';
      date.textContent = n.date;
      const ul = document.createElement('ul');
      ul.append(
        ...n.items.map((t) => {
          const li = document.createElement('li');
          li.textContent = t;
          return li;
        }),
      );
      section.append(date, ul);
      return section;
    }),
  );
}
