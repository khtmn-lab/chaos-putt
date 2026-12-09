import './style.css';
import { COURSE } from './courses';
import { Game } from './game';
import { onlineAvailable, randomRoomCode, Room, saveRound, type PlayerInfo } from './net';

const COLORS = ['#ff4d6d', '#4dabff', '#ffd23f', '#5ee07a', '#c77dff', '#ff8c42', '#ffffff', '#3de0d0'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  menu: $('menu'),
  lobby: $('lobby'),
  hud: $('hud'),
  end: $('end'),
  name: $<HTMLInputElement>('name'),
  code: $<HTMLInputElement>('code'),
  colors: $('colors'),
  menuError: $('menu-error'),
  lobbyCode: $('lobby-code'),
  lobbyPlayers: $('lobby-players'),
  startBtn: $<HTMLButtonElement>('start'),
  lobbyHint: $('lobby-hint'),
  holeInfo: $('hole-info'),
  strokeInfo: $('stroke-info'),
  power: $('power-fill'),
  toast: $('toast'),
  board: $('board'),
  endBoard: $('end-board'),
};

// ---------- Zustand ----------

const myId = crypto.randomUUID();
let myColor = localStorage.getItem('cp-color') ?? COLORS[Math.floor(Math.random() * COLORS.length)];
ui.name.value = localStorage.getItem('cp-name') ?? '';

let room: Room | null = null;
let game: Game | null = null;
let holeIndex = 0;
let players: PlayerInfo[] = [];
/** scores[playerId][hole] = Schläge */
const scores = new Map<string, number[]>();

// ---------- Farbwahl ----------

function renderColors() {
  ui.colors.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch' + (c === myColor ? ' active' : '');
    b.style.background = c;
    b.onclick = () => {
      myColor = c;
      localStorage.setItem('cp-color', c);
      renderColors();
    };
    ui.colors.appendChild(b);
  }
}
renderColors();

if (!onlineAvailable) {
  document.querySelectorAll<HTMLElement>('.online-only').forEach((el) => (el.style.display = 'none'));
  $('offline-note').style.display = 'block';
}

const params = new URLSearchParams(location.search);
if (params.get('room')) ui.code.value = params.get('room')!.toUpperCase();

function me(): PlayerInfo {
  const name = ui.name.value.trim() || 'Spieler';
  localStorage.setItem('cp-name', name);
  return { id: myId, name, color: myColor, joinedAt: Date.now() };
}

function show(screen: 'menu' | 'lobby' | 'hud' | 'end') {
  for (const s of ['menu', 'lobby', 'hud', 'end'] as const) ui[s].classList.toggle('hidden', s !== screen);
}

// ---------- Menü ----------

$('solo').onclick = () => {
  const p = me();
  players = [p];
  startGame();
};

$('create').onclick = () => joinRoom(randomRoomCode());
$('join').onclick = () => {
  const code = ui.code.value.trim().toUpperCase();
  if (code.length < 4) {
    ui.menuError.textContent = 'Bitte einen Raumcode eingeben.';
    return;
  }
  joinRoom(code);
};

async function joinRoom(code: string) {
  ui.menuError.textContent = '';
  try {
    room = new Room(code, me(), {
      onPlayers: (list) => {
        const gone = players.filter((p) => !list.some((l) => l.id === p.id));
        for (const g of gone) game?.removeGhost(g.id);
        players = list;
        renderLobby();
        renderBoard();
      },
      onStart: () => startGame(),
      onBall: (s) => {
        const p = players.find((x) => x.id === s.id);
        if (!game || !p) return;
        game.setGhost(s.id, p.color, s.hole === holeIndex ? s.p : null);
      },
      onScore: (s) => {
        setScore(s.id, s.hole, s.strokes);
      },
    });
    await room.join();
    history.replaceState(null, '', `?room=${code}`);
    show('lobby');
    renderLobby();
  } catch (e) {
    ui.menuError.textContent = (e as Error).message;
    room = null;
  }
}

function renderLobby() {
  if (!room) return;
  ui.lobbyCode.textContent = room.code;
  ui.lobbyPlayers.innerHTML = players
    .map((p, i) => `<li><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}${i === 0 ? ' 👑' : ''}</li>`)
    .join('');
  ui.startBtn.style.display = room.isHost ? '' : 'none';
  ui.lobbyHint.textContent = room.isHost ? 'Du bist Host. Starte, wenn alle da sind.' : 'Warte, bis der Host startet …';
}

$('copy-link').onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  toast('Einladungslink kopiert!');
};

ui.startBtn.onclick = () => {
  room?.start();
  startGame();
};

// ---------- Spiel ----------

function startGame() {
  show('hud');
  scores.clear();
  holeIndex = 0;
  if (!game) {
    game = new Game($('stage'), myColor, {
      onStroke: (n) => (ui.strokeInfo.textContent = `Schläge: ${n}`),
      onPower: (p) => (ui.power.style.width = `${p * 100}%`),
      onBallMove: (p) => room?.sendBall({ id: myId, hole: holeIndex, p }),
      onSunk: (n) => holeDone(n),
    });
  }
  loadHole(0);
}

function loadHole(i: number) {
  holeIndex = i;
  const h = COURSE[i];
  game!.loadHole(h);
  ui.holeInfo.textContent = `Loch ${i + 1}/${COURSE.length} · ${h.name} · Par ${h.par}`;
  ui.strokeInfo.textContent = 'Schläge: 0';
  renderBoard();
}

function holeDone(strokes: number) {
  const par = COURSE[holeIndex].par;
  setScore(myId, holeIndex, strokes);
  room?.sendScore({ id: myId, hole: holeIndex, strokes });
  toast(strokes === 1 ? 'HOLE IN ONE! 🎉' : scoreName(strokes - par));
  setTimeout(() => {
    if (holeIndex + 1 < COURSE.length) loadHole(holeIndex + 1);
    else finish();
  }, 1800);
}

function finish() {
  const mine = scores.get(myId) ?? [];
  if (room) saveRound(room.code, me().name, mine);
  show('end');
  renderBoard();
}

$('again').onclick = () => {
  if (room && !room.isHost) {
    toast('Nur der Host kann eine neue Runde starten.');
    return;
  }
  room?.start();
  startGame();
};
$('to-menu').onclick = () => location.assign(location.pathname);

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
  const head = `<tr><th></th>${COURSE.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Σ</th></tr>`;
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
          (_, i) => `<td>${s[i] ?? (i === holeIndex && p.id === myId ? '…' : '')}</td>`,
        ).join('')}<td><b>${total}</b></td></tr>`,
    )
    .join('');
  const html = `<table>${head}${par}${rows}</table>`;
  ui.board.innerHTML = html;
  ui.endBoard.innerHTML = html;
}

let toastTimer = 0;
function toast(msg: string) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), 1600);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    ui.board.classList.toggle('hidden');
  }
});

show('menu');

// Entwickler-Hilfe: ?debug in der URL → im Konsolenfenster cp.loadHole(2) usw.
if (params.has('debug')) Object.assign(window, { cp: { loadHole, get game() { return game; } } });
