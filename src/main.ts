import './frame';
import { THEMES } from './scenery/themes';
import { renderEffects, type ActiveEffect } from './hud-effects';
import { sfx } from './sound';
import { music } from './music';
import { ambience } from './ambience';
import { bindMute } from './mute';
import './style.css';
import { CAMPAIGNS, COURSES, DEFAULT_COURSE, getCourse, hasCourse, hardId, isCampaignId, isCustomId, isHardId, type CourseDef } from './course';
import { fillCampaignSelect, isHardOpen, openCampaign, renderCampaigns, saveCampaignHole, savePracticeHole } from './campaign';
import { foundBalls, saveFound } from './hidden';
import { bestScores, canPractice, renderPractice } from './practice';
import { friendScores, getAccount, onAccount, playedWith } from './account/api';
import { progressChanged, saveBest } from './account/sync';
import { initAccount, isRanked, Records, records } from './account/ui';
import { Editor } from './editor/editor';
import { CourseBrowser, fillCourseSelect } from './editor/courses';
import { courseToDef, type CustomCourse } from './editor/format';
import { countPlay, ensureCourse, loadLocal, publish, registerLocal, saveLocal } from './editor/store';
import { CLASSIC } from './course/classic';
import { applyItem, ITEMS, randomOffer } from './course/items';
import { cleanColor, isRoomCode } from './validate';
import type { ItemType, PlacedItem } from './course/types';
import { Game, MAX_STROKES, REPLAY_MAX, type ShotRecord, type StatKey } from './game';
import { campaignScenery, pickScenery } from './scenery';
import { computeAwards } from './awards';
import { achievementCount } from './achievements';
import { loadStats, StatsRecorder } from './stats';
import { announce, StatsPage } from './stats-ui';
import { endCeremony, startCeremony } from './ceremony';
import { coursePreview } from './previews';
import { ProgressBar } from './progress';
import { keyOf } from './keys';
import { Settings } from './settings';
import { Tips } from './tips';
import { TrapScore } from './traps';
import { TRAILS } from './ball-effects';
import { BallPage, storedOwn, storedStyle } from './ball-page';
import { BallView } from './ball-view';
import { isOwn } from './own-ball';
import { DEFAULT_SKIN, getSkin, SKINS, skinPreview, type SkinId } from './skins';
import { isUnlocked, medalFor, medalIcon, medalLimit, UNLOCKS, unlockHint } from './medals';
import {
  getDirectory,
  onlineAvailable,
  randomRoomCode,
  Room,
  saveRound,
  type LobbyListing,
  type LobbyMeta,
  type PlayerInfo,
  type Stats,
} from './net';

const COLORS = ['#ff4d6d', '#4dabff', '#ffd23f', '#5ee07a', '#c77dff', '#ff8c42', '#ffffff', '#3de0d0'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SCREENS = ['home', 'play', 'campaign', 'practice', 'ball', 'account', 'manage', 'records', 'stats', 'browse', 'create', 'solo', 'code', 'lobby', 'hud', 'end', 'courses', 'editor'] as const;
let paused = false;
type Screen = (typeof SCREENS)[number];

// ---------- Zustand ----------

const myId = crypto.randomUUID();
let myColor = cleanColor(localStorage.getItem('cp-color'), COLORS[Math.floor(Math.random() * COLORS.length)]);
/** Gewähltes Design, solange es (noch) freigeschaltet ist */
function storedSkin(): SkinId {
  const { id } = getSkin(localStorage.getItem('cp-skin'));
  return isUnlocked(id) ? id : DEFAULT_SKIN;
}
let mySkin = storedSkin();
let myStyle = storedStyle();
const nameInput = $<HTMLInputElement>('name');
nameInput.value = localStorage.getItem('cp-name') ?? '';
const tips = new Tips($('tip'));

let room: Room | null = null;
let inGame = false;
let holeIndex = 0;
let players: PlayerInfo[] = [];
/** scores[playerId][hole] = Schläge */
const scores = new Map<string, number[]>();
/** Fallen-Punkte: abgezogene Schläge für Gegenstände, die andere erwischt haben */
const traps = new TrapScore();
/** Schläge insgesamt, abzüglich Fallen-Punkte */
const totalOf = (id: string) => (scores.get(id) ?? []).reduce((a, b) => a + (b ?? 0), 0) - traps.bonus(id);
/** Aktueller Modus/Kurs */
let course: CourseDef = getCourse(DEFAULT_COURSE);
let COURSE = course.holes;
function setCourse(id: string | undefined, override?: CourseDef) {
  course = override ?? getCourse(id);
  // Party-Modus: dieselbe Bahn mehrmals hintereinander
  COURSE = course.party ? Array.from({ length: course.party.rounds }, () => course.holes[0]) : course.holes;
}

// ---------- Party-Modus (Gegenstände platzieren) ----------
const BUILD_TIME = 40;
let phase: 'play' | 'build' = 'play';
let items: PlacedItem[] = [];
let buildRound = 0;
let buildStartedAt = 0;
let myPlaced = false;
const placedBy = new Set<string>();
const holeTime = () => COURSE[holeIndex]?.timeLimit ?? 120;
const holeMax = () => COURSE[holeIndex]?.maxStrokes ?? MAX_STROKES;
const SHOWCASE = CLASSIC.holes[2];
/** Kulisse hinter dem Menü: jedes Mal eine andere Landschaft */
function showMenuScene() {
  game.setScenery(pickScenery(newSeed(), 0));
  game.showcase(SHOWCASE);
}
/** Spieler, die beim Start der Runde dabei waren */
let participants: string[] = [];
let myStrokes = 0;
let myDone = false;
/** Wann der eigene Ball fertig war: kurz am Loch bleiben, bevor die Kamera zu den anderen springt */
let myDoneAt = 0;
const CUP_PAUSE = 1500;
let holeStartedAt = 0;
let advancing = false;
/** Aktuelle Schlagzahl der Mitspieler (für den Zuschauermodus) */
const liveStrokes = new Map<string, number>();
let spectating: string | null = null;

// ---------- Ehrungen und Wiederholungen ----------
/** Zähler für die Ehrungen: eigene laufend, die der anderen kommen am Spielende */
let myStats: Stats = {};
const statsBy = new Map<string, Stats>();
/** Beste Schläge aller Spieler im aktuellen Loch */
const holeShots = new Map<string, ShotRecord>();
let replayDone: (() => void) | null = null;

/** Dauerhafte Statistik; Testfahrten aus dem Editor zählen nicht */
const lifetime = new StatsRecorder((list) => {
  sfx.play('sparkle');
  for (const a of list) announce('Erfolg', a.name);
  const count = achievementCount(loadStats());
  for (const t of TRAILS) if (t.needs > count - list.length && t.needs <= count) announce('Neuer Schweif', t.name);
});

function addStat(key: StatKey, amount = 1) {
  if (!inGame) return;
  if (!testing && key !== 'longest' && key !== 'air') lifetime.add(key, amount);
  if (key === 'longest') myStats[key] = Math.max(myStats[key] ?? 0, amount);
  else myStats[key] = +((myStats[key] ?? 0) + amount).toFixed(2);
}

/** Aktive Power-Ups und Anti-Ups oben rechts */
let activeEffects: ActiveEffect[] = [];
let mirrorShots = 0;
function showEffects() {
  renderEffects($('effects'), mirrorShots > 0 ? [...activeEffects, { kind: 'mirror', shots: mirrorShots }] : activeEffects);
}

const game = new Game($('stage'), myColor, {
  onStroke: (n) => {
    myStrokes = n;
    if (n > 0) tips.learn('shot');
    if (n > 0) tips.learn('charge');
    $('stroke-info').textContent = strokesText(n);
    if (n > 0) {
      $('power-mark').hidden = false;
      $('power-mark').style.left = `${game.lastPower * 100}%`;
    }
  },
  onPower: (p) => {
    $('power-fill').style.width = `${p * 100}%`;
    document.body.classList.toggle('charging', p > 0);
  },
  // nur wenn schon jemand fertig ist und zuschauen kann
  onAim: (yaw, power) => {
    if (room && activePlayers().some((p) => p.id !== myId && scores.get(p.id)?.[holeIndex] != null)) room.sendAim({ id: myId, hole: holeIndex, yaw, power });
  },
  onBallMove: (p) => room?.sendBall({ id: myId, hole: holeIndex, p, strokes: myStrokes }),
  onSunk: (n, inCup) => holeDone(n, inCup ? 'cup' : 'max'),
  onItemUsed: (id) => {
    room?.sendUsed(id);
    removeItem(id);
  },
  onHit: (id, dv) => room?.sendHit(id, dv),
  onPowerup: (effects) => {
    activeEffects = effects;
    showEffects();
  },
  onDropBanana: (pos, normal) => {
    const item: PlacedItem = { id: crypto.randomUUID(), type: 'banana', pos, normal, yaw: Math.random() * Math.PI * 2, owner: myId };
    placeItem(item);
    room?.sendPlace(myId, item);
  },
  onMirror: (n) => {
    mirrorShots = n;
    showEffects();
  },
  onFun: (text) => toast(text, true),
  onStat: addStat,
  onTrap: (item) => {
    if (!inGame || item.owner === myId || !participants.includes(item.owner)) return;
    room?.sendTrap({ id: myId, caught: traps.add(myId, item.owner), hit: { owner: item.owner, type: item.type } });
    const owner = players.find((p) => p.id === item.owner);
    if (owner) toast(`${ITEMS[item.type].name} von ${owner.name}!`, true);
    renderBoard();
  },
  onShotEnd: (shot) => inGame && !testing && lifetime.shot(shot),
  onSlowmo: (on) => document.body.classList.toggle('slowmo', on),
});

/** Gegenstand entfernen (Mine nach dem Auslösen) */
function removeItem(id: string) {
  const before = items.length;
  items = items.filter((i) => i.id !== id);
  if (items.length !== before) game.setItems(items);
}

game.styleOf = (id) => (id ? (players.find((p) => p.id === id) ?? {}) : myStyle);
const settings = new Settings(game, tips);
// Klick-Geräusch für alle Knöpfe
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button, .btn, [data-go]')) sfx.play('click', 0.6);
});
bindMute((muted) => toast(muted ? 'Ton aus' : 'Ton an', true));
showMenuScene();

// ---------- Strecken-Editor und eigene Strecken ----------

registerLocal();
/** Testfahrt aus dem Editor läuft */
let testing: { course: CustomCourse; hole: number } | null = null;

const editor = new Editor(game, $('editor'), {
  exit: () => {
    showMenuScene();
    show('courses');
    courseBrowser.show();
  },
  test: (c, hole) => testCourse(c, hole),
  toast: (msg) => toast(msg, true),
});

const courseBrowser = new CourseBrowser($('courses'), {
  back: () => show('home'),
  edit: (c) => openEditor(c),
  solo: (id) => playCustomSolo(id),
  lobby: (id) => {
    show('create');
    $<HTMLInputElement>('lobby-name').value = `${myName()}s Lobby`;
    selectMode('mode', 'mode-custom', id, true);
  },
  author: () => myName(),
  toast: (msg) => toast(msg, true),
});

function openEditor(c: CustomCourse, hole = 0) {
  leaveRoom();
  show('editor');
  editor.open(c, hole);
}

/** Bahn aus dem Editor allein ausprobieren */
function testCourse(c: CustomCourse, hole: number) {
  testing = { course: c, hole };
  const def = courseToDef(c);
  players = [me()];
  startGame([myId], newSeed(), { ...def, holes: [def.holes[hole]], party: undefined });
  toast('Esc: zurück zum Editor', true);
}

function backToEditor() {
  if (!testing) return;
  const { course: c, hole } = testing;
  testing = null;
  endReplay();
  inGame = false;
  phase = 'play';
  game.startBuild(null);
  setSpectate(null);
  show('editor');
  editor.open(c, hole);
}

async function playCustomSolo(id: string) {
  if (!requireName(() => playCustomSolo(id))) return;
  try {
    await ensureCourse(id);
  } catch (e) {
    toast((e as Error).message, true);
    return;
  }
  soloMode = id;
  leaveRoom();
  players = [me()];
  startGame([myId]);
}

// ---------- Kampagnen ----------

/** Auswahl der Kampagnen mit aktuellem Fortschritt */
function showCampaigns() {
  show('campaign');
  campaignTabs.forEach((b) => b.setAttribute('aria-selected', String(!!b.dataset.hard === hardShown)));
  renderCampaigns($('campaign-list'), playCampaign, showPractice, hardShown);
}
/** Schwere Fassungen anzeigen statt der normalen */
let hardShown = false;
const campaignTabs = document.querySelectorAll<HTMLElement>('#campaign-level button');
campaignTabs.forEach((b) => (b.onclick = () => {
  hardShown = !!b.dataset.hard;
  showCampaigns();
}));

/** Designs, die zu Beginn der Runde schon frei waren */
let openBefore = new Set<SkinId>();
let hardBefore = false;
const openSkins = () => new Set(SKINS.map((s) => s.id).filter(isUnlocked));

/** Medaillen dieser Runde und neu freigeschaltete Ball-Designs am Rundenende */
function renderRewards(strokes: number[]) {
  const box = $('rewards');
  const complete = COURSE.every((_, i) => strokes[i] != null);
  box.hidden = !isCampaignId(course.id) || !complete;
  if (box.hidden) return;
  const medal = medalFor(course, strokes.reduce((a, b) => a + b, 0));
  const medals = ([1, 2, 3] as const).map(
    (m) => `<span class="reward-medal${m <= medal ? ' won' : ''}">${medalIcon(m)}${medalLimit(course, m)}</span>`,
  );
  box.innerHTML = `<div class="reward-medals">${medals.join('')}</div>`;
  box.querySelectorAll<HTMLElement>('.won .medal').forEach((el, i) => (el.style.animationDelay = `${0.2 + i * 0.25}s`));
  for (const id of openSkins()) {
    if (openBefore.has(id)) continue;
    const b = document.createElement('button');
    b.className = 'reward-ball';
    b.innerHTML = `<img alt="" src="${skinPreview(id, myColor, 88)}">${getSkin(id).name}`;
    b.setAttribute('aria-label', `${getSkin(id).name} benutzen`);
    b.onclick = () => {
      chooseSkin(id);
      box.querySelectorAll('.reward-ball').forEach((x) => x.classList.toggle('active', x === b));
    };
    box.appendChild(b);
  }
  if (!room && !hardBefore && isHardOpen(course.id)) {
    const b = document.createElement('button');
    const hard = hardId(course.id);
    b.className = 'reward-hard';
    b.textContent = 'Schwer spielen';
    b.onclick = () => playCampaign(hard, []);
    box.appendChild(b);
  }
  if (medal) sfx.play('sparkle');
  refreshUnlocks();
}

/** Startseite: Knopf zur zuletzt angefangenen Kampagne */
function renderContinue() {
  const open = openCampaign();
  const button = $('continue');
  button.hidden = !open;
  if (!open) return;
  $('continue-where').textContent = `${open.course.name} · Loch ${open.run.length + 1}`;
  button.onclick = () => requireName(() => button.click()) && playCampaign(open.course.id, open.run);
}

function playCampaign(id: string, run: number[]) {
  hardShown = isHardId(id);
  soloMode = id;
  leaveRoom();
  players = [me()];
  startGame([myId], newSeed(), undefined, run);
}

// ---------- Üben ----------

/** Ein einzelnes Loch wird geübt: seine Nummer im Kurs */
let practice: { hole: number } | null = null;
/** Nummer des laufenden Lochs im ganzen Kurs */
const courseHole = () => practice?.hole ?? holeIndex;
/** Nur beim Üben und bei der Testfahrt aus dem Editor darf man von vorn anfangen */
const canRestart = () => inGame && (!!practice || !!testing);

function showPractice(id: string) {
  if (isCampaignId(id)) hardShown = isHardId(id);
  show('practice');
  renderPractice($('practice-title'), $('practice-list'), id, (hole) => playPractice(id, hole));
  $('practice-back').onclick = () => (isCampaignId(id) ? showCampaigns() : openSolo());
}

function playPractice(id: string, hole: number) {
  soloMode = id;
  leaveRoom();
  players = [me()];
  const def = getCourse(id);
  practice = { hole };
  startGame([myId], newSeed(), { ...def, holes: [def.holes[hole]] });
}

function restartHole() {
  if (!canRestart()) return;
  setPaused(false);
  scores.clear();
  beginHole(0);
}
$('restart-hole').onclick = restartHole;
window.addEventListener('keydown', (e) => {
  if (keyOf(e) === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey && !paused) restartHole();
});

function openSolo() {
  show('solo');
  refreshCustomSelects();
  refreshSoloPractice();
}

/** Üben gibt es auf festen Kursen, sobald dort ein Loch gespielt ist */
function refreshSoloPractice() {
  const mode = getSoloMode();
  $('solo-practice').hidden = !mode || !isRanked(mode) || !canPractice(mode);
}
$('solo-practice').onclick = () => requireName(() => showPractice(getSoloMode())) && showPractice(getSoloMode());
$('solo-mode').addEventListener('click', refreshSoloPractice);

// ---------- Navigation ----------

function show(screen: Screen) {
  if (screen !== 'end') endCeremony();
  setPaused(false);
  if (screen !== 'hud') {
    $('build').hidden = true;
    document.body.classList.remove('building');
  }
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== screen);
  document.body.classList.toggle('playing', screen === 'hud');
  document.body.classList.toggle('editing', screen === 'editor');
  if (screen !== 'editor' && editor.isOpen) editor.close();
  music.play(screen === 'hud' ? 'game' : 'menu');
  ambience.setActive(screen === 'hud');
  if (screen === 'browse') watchDirectory();
  if (screen === 'home') renderContinue();
  if (screen === 'ball') ballPage.render();
  ballView.show(screen === 'ball');
}

document.querySelectorAll<HTMLElement>('[data-go]').forEach((el) => {
  el.addEventListener('click', () => {
    const target = el.dataset.go as Screen;
    if (!['home', 'ball', 'account', 'manage', 'records', 'stats'].includes(target) && !requireName(() => el.click())) return;
    if (target === 'home' || target === 'ball') afterName = null;
    if (target === 'create') $<HTMLInputElement>('lobby-name').value = `${myName()}s Lobby`;
    show(target);
    if (target === 'courses') courseBrowser.show();
    if (target === 'campaign') showCampaigns();
    // Von mehreren Seiten erreichbar: Zurück führt dorthin, wo man herkam
    const from = el.classList.contains('back') ? null : el.closest('.screen');
    if (from && (target === 'records' || target === 'account' || target === 'stats')) $(target).querySelector<HTMLElement>('.back')!.dataset.go = from.id;
    if (target === 'records') recordsPage.show();
    if (target === 'stats') statsPage.show(from?.id === 'ball' ? 'achievements' : undefined);
    if (target === 'account') $<HTMLInputElement>('account-name').focus();
    if (target === 'create' || target === 'solo') refreshCustomSelects();
    if (target === 'solo') refreshSoloPractice();
    if (target === 'code') $<HTMLInputElement>('code-input').focus();
  });
});

function myName() {
  return nameInput.value.trim() || 'Spieler';
}

/** Wohin es nach der Namenseingabe weitergeht */
let afterName: (() => void) | null = null;

/** Ohne Namen erst „Mein Ball“ zeigen und danach mit then weitermachen */
function requireName(then: () => void): boolean {
  if (nameInput.value.trim()) return true;
  show('ball');
  afterName = then;
  nameInput.focus();
  return false;
}

nameInput.addEventListener('input', () => {
  localStorage.setItem('cp-name', nameInput.value.trim());
  $('name-error').hidden = true;
  renderChip();
});
nameInput.addEventListener('keydown', (e) => e.key === 'Enter' && $('ball-done').click());
$('ball-done').onclick = () => {
  const next = afterName;
  if (next && !nameInput.value.trim()) {
    $('name-error').hidden = false;
    nameInput.focus();
    return;
  }
  afterName = null;
  if (next) next();
  else show('home');
};

function me(lobby?: LobbyMeta): PlayerInfo {
  return { id: myId, name: myName(), color: myColor, skin: mySkin, ...myStyle, account: getAccount()?.id, joinedAt: Date.now(), lobby };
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
      progressChanged();
      game.setBallColor(c, mySkin);
      renderColors();
      renderSkins();
      renderChip();
      void room?.updateMe({ color: c });
    };
    box.appendChild(b);
  }
}
renderColors();

function renderSkins() {
  const box = $('skins');
  box.innerHTML = '';
  for (const skin of SKINS) {
    const open = isUnlocked(skin.id);
    const b = document.createElement('button');
    b.className = `skin${skin.id === mySkin ? ' active' : ''}${open ? '' : ' locked'}`;
    b.innerHTML = `<span class="skin-ball"><img alt="" src="${skinPreview(skin.id, myColor)}">${open ? '' : medalIcon(UNLOCKS[skin.id]!.medal)}</span><small>${skin.name}</small>`;
    b.title = open ? skin.name : unlockHint(skin.id);
    b.onclick = () => (open ? chooseSkin(skin.id) : toast(unlockHint(skin.id), true));
    box.appendChild(b);
  }
  const own = document.createElement('button');
  own.className = `skin${isOwn(mySkin) ? ' active' : ''}`;
  own.innerHTML = `<span class="skin-ball"><img alt="" src="${skinPreview(storedOwn(), myColor)}"></span><small>Eigener</small>`;
  own.onclick = () => chooseSkin(storedOwn());
  box.appendChild(own);
  ballPage.render();
}
const ballView = new BallView($('ball-view'));
const ballPage = new BallPage({
  color: () => myColor,
  skin: () => mySkin,
  colors: COLORS,
  own: chooseSkin,
  style: () => {
    progressChanged();
    applyStyle();
  },
  toast: (msg) => toast(msg, true),
});
renderSkins();

function applyStyle() {
  myStyle = storedStyle();
  ballPage.render();
  void room?.updateMe(myStyle);
}

function chooseSkin(id: SkinId) {
  localStorage.setItem('cp-skin', id);
  progressChanged();
  applySkin(id);
}

function applySkin(id: SkinId) {
  mySkin = id;
  game.setBallColor(myColor, id);
  renderSkins();
  renderChip();
  void room?.updateMe({ skin: id });
}

/** Nach jeder Änderung am gespeicherten Fortschritt: Auswahl neu zeichnen, gesperrtes Design ablegen */
function refreshUnlocks() {
  applySkin(storedSkin());
  applyStyle();
}
// kommt, wenn der Fortschritt aus dem Account übernommen wurde
window.addEventListener('cp-progress', refreshUnlocks);

/** Eigener Ball auf der Startseite und groß auf „Mein Ball“ */
function renderChip() {
  $<HTMLImageElement>('chip-ball').src = skinPreview(getSkin(mySkin).id, myColor);
  ballView.set(myColor, mySkin);
  $('chip-name').textContent = nameInput.value.trim() || 'Mein Ball';
}
renderChip();

// ---------- Account und Bestenliste ----------

const statsPage = new StatsPage();
const recordsPage = new Records((msg) => toast(msg, true));
initAccount({
  name: () => nameInput.value.trim(),
  done: (name) => {
    nameInput.value = name;
    nameInput.dispatchEvent(new Event('input'));
    $('account').querySelector<HTMLElement>('.back')!.click();
  },
  toast: (msg) => toast(msg, true),
});
// Mitspieler erkennen am Account, wer in ihre Bestenliste gehört
onAccount(() => void room?.updateMe({ account: getAccount()?.id }));

// Spielstand aus dem Account geladen: Ball und Kampagnen neu zeichnen
window.addEventListener('cp-progress', () => {
  myColor = cleanColor(localStorage.getItem('cp-color'), myColor);
  game.setBallColor(myColor, mySkin);
  renderColors();
  refreshUnlocks();
  renderContinue();
  if (!$('campaign').classList.contains('hidden')) showCampaigns();
});

/** Rekorde des laufenden Kurses unter Freunden, leer ohne Account */
let friendRecords: (number | null)[] = [];
async function loadRecords() {
  friendRecords = [];
  const id = course.id;
  if (!isRanked(id)) return;
  const scores = await friendScores(id);
  if (scores && scores.length > 1 && course.id === id) friendRecords = records(scores, getCourse(id).holes.length).map((r) => r?.strokes ?? null);
}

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
        <div class="meta">${escapeHtml(hasCourse(l.mode) ? getCourse(l.mode).name : 'Eigene Strecke')} &middot; ${escapeHtml(l.host)}</div>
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

// Modus-Auswahl (Lobby erstellen und Solo) aus der Kursliste aufbauen, dazu "Eigene Strecke" mit Auswahlliste
const previewImage = (id: string) => {
  const src = coursePreview(id);
  return src ? `<img class="mode-image" alt="" src="${src}">` : '';
};

function renderModes(id: string, selectId: string, campaignId?: string) {
  const box = $(id);
  const selects: Record<string, HTMLSelectElement> = { custom: $<HTMLSelectElement>(selectId) };
  if (campaignId) selects.campaign = $<HTMLSelectElement>(campaignId);
  box.innerHTML =
    Object.values(COURSES)
      .map(
        (c, i) =>
          `<button data-value="${c.id}" class="${i === 0 ? 'active' : ''}">${previewImage(c.id)}<b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.description)}</small></button>`,
      )
      .join('') +
    (campaignId ? `<button data-value="campaign">${previewImage(CAMPAIGNS[0].id)}<b>Kampagne</b></button>` : '') +
    '<button data-value="custom"><b>Eigene Strecke</b></button>';
  box.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      for (const [value, select] of Object.entries(selects)) select.hidden = b.dataset.value !== value;
    }),
  );
  const get = segmented(id);
  return () => selects[get()]?.value ?? get();
}
const getMode = renderModes('mode', 'mode-custom', 'mode-campaign');
const getSoloMode = renderModes('solo-mode', 'solo-custom');

fillCampaignSelect($<HTMLSelectElement>('mode-campaign'));
// Das Bild am Knopf „Kampagne“ zeigt die ausgewählte Landschaft
$('mode-campaign').addEventListener('change', (e) => {
  const src = coursePreview((e.target as HTMLSelectElement).value);
  const img = $('mode').querySelector<HTMLImageElement>('[data-value="campaign"] img');
  if (img && src) img.src = src;
});

function refreshCustomSelects() {
  fillCampaignSelect($<HTMLSelectElement>('mode-campaign'));
  fillCourseSelect($<HTMLSelectElement>('mode-custom'), true);
  fillCourseSelect($<HTMLSelectElement>('solo-custom'), false);
}

/** Eine eigene Strecke in der Modus-Auswahl vorauswählen */
function selectMode(boxId: string, selectId: string, courseId: string, onlineOnly: boolean) {
  const box = $(boxId);
  box.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('active', b.dataset.value === 'custom'));
  box.parentElement!.querySelectorAll('select').forEach((s) => (s.hidden = true));
  const select = $<HTMLSelectElement>(selectId);
  select.hidden = false;
  fillCourseSelect(select, onlineOnly, courseId);
}
let soloMode = DEFAULT_COURSE;

$('create-confirm').onclick = async () => {
  let mode = getMode();
  if (!mode) {
    toast('Wähle eine Strecke aus', true);
    return;
  }
  // Eigene Strecke mit neuen Änderungen: vorher online aktualisieren, damit alle dieselbe Version spielen
  const local = loadLocal().find((c) => c.remoteId && `custom:${c.remoteId}` === mode);
  if (local?.dirty) {
    try {
      await publish(local);
      local.dirty = false;
      saveLocal(local);
      mode = `custom:${local.remoteId}`;
    } catch (e) {
      toast(`Strecke konnte nicht hochgeladen werden: ${(e as Error).message}`, true);
      return;
    }
  }
  const meta: LobbyMeta = {
    name: $<HTMLInputElement>('lobby-name').value.trim() || `${myName()}s Lobby`,
    mode,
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
    $('code-error').textContent = '5 Zeichen nötig.';
    return;
  }
  joinRoom(code);
};

async function joinRoom(code: string, meta?: LobbyMeta) {
  if (!requireName(() => joinRoom(code, meta))) return;
  $('code-error').textContent = '';
  const r = new Room(code, me(meta), {
    onPlayers: (list) => {
      const gone = players.filter((p) => !list.some((l) => l.id === p.id));
      for (const g of gone) game.removeGhost(g.id);
      players = list;
      onRoomChanged();
    },
    onStart: (ids, seed) => startGame(ids, seed),
    onHole: (i, list) => {
      if (!inGame || !participants.includes(myId) || i >= COURSE.length) return;
      if (list) items = list;
      beginHole(i);
    },
    onBuild: (r) => inGame && course.party && r < COURSE.length && participants.includes(myId) && beginBuild(r),
    onPlace: (owner, item) => {
      if (!inGame) return;
      // höchstens ein Gegenstand pro Spieler und Runde, Bananenschalen kommen auch später dazu
      if (item && item.type !== 'banana' && (phase !== 'build' || placedBy.has(owner))) return;
      if (item) placeItem(item);
      else placedBy.add(owner);
      renderBuild();
    },
    onUsed: (id) => {
      if (!inGame) return;
      game.markUsed(id);
      const it = items.find((i) => i.id === id);
      if (it?.type === 'mine') game.explodeAt(it.pos);
      removeItem(id);
    },
    onHit: (target, dv) => {
      if (inGame && target === myId) game.receiveHit(dv);
    },
    onFinish: () => {
      if (!inGame || !participants.includes(myId)) return;
      fillMissing(holeIndex);
      finish();
    },
    onBall: (s) => {
      const p = players.find((x) => x.id === s.id);
      if (!p) return;
      liveStrokes.set(s.id, s.strokes);
      const done = scores.get(s.id)?.[s.hole] != null;
      game.setGhost(s.id, p.color, inGame && s.hole === holeIndex && !done ? s.p : null, p.skin, p.name);
      if (spectating === s.id) renderSpectate();
    },
    onAim: (a) => {
      if (inGame && a.hole === holeIndex) game.setAim(a.id, a.yaw, a.power);
    },
    onScore: (s) => {
      setScore(s.id, s.hole, s.strokes);
      if (inGame && phase === 'play' && s.hole === holeIndex && s.strokes < holeMax()) game.friendSunk(s.strokes);
    },
    onShot: (s) => {
      if (inGame && s.hole === holeIndex && s.shot?.path?.length) holeShots.set(s.id, s.shot);
    },
    onReplay: (hole, id) => {
      if (inGame && hole === holeIndex) showReplay(id);
    },
    onTrap: ({ id, caught, hit }) => {
      traps.set(id, caught);
      if (inGame && hit?.owner === myId) {
        addStat('trap');
        sfx.play('sparkle');
        toast(`${players.find((p) => p.id === id)?.name ?? 'Jemand'} erwischt: −1 Schlag`, true);
      }
      renderBoard();
      if (!inGame) renderAwards();
    },
    onStats: (id, st) => {
      statsBy.set(id, st);
      if (!inGame) renderAwards();
    },
  });
  try {
    await r.join();
  } catch (e) {
    $('code-error').textContent = (e as Error).message;
    return;
  }
  room = r;
  // Anmeldung kann erst während des Verbindens fertig geworden sein
  if (r.me.account !== getAccount()?.id) void r.updateMe({ account: getAccount()?.id });

  // Kurz warten, bis die Spielerliste da ist, dann prüfen, ob es die Lobby gibt und Platz ist
  await new Promise((res) => setTimeout(res, 700));
  if (room !== r) return;
  const lobbyMeta = r.meta;
  if (!meta && (!lobbyMeta || players.length <= 1)) {
    leaveRoom();
    $('code-error').textContent = 'Lobby nicht gefunden.';
    show('code');
    return;
  }
  const myIndex = players.findIndex((p) => p.id === myId);
  if (lobbyMeta && myIndex >= lobbyMeta.maxPlayers) {
    leaveRoom();
    $('code-error').textContent = 'Lobby ist voll.';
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
  showMenuScene();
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
  $('lobby-count').textContent = `${players.length}/${max}`;

  const slots: string[] = [];
  for (let i = 0; i < max; i++) {
    const p = players[i];
    if (!p) {
      slots.push('<li class="empty-slot" aria-label="Freier Platz"></li>');
      continue;
    }
    slots.push(
      `<li class="${p.id === myId ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span><span class="name">${escapeHtml(p.name)}</span>${i === 0 ? '<span class="tag">Host</span>' : ''}</li>`,
    );
  }
  $('lobby-players').innerHTML = slots.join('');

  if (meta?.mode && isCustomId(meta.mode) && !hasCourse(meta.mode)) {
    $('course-summary').textContent = 'Strecke wird geladen …';
    ensureCourse(meta.mode)
      .then(() => renderLobby())
      .catch((e) => ($('course-summary').textContent = `Strecke konnte nicht geladen werden: ${(e as Error).message}`));
    $('start').hidden = true;
    return;
  }
  const c = getCourse(meta?.mode);
  const par = c.holes.reduce((a, h) => a + h.par, 0);
  $('course-summary').innerHTML = c.party
    ? `<b>${escapeHtml(c.name)}</b><br>${c.party.rounds} Runden &middot; Par ${c.holes[0].par}`
    : `<b>${escapeHtml(c.name)}</b><br>${c.holes.length} ${c.holes.length === 1 ? 'Bahn' : 'Bahnen'} &middot; Par ${par}`;

  const start = $<HTMLButtonElement>('start');
  start.hidden = !room.isHost;
  $('lobby-hint').textContent = room.isHost ? '' : `Warte auf ${players[0]?.name ?? 'den Host'} …`;
}

$('copy-link').onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  toast('Link kopiert', true);
};

$('start').onclick = () => {
  const ids = players.map((p) => p.id);
  const seed = newSeed();
  room?.start(ids, seed);
  startGame(ids, seed);
};

// Einladungslink geöffnet?
const params = new URLSearchParams(location.search);
const linkCode = params.get('room')?.toUpperCase();
if (isRoomCode(linkCode) && onlineAvailable) {
  codeInput.value = linkCode;
  // ohne Namen öffnet sich erst „Mein Ball“, danach geht es direkt in die Lobby
  joinRoom(linkCode);
}

// ---------- Spiel ----------

$('solo-start').onclick = () => {
  const mode = getSoloMode();
  if (!mode) {
    toast('Wähle eine Strecke aus', true);
    return;
  }
  if (isCustomId(mode)) {
    playCustomSolo(mode);
    return;
  }
  soloMode = mode;
  leaveRoom();
  players = [me()];
  startGame([myId]);
};

const isMulti = () => !!room && participants.length > 1;
/** Allein hält die Pause das Spiel wirklich an */
const isFrozen = () => paused && inGame && !isMulti();
/** Wie setTimeout, wartet aber das Ende einer Pause ab */
function later(fn: () => void, ms: number) {
  setTimeout(() => (isFrozen() ? later(fn, 250) : fn()), ms);
}
/** Mitspieler, die noch in der Lobby sind und an der Runde teilnehmen */
const activePlayers = () => players.filter((p) => participants.includes(p.id));

/** Zufallszahl pro Partie: Power-Up-Kisten liegen jedes Spiel woanders, aber bei allen gleich */
let gameSeed = 1;
function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
}

/** run = schon gespielte Löcher einer fortgesetzten Kampagne */
async function startGame(ids: string[], seed = newSeed(), override?: CourseDef, run: number[] = []) {
  gameSeed = seed;
  participants = ids.length ? ids : [myId];
  if (!participants.includes(myId)) {
    // Während einer laufenden Runde beigetreten: zuschauen geht noch nicht, also in der Lobby warten
    $('lobby-hint').textContent = 'Runde läuft. Du bist bei der nächsten dabei.';
    return;
  }
  if (!override) testing = practice = null;
  const mode = room ? room.meta?.mode : soloMode;
  if (!override && isCustomId(mode) && !hasCourse(mode)) {
    try {
      await ensureCourse(mode);
    } catch (e) {
      toast(`Strecke konnte nicht geladen werden: ${(e as Error).message}`, true);
      return;
    }
  }
  if (!override && mode && mode.startsWith('custom:') && (!room || room.isHost)) countPlay(mode);
  setCourse(mode, override);
  void loadRecords();
  if (room) playedWith(activePlayers().map((p) => p.account));
  inGame = true;
  publishListing();
  show('hud');
  scores.clear();
  traps.clear();
  liveStrokes.clear();
  myStats = {};
  statsBy.clear();
  items = [];
  openBefore = openSkins();
  hardBefore = isHardOpen(course.id);
  lifetime.startRound();
  game.setBallColor(myColor, mySkin);
  if (run.length) scores.set(myId, [...run]);
  beginHole(run.length);
}

/** Wer ein Loch nicht beendet hat (Zeit abgelaufen, Verbindung weg), bekommt die Maximalzahl */
function fillMissing(hole: number) {
  if (!isMulti()) return;
  for (const id of participants) {
    if (scores.get(id)?.[hole] != null) continue;
    if (id === myId) {
      myDone = true;
      room?.sendScore({ id, hole, strokes: COURSE[hole]?.maxStrokes ?? MAX_STROKES });
    }
    setScore(id, hole, COURSE[hole]?.maxStrokes ?? MAX_STROKES);
    if (id === myId && isCampaignId(course.id)) saveCampaignHole(course.id, hole, scores.get(myId)!, !room);
  }
}

/** Nächstes Loch bzw. nächste Runde starten (Party-Modus: erst Bau-Phase) */
function advance(next: number) {
  if (course.party) {
    room?.startBuild(next);
    beginBuild(next);
  } else {
    room?.nextHole(next);
    beginHole(next);
  }
}

/** Landschaft für ein Loch oder eine Runde: fest (Kampagne, eigene Strecke) oder gemischt */
function sceneryFor(i: number) {
  // Testfahrt: so, wie die Bahn später in der ganzen Strecke aussieht
  return course.theme ? campaignScenery(course.theme, testing?.hole ?? practice?.hole ?? i) : pickScenery(gameSeed, i);
}

function beginBuild(round: number) {
  if (round > holeIndex) fillMissing(holeIndex);
  endReplay();
  phase = 'build';
  buildRound = round;
  buildStartedAt = performance.now();
  myPlaced = false;
  placedBy.clear();
  advancing = false;
  setSpectate(null);
  $('wait-info').hidden = true;
  game.setScenery(sceneryFor(round));
  game.loadHole(COURSE[round], teeLabel(round));
  game.startBuildPhase();
  game.setItems(items);
  document.body.classList.add('building');
  $('hole-info').textContent = `Runde ${round + 1}/${COURSE.length}`;
  $('stroke-info').hidden = true;
  // Drei zufällige Gegenstände zur Auswahl
  const offers = $('build-offers');
  offers.innerHTML = '';
  for (const type of randomOffer(3)) {
    const b = document.createElement('button');
    b.className = 'offer';
    b.innerHTML = `<b>${ITEMS[type].name}</b><small>${ITEMS[type].description}</small>`;
    b.onclick = () => pickItem(type);
    offers.appendChild(b);
  }
  $('build').hidden = false;
  renderBuild();
}

function pickItem(type: ItemType) {
  $('build-offers').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.textContent?.startsWith(ITEMS[type].name) ?? false));
  game.startBuild(type, ({ pos, normal, yaw }) => {
    const item: PlacedItem = { id: crypto.randomUUID(), type, pos, normal, yaw, owner: myId };
    myPlaced = true;
    tips.learn('place');
    room?.sendPlace(myId, item);
    placeItem(item);
    if (type === 'bomb') toast('Bumm!', true);
    renderBuild();
    if (!isMulti()) later(() => inGame && phase === 'build' && beginHole(buildRound), 900);
  });
}

function placeItem(item: PlacedItem) {
  if (item.type === 'bomb') game.explodeAt(item.pos, 1.4);
  else sfx.play('pop');
  items = applyItem(items, item);
  placedBy.add(item.owner);
  game.setItems(items);
}

function renderBuild() {
  if (phase !== 'build') return;
  const active = activePlayers();
  const done = active.filter((p) => placedBy.has(p.id)).length;
  $('build-title').textContent = !myPlaced ? 'Gegenstand wählen' : isMulti() ? `Warte auf die anderen (${done}/${active.length}) …` : 'Steht!';
  $('build-offers').hidden = myPlaced;
}

/** Zählt jeden Anfang eines Lochs, damit nichts Verspätetes ein neu gestartetes Loch beendet */
let attempt = 0;

/** Aufschrift für das Schild am Abschlag */
const teeLabel = (i: number) => ({ n: (practice?.hole ?? i) + 1, name: COURSE[i].name, par: COURSE[i].par });

function beginHole(i: number) {
  attempt++;
  if (inGame && i > holeIndex) fillMissing(holeIndex);
  endReplay();
  holeShots.clear();
  phase = 'play';
  game.startBuild(null);
  document.body.classList.remove('building');
  $('build').hidden = true;
  holeIndex = i;
  myDone = false;
  myStrokes = 0;
  advancing = false;
  holeStartedAt = performance.now();
  liveStrokes.clear();
  setSpectate(null);
  const h = COURSE[i];
  const foundAt = courseHole();
  // Fest aufgestellte Gegenstände der Bahn; im Party-Modus bleibt liegen, was die Spieler gebaut haben
  if (!course.party) items = [...(h.items ?? [])];
  game.setScenery(sceneryFor(i));
  game.loadHole(h, teeLabel(i));
  if (isCampaignId(course.id) && course.theme && !foundBalls(course.id).includes(courseHole())) {
    game.hideBall(campaignScenery(course.theme, courseHole()).seed, () => {
      saveFound(course.id, foundAt);
      sfx.play('pickup');
      sfx.play('sparkle');
      toast(`Golfball gefunden: ${foundBalls(course.id).length}/${getCourse(course.id).holes.length}`, true);
    });
  }
  if (isMulti()) game.lineUp(activePlayers().filter((p) => p.id !== myId));
  game.setItems(items);
  game.setPowerups(gameSeed + i * 7919);
  const best = practice ? bestScores(course.id)[practice.hole] : null;
  $('hole-info').textContent = `${practice ? `Loch ${practice.hole + 1}` : `${course.party ? 'Runde' : 'Loch'} ${i + 1}/${COURSE.length}`} · Par ${h.par}${best ? ` · Bestes ${best}` : ''}`;
  $('stroke-info').textContent = strokesText(0);
  $('stroke-info').hidden = false;
  $('timer').hidden = !isMulti();
  $('wait-info').hidden = true;
  renderBoard();
}

function holeDone(strokes: number, how: 'cup' | 'max' | 'time' = 'cup') {
  if (myDone) return;
  myDone = true;
  myDoneAt = performance.now();
  const par = COURSE[holeIndex].par;
  setScore(myId, holeIndex, strokes);
  const hole = courseHole();
  if (isCampaignId(course.id)) {
    if (practice) savePracticeHole(course.id, hole, strokes);
    else saveCampaignHole(course.id, hole, scores.get(myId)!, !room);
  } else if (!testing && isRanked(course.id)) saveBest(course.id, hole, strokes);
  if (!testing) lifetime.hole(strokes, par, how === 'cup', game.themeId);
  const oldRecord = friendRecords[hole];
  const isRecord = how === 'cup' && oldRecord != null && strokes < oldRecord;
  if (isRecord) friendRecords[hole] = strokes;
  room?.sendScore({ id: myId, hole: holeIndex, strokes });
  const best = game.getBestShot();
  if (best) {
    holeShots.set(myId, best);
    room?.sendShot({ id: myId, hole: holeIndex, shot: best });
  }
  toast(how === 'time' ? 'Zeit abgelaufen' : how === 'max' ? 'Zu viele Schläge' : strokes === 1 ? 'Hole in One!' : isRecord ? 'Neuer Rekord!' : scoreName(strokes - par));
  if (!isMulti()) {
    const round = ++attempt;
    const next = () => {
      if (!inGame || attempt !== round) return;
      if (practice) restartHole();
      else if (holeIndex + 1 < COURSE.length) advance(holeIndex + 1);
      else finish();
    };
    later(() => {
      if (!inGame || attempt !== round) return;
      // Testfahrt aus dem Editor: ohne Wiederholung direkt zurück
      if (testing || !showReplay(myId, next)) next();
    }, 1800);
    return;
  }
  // Multiplayer: warten, bis alle fertig sind, solange anderen zuschauen
  setTimeout(() => {
    if (!inGame || !myDone) return;
    const next = stillPlaying()[0];
    if (next) setSpectate(next.id);
    updateWaiting();
  }, CUP_PAUSE + 20);
}

/** Wer hat das aktuelle Loch noch nicht beendet? */
function stillPlaying() {
  return activePlayers().filter((p) => p.id !== myId && scores.get(p.id)?.[holeIndex] == null);
}

function updateWaiting() {
  if (!inGame || !myDone || !isMulti() || performance.now() - myDoneAt < CUP_PAUSE) return;
  const left = stillPlaying();
  const info = $('wait-info');
  info.hidden = left.length === 0;
  info.textContent = left.length === 1 ? `Warte auf ${left[0].name} …` : `Warte auf ${left.length} Spieler …`;
  if (spectating && !left.some((p) => p.id === spectating)) setSpectate(left[0]?.id ?? null);
  else if (!spectating && left.length) setSpectate(left[0].id);
}

// Timer und Host-Logik (Weiterschalten, wenn alle fertig sind)
setInterval(() => {
  if (!inGame || isFrozen()) return;
  if (phase === 'build') {
    buildTick();
    return;
  }
  if (!isMulti()) return;
  const elapsed = (performance.now() - holeStartedAt) / 1000;
  const left = Math.max(0, holeTime() - elapsed);
  const t = $('timer');
  t.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  t.classList.toggle('urgent', left <= 15);

  if (!myDone && left <= 0) {
    game.forceFinish();
    holeDone(holeMax(), 'time');
  }

  if (room?.isHost && !advancing) {
    const allDone = activePlayers().every((p) => scores.get(p.id)?.[holeIndex] != null);
    // Sicherheitsnetz, falls jemand hängt: kurz nach Ablauf der Zeit trotzdem weiter
    if (allDone || elapsed > holeTime() + 8) {
      advancing = true;
      const hole = holeIndex;
      const next = () => {
        if (!inGame || !room || holeIndex !== hole) return;
        if (holeIndex + 1 < COURSE.length) {
          advance(holeIndex + 1);
        } else {
          room.finish();
          fillMissing(holeIndex);
          finish();
        }
      };
      setTimeout(() => {
        if (!inGame || !room || holeIndex !== hole) return;
        // Erst die Wiederholung des besten Schlags für alle, dann weiter
        const bestId = bestShotOwner();
        if (!bestId) return next();
        room.sendReplay(hole, bestId);
        showReplay(bestId);
        setTimeout(next, replayLength(holeShots.get(bestId)!) * 1000 + 600);
      }, 2000);
    }
  }
}, 250);

function buildTick() {
  const elapsed = (performance.now() - buildStartedAt) / 1000;
  const left = Math.max(0, BUILD_TIME - elapsed);
  const t = $('timer');
  t.hidden = false;
  t.textContent = `0:${String(Math.ceil(left)).padStart(2, '0')}`;
  t.classList.toggle('urgent', left <= 10);
  // Zeit um: wer nichts platziert hat, setzt diese Runde aus
  if (!myPlaced && left <= 0) {
    myPlaced = true;
    game.startBuild(null);
    room?.sendPlace(myId, null);
    placedBy.add(myId);
    toast('Zeit um', true);
    renderBuild();
    if (!isMulti()) beginHole(buildRound);
  }
  if (isMulti() && room?.isHost && !advancing) {
    const all = activePlayers().every((p) => placedBy.has(p.id));
    if (all || elapsed > BUILD_TIME + 4) {
      advancing = true;
      setTimeout(() => {
        if (!inGame || !room || phase !== 'build') return;
        room.nextHole(buildRound, items);
        beginHole(buildRound);
      }, 1200);
    }
  }
}

// ---------- Fortschrittsleiste (lange Strecken) ----------

const progress = new ProgressBar($('progress'));
setInterval(() => {
  const length = game.routeLength;
  if (!inGame || phase !== 'play' || length === null || game.replaying) {
    progress.hide();
    return;
  }
  progress.update(
    activePlayers().map((p) => {
      const mine = p.id === myId;
      const done = mine ? myDone : scores.get(p.id)?.[holeIndex] != null;
      return { id: p.id, name: p.name, color: p.color, me: mine, left: done ? 0 : game.distanceLeft(mine ? undefined : p.id) };
    }),
    length,
  );
}, 100);

// ---------- Tipps ----------

setInterval(() => {
  const building = inGame && !paused && phase === 'build' && !!$('build-offers').querySelector('.active') && !myPlaced;
  const situation = game.situation;
  // eigener Ball ist fertig: keine Tipps zum Schlagen mehr
  const state = myDone && situation !== 'freecam' ? (spectating && !paused ? 'watch' : null) : situation;
  tips.update(!inGame ? null : building ? 'build' : state);
}, 150);
$('stage').addEventListener('pointermove', (e) => {
  const looking = e.pointerType === 'touch' ? game.situation !== 'charge' : !!(e.buttons & 2);
  if (inGame && phase === 'play' && looking) tips.learn('look');
});

// ---------- Zuschauermodus ----------

function setSpectate(id: string | null) {
  spectating = id;
  game.spectate(id);
  renderSpectate();
}

function renderSpectate() {
  const bar = $('spectate');
  const p = players.find((x) => x.id === spectating);
  bar.hidden = !p;
  if (!p) return;
  $('spectate-name').innerHTML = `<span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}`;
  $('spectate-strokes').textContent = strokesText(liveStrokes.get(p.id) ?? 0);
  $('spec-top').setAttribute('aria-pressed', String(game.isTopView));
}

function cycleSpectate(dir: number) {
  const list = stillPlaying();
  if (!list.length) return;
  const i = list.findIndex((p) => p.id === spectating);
  setSpectate(list[(i + dir + list.length) % list.length].id);
}
$('spec-prev').onclick = () => cycleSpectate(-1);
$('spec-next').onclick = () => cycleSpectate(1);
function toggleTopView() {
  game.toggleTopView();
  renderSpectate();
}
$('spec-top').onclick = toggleTopView;
window.addEventListener('keydown', (e) => {
  if (!spectating || paused || game.situation === 'freecam') return;
  if (keyOf(e) === 'q') cycleSpectate(-1);
  if (keyOf(e) === 'e') cycleSpectate(1);
  if (keyOf(e) === 't') toggleTopView();
});

function finish() {
  if (testing) {
    backToEditor();
    return;
  }
  inGame = false;
  phase = 'play';
  game.startBuild(null);
  setSpectate(null);
  publishListing();
  const mine = scores.get(myId) ?? [];
  const totals = participants.map(totalOf);
  lifetime.round({ strokes: mine, pars: COURSE.map((h) => h.par), players: participants.length, won: totalOf(myId) <= Math.min(...totals), party: !!course.party });
  if (room) saveRound(room.code, myName(), mine, traps.bonus(myId));
  show('end');
  startCeremony(game, activePlayers(), totalOf);
  renderBoard();
  renderRewards(mine);
  statsBy.set(myId, myStats);
  room?.sendStats(myId, myStats);
  room?.sendTrap({ id: myId, caught: traps.of(myId) });
  renderAwards();
  $('again').hidden = !!room && !room.isHost;
}

// ---------- Wiederholung des besten Schlags ----------

/** Wer hat im aktuellen Loch den besten Schlag? */
function bestShotOwner(): string | null {
  let best: string | null = null;
  for (const [id, shot] of holeShots) if (!best || shot.score > holeShots.get(best)!.score) best = id;
  return best;
}

/** Dauer der Wiederholung in Sekunden (wie in Game.playReplay) */
function replayLength(shot: ShotRecord) {
  return 0.6 + Math.min(REPLAY_MAX, (shot.path.length / 3) * shot.dt) + 1.6;
}

function describeShot(shot: ShotRecord) {
  const parts: string[] = [];
  const m = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  if (shot.sunk && shot.stroke === 1) parts.push('Hole in One');
  else if (shot.sunk) parts.push(`Eingelocht aus ${m(shot.from)} m`);
  else parts.push(`${m(shot.length)} m weit`);
  if (shot.walls) parts.push(shot.walls === 1 ? '1 Bande' : `${shot.walls} Banden`);
  if (shot.air >= 0.5) parts.push(`${m(shot.air)} s in der Luft`);
  return parts.join(' · ');
}

/** Wiederholung zeigen; onDone wird nach dem Ende oder beim Überspringen gerufen */
function showReplay(id: string, onDone?: () => void): boolean {
  const shot = holeShots.get(id);
  const p = players.find((x) => x.id === id) ?? (id === myId ? me() : undefined);
  if (!shot || !p) return false;
  endReplay();
  setSpectate(null);
  $('wait-info').hidden = true;
  $('replay-name').innerHTML = `<span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}`;
  $('replay-detail').textContent = describeShot(shot);
  $('replay').hidden = false;
  document.body.classList.add('replaying');
  replayDone = onDone ?? null;
  game.playReplay(shot, p.color, p.skin, () => {
    $('replay').hidden = true;
    document.body.classList.remove('replaying');
    const fn = replayDone;
    replayDone = null;
    fn?.();
  }, { trail: p.trail, cup: p.cup });
  return true;
}

function endReplay() {
  replayDone = null;
  game.stopReplay();
}

window.addEventListener('keydown', (e) => {
  if (keyOf(e) === ' ' && game.replaying && !paused) {
    e.preventDefault();
    game.stopReplay();
  }
});

// ---------- Ehrungen ----------

function renderAwards() {
  const ids = participants.length ? participants : [myId];
  const list = ids.map((id) => players.find((p) => p.id === id) ?? (id === myId ? me() : null)).filter((p): p is PlayerInfo => !!p);
  const awards = computeAwards(list, scores, statsBy, COURSE);
  // Sieger zuerst: wenigste Schläge insgesamt (nur mit mehreren Spielern)
  const cards: { title: string; detail: string; winners: PlayerInfo[]; champion?: boolean }[] = [];
  if (list.length > 1) {
    const totals = list.map((p) => ({ p, t: totalOf(p.id) }));
    const min = Math.min(...totals.map((x) => x.t));
    cards.push({ title: 'Turniersieger', detail: strokesText(min), winners: totals.filter((x) => x.t === min).map((x) => x.p), champion: true });
  }
  cards.push(...awards);
  $('awards-wrap').hidden = cards.length === 0;
  $('awards').innerHTML = cards
    .map(
      (a, i) => `<div class="award${a.champion ? ' champion' : ''}" style="animation-delay:${i * 0.12}s">
        <span class="award-title">${escapeHtml(a.title)}</span>
        <span class="award-names">${a.winners.map((w) => `<span><span class="dot" style="background:${w.color}"></span>${escapeHtml(w.name)}</span>`).join('')}</span>
        <span class="award-detail">${escapeHtml(a.detail)}</span>
      </div>`,
    )
    .join('');
}

$('again').onclick = () => {
  const ids = room ? players.map((p) => p.id) : [myId];
  const seed = newSeed();
  room?.start(ids, seed);
  startGame(ids, seed);
};
$('to-menu').onclick = () => {
  if (room) {
    show('lobby');
    renderLobby();
  } else if (isCampaignId(course.id)) showCampaigns();
  else show('home');
  showMenuScene();
};

function setScore(id: string, hole: number, strokes: number) {
  const arr = scores.get(id) ?? [];
  arr[hole] = strokes;
  scores.set(id, arr);
  if (id !== myId && hole === holeIndex) game.setGhost(id, '#fff', null);
  renderBoard();
  updateWaiting();
}

const strokesText = (n: number) => `${n} ${n === 1 ? 'Schlag' : 'Schläge'}`;

function scoreName(diff: number) {
  const names: Record<number, string> = { [-3]: 'Albatros!', [-2]: 'Eagle!', [-1]: 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Doppel-Bogey' };
  return names[diff] ?? (diff < 0 ? `${-diff} unter Par!` : `+${diff}`);
}

/** Wie auf der Scorekarte: Kreis = unter Par, Kasten = über Par, doppelt ab zwei Schlägen Abstand */
function scoreCell(strokes: number, par: number) {
  const d = strokes - par;
  if (!d) return String(strokes);
  return `<span class="mark ${d < 0 ? 'under' : 'over'}${strokes === 1 ? ' ace' : Math.abs(d) > 1 ? ' two' : ''}">${strokes}</span>`;
}

function renderBoard() {
  // Spalte nur zeigen, wenn es Fallen-Punkte gibt
  const anyTrap = players.some((p) => traps.bonus(p.id) > 0);
  const head = `<tr><th></th>${COURSE.map((_, i) => `<th>${i + 1}</th>`).join('')}${anyTrap ? '<th>Fallen</th>' : ''}<th>Gesamt</th></tr>`;
  const par = `<tr class="par"><td>Par</td>${COURSE.map((h) => `<td>${h.par}</td>`).join('')}${anyTrap ? '<td></td>' : ''}<td>${COURSE.reduce((a, h) => a + h.par, 0)}</td></tr>`;
  const rows = (inGame && participants.length ? players.filter((p) => participants.includes(p.id)) : players)
    .map((p) => {
      const s = scores.get(p.id) ?? [];
      return { p, s, total: totalOf(p.id), trap: traps.bonus(p.id), done: s.filter((x) => x != null).length };
    })
    .sort((a, b) => b.done - a.done || a.total - b.total)
    .map(
      ({ p, s, total, trap }) =>
        `<tr${p.id === myId ? ' class="me"' : ''}><td><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}</td>${COURSE.map(
          (h, i) => `<td>${s[i] != null ? scoreCell(s[i], h.par) : i === holeIndex && inGame ? '·' : ''}</td>`,
        ).join('')}${anyTrap ? `<td>${trap ? `−${trap}` : ''}</td>` : ''}<td><b>${total}</b></td></tr>`,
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

let pausedAt = 0;
function setPaused(p: boolean) {
  if (p && !paused) pausedAt = performance.now();
  if (!p && isFrozen()) buildStartedAt += performance.now() - pausedAt;
  paused = p;
  game.paused = p;
  game.freeze(isFrozen());
  if (p) game.cancelCharge();
  $('pause').classList.toggle('hidden', !p);
  settings.hide();
  $('pause-title').textContent = COURSE[holeIndex]?.name ?? 'Pause';
  $('restart-hole').hidden = !canRestart();
  $('leave-game').textContent = testing ? 'Zum Editor' : practice ? 'Anderes Loch' : room ? 'Lobby verlassen' : 'Hauptmenü';
}

$('menu-btn').onclick = () => setPaused(true);
$('resume').onclick = () => setPaused(false);
// Einstellungen legen sich über Startseite oder Pausenmenü und führen dorthin zurück
for (const [button, below] of [['open-settings', 'home'], ['pause-settings', 'pause']]) {
  $(button).onclick = () => {
    $(below).classList.add('hidden');
    settings.open(() => $(below).classList.remove('hidden'));
  };
}
$('leave-game').onclick = () => {
  endReplay();
  if (testing) {
    backToEditor();
    return;
  }
  const campaign = !room && isCampaignId(course.id);
  const practiced = practice && course.id;
  practice = null;
  leaveRoom();
  inGame = false;
  showMenuScene();
  if (practiced) showPractice(practiced);
  else if (campaign) showCampaigns();
  else show('home');
};

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && settings.isOpen) {
    settings.close();
    return;
  }
  if (e.key === 'Escape' && inGame && !$('hud').classList.contains('hidden')) {
    if (testing && !paused && !game.cancelCharge()) {
      backToEditor();
      return;
    }
    if (paused) setPaused(false);
    else if (!game.cancelCharge()) setPaused(true);
    return;
  }
  if (keyOf(e) === 'v' && inGame && !paused && game.situation === 'aim') tips.learn('peek');
  if (keyOf(e) === 'tab' && inGame && !paused) {
    e.preventDefault();
    tips.learn('board');
    $('board').classList.toggle('hidden');
  }
});

// Link auf eine geteilte Strecke (?course=<id>)
const linkCourse = params.get('course');
if (!isRoomCode(linkCode) || !onlineAvailable) {
  if (linkCourse && /^[0-9a-f-]{36}$/i.test(linkCourse)) {
    show('courses');
    courseBrowser.show(linkCourse);
    history.replaceState(null, '', location.pathname);
  } else show('home');
}

// Entwickler-Hilfe: ?debug in der URL → in der Konsole cp.loadHole(2) usw.
if (params.has('debug')) Object.assign(window, { cp: {
      loadHole: beginHole,
      THEMES,
      pickScenery,
      campaignScenery,
      courseIds: [...Object.keys(COURSES), ...CAMPAIGNS.map((c) => c.id)],
      getCourse,
      music,
      sfx,
      game,
      holeDone,
      replay: showReplay,
      stat: addStat,
      finish,
      state: () => ({ holeIndex, myDone, spectating, participants, phase, items: items.length }),
      place: (type: ItemType, pos: [number, number, number]) => {
        pickItem(type);
        const b = (game as unknown as { build: { onPlace: (p: unknown) => void } }).build;
        game.startBuild(null);
        b.onPlace({ pos, normal: [0, 1, 0], yaw: 0 });
      },
    } });
