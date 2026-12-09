import './style.css';
import { COURSE } from './courses';
import { Game } from './game';
import {
  getDirectory,
  onlineAvailable,
  randomRoomCode,
  Room,
  saveRound,
  type LobbyListing,
  type LobbyMeta,
  type PlayerInfo,
} from './net';

const COLORS = ['#ff4d6d', '#4dabff', '#ffd23f', '#5ee07a', '#c77dff', '#ff8c42', '#ffffff', '#3de0d0'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SCREENS = ['home', 'browse', 'create', 'code', 'lobby', 'hud', 'end'] as const;
let paused = false;
type Screen = (typeof SCREENS)[number];

// ---------- Zustand ----------

const myId = crypto.randomUUID();
let myColor = localStorage.getItem('cp-color') ?? COLORS[Math.floor(Math.random() * COLORS.length)];
const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('cp-name') ?? '';

let room: Room | null = null;
let inGame = false;
let holeIndex = 0;
let players: PlayerInfo[] = [];
/** scores[playerId][hole] = Schläge */
const scores = new Map<string, number[]>();

const game = new Game($('stage'), myColor, {
  onStroke: (n) => ($('stroke-info').textContent = `Schläge: ${n}`),
  onPower: (p) => ($('power-fill').style.width = `${p * 100}%`),
  onBallMove: (p) => room?.sendBall({ id: myId, hole: holeIndex, p }),
  onSunk: (n) => holeDone(n),
});
game.showcase(COURSE[2]);

// ---------- Navigation ----------

function show(screen: Screen) {
  setPaused(false);
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== screen);
  document.body.classList.toggle('playing', screen === 'hud');
  if (screen === 'browse') watchDirectory();
}

document.querySelectorAll<HTMLElement>('[data-go]').forEach((el) => {
  el.addEventListener('click', () => {
    const target = el.dataset.go as Screen;
    if (target !== 'home' && !requireName()) return;
    if (target === 'create') $<HTMLInputElement>('lobby-name').value = `${myName()}s Lobby`;
    show(target);
    if (target === 'code') $<HTMLInputElement>('code-input').focus();
  });
});

function myName() {
  return nameInput.value.trim() || 'Spieler';
}

function requireName(): boolean {
  if (nameInput.value.trim()) {
    localStorage.setItem('cp-name', nameInput.value.trim());
    $('home-error').textContent = '';
    return true;
  }
  $('home-error').textContent = 'Bitte gib zuerst deinen Namen ein.';
  nameInput.focus();
  return false;
}

function me(lobby?: LobbyMeta): PlayerInfo {
  return { id: myId, name: myName(), color: myColor, joinedAt: Date.now(), lobby };
}

// ---------- Profil ----------

function renderColors() {
  const box = $('colors');
  box.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch' + (c === myColor ? ' active' : '');
    b.style.background = c;
    b.setAttribute('aria-label', `Farbe ${c}`);
    b.onclick = () => {
      myColor = c;
      localStorage.setItem('cp-color', c);
      game.setBallColor(c);
      renderColors();
    };
    box.appendChild(b);
  }
}
renderColors();

if (!onlineAvailable) {
  document.querySelectorAll<HTMLElement>('.online-only').forEach((el) => (el.hidden = true));
  $('offline-note').hidden = false;
}

// ---------- Öffentliche Lobbys ----------

let watching = false;
function watchDirectory() {
  const dir = getDirectory();
  if (!dir || watching) return;
  watching = true;
  dir.onChange = renderListings;
  renderListings(dir.listings);
}

function renderListings(list: LobbyListing[]) {
  const ul = $('lobby-list');
  $('lobby-empty').hidden = list.length > 0;
  ul.innerHTML = '';
  for (const l of list) {
    const full = l.players >= l.maxPlayers;
    const li = document.createElement('li');
    li.className = 'lobby-item';
    li.innerHTML = `
      <div class="info">
        <div class="title">${escapeHtml(l.name)}</div>
        <div class="meta">Host: ${escapeHtml(l.host)} &middot; ${l.inGame ? 'Spiel läuft' : 'Wartet auf Spieler'}</div>
      </div>
      <span class="count">${l.players}/${l.maxPlayers}</span>`;
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.textContent = full ? 'Voll' : l.inGame ? 'Läuft' : 'Beitreten';
    btn.disabled = full || l.inGame;
    btn.onclick = () => joinRoom(l.code);
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

// Verzeichnis schon beim Laden verbinden, damit die Liste sofort da ist
if (onlineAvailable) getDirectory();

// ---------- Lobby erstellen / beitreten ----------

function segmented(id: string): () => string {
  const box = $(id);
  box.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    }),
  );
  return () => (box.querySelector('button.active') as HTMLElement).dataset.value!;
}
const getVisibility = segmented('visibility');
const getMaxPlayers = segmented('max-players');

$('create-confirm').onclick = () => {
  const meta: LobbyMeta = {
    name: $<HTMLInputElement>('lobby-name').value.trim() || `${myName()}s Lobby`,
    isPublic: getVisibility() === 'public',
    maxPlayers: Number(getMaxPlayers()),
  };
  joinRoom(randomRoomCode(), meta);
};

const codeInput = $<HTMLInputElement>('code-input');
codeInput.addEventListener('input', () => (codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '')));
codeInput.addEventListener('keydown', (e) => e.key === 'Enter' && $('code-join').click());
$('code-join').onclick = () => {
  const code = codeInput.value.trim();
  if (code.length < 5) {
    $('code-error').textContent = 'Der Code hat 5 Zeichen.';
    return;
  }
  joinRoom(code);
};

async function joinRoom(code: string, meta?: LobbyMeta) {
  if (!requireName()) {
    show('home');
    return;
  }
  $('code-error').textContent = '';
  const r = new Room(code, me(meta), {
    onPlayers: (list) => {
      const gone = players.filter((p) => !list.some((l) => l.id === p.id));
      for (const g of gone) game.removeGhost(g.id);
      players = list;
      onRoomChanged();
    },
    onStart: () => startGame(),
    onBall: (s) => {
      const p = players.find((x) => x.id === s.id);
      if (!p) return;
      game.setGhost(s.id, p.color, inGame && s.hole === holeIndex ? s.p : null);
    },
    onScore: (s) => setScore(s.id, s.hole, s.strokes),
  });
  try {
    await r.join();
  } catch (e) {
    $('code-error').textContent = (e as Error).message;
    return;
  }
  room = r;

  // Kurz warten, bis die Spielerliste da ist, dann prüfen, ob es die Lobby gibt und Platz ist
  await new Promise((res) => setTimeout(res, 700));
  if (room !== r) return;
  const lobbyMeta = r.meta;
  if (!meta && (!lobbyMeta || players.length <= 1)) {
    leaveRoom();
    $('code-error').textContent = 'Diese Lobby gibt es nicht (mehr).';
    show('code');
    return;
  }
  const myIndex = players.findIndex((p) => p.id === myId);
  if (lobbyMeta && myIndex >= lobbyMeta.maxPlayers) {
    leaveRoom();
    $('code-error').textContent = 'Die Lobby ist leider voll.';
    show('code');
    return;
  }

  history.replaceState(null, '', `?room=${code}`);
  show('lobby');
  onRoomChanged();
}

function leaveRoom() {
  room?.leave();
  room = null;
  players = [];
  inGame = false;
  getDirectory()?.publish(null);
  history.replaceState(null, '', location.pathname);
}

$('leave').onclick = () => {
  leaveRoom();
  game.showcase(COURSE[2]);
  show('home');
};

/** Wird bei jeder Änderung der Spielerliste aufgerufen */
function onRoomChanged() {
  if (!room) return;
  // Host weg? Dann übernimmt der nächste die Einstellungen.
  if (room.isHost && !room.me.lobby && room.meta) room.claimMeta(room.meta);
  publishListing();
  renderLobby();
  renderBoard();
}

function publishListing() {
  const dir = getDirectory();
  if (!dir || !room) return;
  const meta = room.meta;
  if (room.isHost && meta?.isPublic) {
    dir.publish({ ...meta, code: room.code, host: myName(), players: players.length, inGame });
  } else {
    dir.publish(null);
  }
}

function renderLobby() {
  if (!room) return;
  const meta = room.meta;
  const max = meta?.maxPlayers ?? 8;
  $('lobby-title').textContent = meta?.name ?? 'Lobby';
  const badge = $('lobby-badge');
  badge.textContent = meta?.isPublic ? 'Öffentlich' : 'Privat';
  badge.classList.toggle('private', !meta?.isPublic);
  $('lobby-code').textContent = room.code;
  $('lobby-count').textContent = `(${players.length}/${max})`;

  const slots: string[] = [];
  for (let i = 0; i < max; i++) {
    const p = players[i];
    if (!p) {
      slots.push('<li class="empty-slot">Freier Platz</li>');
      continue;
    }
    slots.push(
      `<li class="${p.id === myId ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span><span class="name">${escapeHtml(p.name)}</span>${i === 0 ? '<span class="tag">Host</span>' : ''}</li>`,
    );
  }
  $('lobby-players').innerHTML = slots.join('');

  const par = COURSE.reduce((a, h) => a + h.par, 0);
  $('course-summary').innerHTML = `${COURSE.length} Bahnen &middot; Par ${par}<br>${COURSE.map((h) => escapeHtml(h.name)).join(', ')}`;

  const start = $<HTMLButtonElement>('start');
  start.hidden = !room.isHost;
  $('lobby-hint').textContent = room.isHost
    ? players.length < 2
      ? 'Lade Freunde ein oder starte direkt.'
      : 'Alle bereit? Dann los.'
    : `Warte, bis ${players[0]?.name ?? 'der Host'} das Spiel startet.`;
}

$('copy-link').onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  toast('Einladungslink kopiert', true);
};

$('start').onclick = () => {
  room?.start();
  startGame();
};

// Einladungslink geöffnet?
const params = new URLSearchParams(location.search);
const linkCode = params.get('room')?.toUpperCase();
if (linkCode && onlineAvailable) {
  codeInput.value = linkCode;
  if (nameInput.value.trim()) joinRoom(linkCode);
  else {
    show('home');
    $('home-error').textContent = 'Gib deinen Namen ein und tritt dann mit dem Code bei.';
  }
}

// ---------- Spiel ----------

$('solo').onclick = () => {
  if (!requireName()) return;
  leaveRoom();
  players = [me()];
  startGame();
};

function startGame() {
  inGame = true;
  publishListing();
  show('hud');
  scores.clear();
  game.setBallColor(myColor);
  loadHole(0);
}

function loadHole(i: number) {
  holeIndex = i;
  const h = COURSE[i];
  game.loadHole(h);
  $('hole-info').textContent = `Loch ${i + 1}/${COURSE.length} · ${h.name} · Par ${h.par}`;
  $('stroke-info').textContent = 'Schläge: 0';
  renderBoard();
}

function holeDone(strokes: number) {
  const par = COURSE[holeIndex].par;
  setScore(myId, holeIndex, strokes);
  room?.sendScore({ id: myId, hole: holeIndex, strokes });
  toast(strokes === 1 ? 'Hole in One!' : scoreName(strokes - par));
  setTimeout(() => {
    if (!inGame) return;
    if (holeIndex + 1 < COURSE.length) loadHole(holeIndex + 1);
    else finish();
  }, 1800);
}

function finish() {
  inGame = false;
  publishListing();
  const mine = scores.get(myId) ?? [];
  if (room) saveRound(room.code, myName(), mine);
  show('end');
  renderBoard();
  $('again').hidden = !!room && !room.isHost;
}

$('again').onclick = () => {
  room?.start();
  startGame();
};
$('to-menu').onclick = () => {
  if (room) {
    show('lobby');
    renderLobby();
  } else show('home');
  game.showcase(COURSE[2]);
};

function setScore(id: string, hole: number, strokes: number) {
  const arr = scores.get(id) ?? [];
  arr[hole] = strokes;
  scores.set(id, arr);
  renderBoard();
}

function scoreName(diff: number) {
  const names: Record<number, string> = { [-3]: 'Albatros!', [-2]: 'Eagle!', [-1]: 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Doppel-Bogey' };
  return names[diff] ?? `+${diff}`;
}

function renderBoard() {
  const head = `<tr><th></th>${COURSE.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Gesamt</th></tr>`;
  const par = `<tr class="par"><td>Par</td>${COURSE.map((h) => `<td>${h.par}</td>`).join('')}<td>${COURSE.reduce((a, h) => a + h.par, 0)}</td></tr>`;
  const rows = players
    .map((p) => {
      const s = scores.get(p.id) ?? [];
      const total = s.reduce((a, b) => a + (b ?? 0), 0);
      return { p, s, total, done: s.filter((x) => x != null).length };
    })
    .sort((a, b) => b.done - a.done || a.total - b.total)
    .map(
      ({ p, s, total }) =>
        `<tr${p.id === myId ? ' class="me"' : ''}><td><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}</td>${COURSE.map(
          (_, i) => `<td>${s[i] ?? (i === holeIndex && p.id === myId ? '·' : '')}</td>`,
        ).join('')}<td><b>${total}</b></td></tr>`,
    )
    .join('');
  const html = `<table>${head}${par}${rows}</table>`;
  $('board').innerHTML = html;
  $('end-board').innerHTML = html;
}

let toastTimer = 0;
function toast(msg: string, small = false) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('small', small);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 1600);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// ---------- Pausenmenü ----------

function setPaused(p: boolean) {
  paused = p;
  game.paused = p;
  if (p) game.cancelCharge();
  $('pause').classList.toggle('hidden', !p);
  $('leave-game').textContent = room ? 'Lobby verlassen' : 'Zum Hauptmenü';
}

$('menu-btn').onclick = () => setPaused(true);
$('resume').onclick = () => setPaused(false);
$('leave-game').onclick = () => {
  leaveRoom();
  inGame = false;
  game.showcase(COURSE[2]);
  show('home');
};

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && inGame && !$('hud').classList.contains('hidden')) {
    if (paused) setPaused(false);
    else if (!game.cancelCharge()) setPaused(true);
    return;
  }
  if (e.key === 'Tab' && inGame) {
    e.preventDefault();
    $('board').classList.toggle('hidden');
  }
});

if (!linkCode || !onlineAvailable) show('home');

// Entwickler-Hilfe: ?debug in der URL → in der Konsole cp.loadHole(2) usw.
if (params.has('debug')) Object.assign(window, { cp: { loadHole, game } });
