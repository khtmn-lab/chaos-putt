import './frame';
import { watchCrashes } from './watch/crashes';
import { TechPage } from './watch/tech';
import { watchUsage } from './watch/usage';
import { THEMES } from './scenery/themes';
import { renderEffects, type ActiveEffect } from './hud-effects';
import { sfx } from './sound';
import { music } from './music';
import { ambience } from './ambience';
import { bindMute } from './mute';
import './style.css';
import { CAMPAIGNS, COURSES, mixRound, isBonusId, DEFAULT_COURSE, getCourse, hasCourse, hardId, isCampaignId, isCustomId, isHardId, type CourseDef, type HoleSource } from './course';
import { fillCampaignSelect, isHardOpen, openCampaign, saveCampaignHole, savePracticeHole } from './campaign';
import { foundBalls, saveFound } from './hidden';
import { bestScores, canPractice, renderPractice } from './practice';
import { getAccount, onAccount, playedWith } from './account/api';
import { localBest, progressChanged, saveBest } from './account/sync';
import { initAccount, isRanked, Records } from './account/ui';
import { beatsRecord, bestOf, clearRecords, loadRecords } from './hole-records';
import { medalChance, renderChance } from './medal-chance';
import { holeKey } from './fear-hole';
import { Editor } from './editor/editor';
import { CourseBrowser, fillCourseSelect } from './editor/courses';
import { courseToDef, type CustomCourse } from './editor/format';
import { hasCourseRecords, saveCourseBest } from './editor/records';
import { countPlay, ensureCourse, loadLocal, publish, registerLocal, saveLocal } from './editor/store';
import { CLASSIC } from './course/classic';
import { normalId } from './course/campaign';
import { applyItem, BUILD_TIME, ITEMS, randomOffer, SECRET_ITEMS } from './course/items';
import { cleanColor, isRoomCode, PRACTICE_HOLE } from './validate';
import type { ItemType, PlacedItem } from './course/types';
import { CUP_LAP, Game, MAX_STROKES, REPLAY_MAX, type ShotRecord, type StatKey } from './game';
import { campaignScenery, pickScenery } from './scenery';
import { BALL_PLACES } from './scenery/ball-places';
import { computeAwards } from './awards';
import { achievementCount } from './achievements';
import { loadStats, StatsRecorder } from './stats';
import { announce, StatsPage } from './stats-ui';
import { endCeremony, startCeremony } from './ceremony';
import { coursePreview } from './previews';
import { ProgressBar } from './progress';
import { keyOf } from './keys';
import { Settings } from './settings';
import { forceFestival } from './scenery/festival';
import { Tips } from './tips';
import { HoldSender } from './holds';
import { hideMemory, showMemory } from './memory-picture';
import { Feed, Standings } from './party';
import { TrapScore } from './traps';
import { TRAILS } from './ball-effects';
import { BallPage, storedStyle } from './ball-page';
import { BallView } from './ball-view';
import { BackButton } from './back';
import { dotBg } from './dots';
import { HomeBall } from './home-ball';
import { Lexicon } from './lexicon';
import { withLoading } from './loading';
import { NameTags } from './nametags';
import { announceNews, renderNews } from './whats-new';
import { FriendPage } from './profile/friend-page';
import { PlatePage, storedPlate, titleName } from './profile/nameplate';
import { activeOwn, addOwn, MAX_OWN, ownBalls, selectOwn, storedOwn } from './profile/own-list';
import { myRank, rankBadge, RankView } from './profile/rank-ui';
import { ALL_BALLS, localSave } from './profile/standing';
import { TrophyRoom } from './profile/trophies';
import { isOwn } from './own-ball';
import { DEFAULT_SKIN, getSkin, SKINS, skinPreview, type SkinId } from './skins';
import { WorldMap } from './worldmap';
import { renderAlbum } from './album';
import { lesson } from './lessons';
import { isUnlocked, medalFor, medalIcon, medalLimit, UNLOCKS, unlockHint } from './medals';
import { Links, PULSE_EVERY, signalIcon, type Quality } from './online/links';
import './online/online.css';
import { FriendsOnline } from './online/friends';
import { notify } from './online/notice';
import { Practice } from './online/practice';
import { Roster } from './online/roster';
import { Playoff } from './online/playoff';
import { submitTape, watchTapes } from './referee/submit';
import { myId, rememberKick, savedAt, savedRoom, saveRoom, wasKicked, type SavedRoom } from './online/session';
import { RoomSync, type Snapshot } from './online/snapshot';
import { BUILD, watchVersion } from './online/version';
import { limitHoles, limitText, LobbyForm } from './online/lobby-form';
import {
  getDirectory,
  hostFirst,
  onlineAvailable,
  randomRoomCode,
  Room,
  saveRound,
  sendUsage,
  type LobbyListing,
  type LobbyMeta,
  type PlayerInfo,
  type Stats,
} from './net';

const COLORS = ['#ff4d6d', '#4dabff', '#ffd23f', '#5ee07a', '#c77dff', '#ff8c42', '#ffffff', '#3de0d0'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SCREENS = ['home', 'play', 'campaign', 'album', 'drill', 'profile', 'friends', 'ball', 'account', 'manage', 'records', 'stats', 'tech', 'browse', 'create', 'solo', 'code', 'lobby', 'hud', 'end', 'courses', 'editor', 'friend', 'plate', 'trophies', 'lexicon', 'updates'] as const;
let paused = false;
type Screen = (typeof SCREENS)[number];

// ---------- Zustand ----------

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
const totalOf = (id: string) => playoff.regular(scores.get(id) ?? []).reduce((a, b) => a + (b ?? 0), 0) - traps.bonus(id);
/** Stechen bei Gleichstand, siehe src/online/playoff.ts */
const playoff = new Playoff();
/** Für die Reihenfolge am Ende: Gesamtzahl, bei Gleichstand entscheidet das Stechen */
const rankOf = (id: string) => totalOf(id) + playoff.penalty(id, scores);
/** Aktueller Modus/Kurs */
let course: CourseDef = getCourse(DEFAULT_COURSE);
let COURSE = course.holes;
/** Einstellungen, mit denen die laufende Online-Runde gestartet wurde */
let roundMeta: LobbyMeta | null = null;
function setCourse(id: string | undefined, override?: CourseDef, rounds?: number) {
  course = override ?? getCourse(id);
  if (course.mix) course = mixRound(gameSeed);
  // Party-Modus: dieselbe Bahn mehrmals hintereinander, zum Schluss die große Finalrunde
  if (course.party) {
    COURSE = Array.from({ length: roundsOf(course, rounds) }, () => course.holes[0]);
    COURSE[COURSE.length - 1] = { ...course.holes[0], final: true };
  } else COURSE = course.holes;
  if (room) COURSE = limitHoles(COURSE, roundMeta);
  playoff.reset(COURSE.length);
}
/** Rundenzahl eines Party-Kurses: gewählt, wo man wählen darf */
const roundsOf = (c: CourseDef, chosen?: number) => (c.party?.choose && chosen) || (c.party?.rounds ?? 0);

// ---------- Party-Modus (Gegenstände platzieren) ----------
const buildTime = () => (room && roundMeta?.build) || BUILD_TIME;
let phase: 'play' | 'build' = 'play';
/** Loch der laufenden Runde ist aufgebaut */
let gameReady = false;
let items: PlacedItem[] = [];
/** Alles, was in dieser Runde gebaut wurde, auch was nicht mehr steht */
let built: PlacedItem[] = [];
let buildRound = 0;
let buildStartedAt = 0;
let myPlaced = false;
const placedBy = new Set<string>();
/** Einmal pro Partie darf man neu würfeln */
let rerolled = false;
const feed = new Feed($('feed'));
const standings = new Standings($('standings'));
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
/** Pause nach dem Loch, wenn der Ball nicht drin ist (ms). Eingelocht: bis die Kamera einmal um die Fahne ist */
const DONE_PAUSE = 1500;
let holeStartedAt = 0;
let advancing = false;
/** Aktuelle Schlagzahl der Mitspieler (für den Zuschauermodus) */
const liveStrokes = new Map<string, number>();
let spectating: string | null = null;
/** Letzte gemeldete Bälle der Mitspieler im laufenden Loch */
const ballsBy = new Map<string, { p: [number, number, number]; strokes: number }>();
/** Läuft eine Runde, bei der ich nicht mitspiele? */
const isWatching = () => inGame && !participants.includes(myId);
/** Spielt dieser Spieler im laufenden Loch mit? Im Stechen nur, wer gleichauf vorn liegt */
const isPlaying = (id: string) => participants.includes(id) && playoff.plays(id, holeIndex);

// ---------- Verbindung ----------
const links = new Links();
const roster = new Roster(() => room && updatePlayers(room.players));
/** Gespeicherter Stand von vor dem Neuladen, bis der Wiedereinstieg geklappt hat */
let comeback: SavedRoom | undefined;
const sync = new RoomSync({
  room: () => room,
  snapshot,
  restore: (s) => void restore(s),
  hello: () => {
    const game = inGame ? { seed: gameSeed, scores: scores.get(myId) } : comeback?.game && { seed: comeback.game.seed, scores: comeback.game.scores[myId] };
    return { id: myId, seed: game?.seed, scores: Array.from(game?.scores ?? [], (v) => v ?? null) };
  },
  merge: (m) => {
    if (inGame && m.seed === gameSeed && participants.includes(m.id)) m.scores?.forEach((v, i) => v != null && i < COURSE.length && setScore(m.id, i, v));
  },
  alone: () => {
    const g = comeback?.game;
    const away = (Date.now() - savedAt()) / 1000;
    if (!inGame && g && g.participants.includes(myId) && away < 600) void restore({ ...g, elapsed: g.elapsed + away });
    else comeback = undefined;
  },
  none: () => (comeback = undefined),
});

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
    showHoleInfo();
    // Anti-Up „Kraft verdeckt“: auch danach nicht verraten, wie fest es war
    if (n > 0) {
      $('power-mark').hidden = game.lastBlind;
      $('power-mark').style.left = `${game.lastPower * 100}%`;
    }
  },
  onPower: (p, hidden) => {
    if (p > 0) $('power-num').textContent = hidden ? '? %' : `${Math.round(p * 100)} %`;
    $('power-fill').classList.toggle('blind', !!hidden);
    $('power-fill').style.width = `${(hidden ? 1 : p) * 100}%`;
    if (hidden) $('power-mark').hidden = true;
    document.body.classList.toggle('charging', p > 0);
  },
  // nur wenn jemand zuschaut oder schon fertig ist
  onAim: (yaw, power) => {
    if (inGame && room && players.some((p) => p.id !== myId && (!isPlaying(p.id) || scores.get(p.id)?.[holeIndex] != null))) room.sendAim({ id: myId, hole: holeIndex, yaw, power });
  },
  onBallMove: (p) => (practice.active ? practice.moved(p) : room?.sendBall({ id: myId, hole: holeIndex, p, strokes: myStrokes })),
  onSunk: (n, inCup) => (practice.active ? practice.holed() : holeDone(n, inCup ? 'cup' : 'max')),
  onItemUsed: (id) => {
    room?.sendUsed(id, myId);
    feedUsed(id, myId);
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
    if (!inGame || playoff.isExtra(holeIndex) || item.owner === myId || !participants.includes(item.owner)) return;
    room?.sendTrap({ id: myId, caught: traps.add(myId, item.owner), hit: { owner: item.owner, type: item.type } });
    const owner = players.find((p) => p.id === item.owner);
    if (owner) {
      toast(`${ITEMS[item.type].name} von ${owner.name}!`, true);
      feed.trap(owner, me(), ITEMS[item.type].name);
    }
    renderBoard();
  },
  // Aufgestellte Gegenstände altern, solange sie stehen bleiben
  onWear: ({ id, type }) => {
    if (!inGame || !course.party || type === 'mine' || type === 'banana' || SECRET_ITEMS.includes(type)) return;
    game.wearItem(id);
    room?.sendWorn(id);
  },
  onShotEnd: (shot) => inGame && !testing && lifetime.shot(shot),
  // Getarnte Fallen bleiben geheim, auch beim Aufstellen
  onHold: (hold) => {
    if (inGame && phase === 'build') holdSender.set(hold && SECRET_ITEMS.includes(hold.type) ? null : hold);
  },
  onSlowmo: (on) => document.body.classList.toggle('slowmo', on),
});

/** Meldet den anderen, wo ich meinen Gegenstand hinhalte */
const holdSender = new HoldSender((hold) => room?.sendHold(myId, hold));

game.playerId = myId;
game.ownerColor = (id) => (isMulti() ? (players.find((p) => p.id === id)?.color ?? null) : null);

/** Mine, Falsche Kiste und Bananenschale melden: wer ist hineingelaufen? */
function feedUsed(id: string, by?: string) {
  const it = items.find((i) => i.id === id);
  const owner = players.find((p) => p.id === it?.owner);
  const victim = players.find((p) => p.id === by);
  if (it && owner && victim && owner !== victim) feed.trap(owner, victim, ITEMS[it.type].name);
}

/** Gegenstand entfernen (Mine nach dem Auslösen) */
function removeItem(id: string) {
  const before = items.length;
  items = items.filter((i) => i.id !== id);
  if (items.length !== before) game.setItems(items);
}

const practice = new Practice(() => game, (s) => room?.sendBall({ id: myId, ...s }));

NameTags.plate = (id) => players.find((p) => p.id === id) ?? {};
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
    stopTest();
    showMenuScene();
    show('courses');
    courseBrowser.show();
  },
  test: (c, hole) => testCourse(c, hole),
  toast: (msg) => toast(msg, true),
  me: () => ({ id: myId, name: myName(), color: myColor }),
});

const lobbyForm = new LobbyForm();
const courseBrowser = new CourseBrowser($('courses'), {
  back: () => show('home'),
  edit: (c) => openEditor(c),
  solo: (id) => playCustomSolo(id),
  lobby: (id) => {
    show('create');
    lobbyForm.create(`${myName()}s Lobby`);
    selectMode('mode', 'mode-custom', id, true);
  },
  records: (id) => {
    show('records');
    setBack('records', 'courses');
    recordsPage.showShared(id).catch((e) => toast((e as Error).message, true));
  },
  author: () => myName(),
  toast: (msg) => toast(msg, true),
});

function openEditor(c: CustomCourse, hole = 0) {
  leaveRoom();
  show('editor');
  editor.open(c, hole);
}

/** Über einen Link bei jemandem mitbauen */
function joinBuild(code: string) {
  if (!requireName(() => joinBuild(code))) return;
  show('home');
  toast('Verbinde …', true);
  editor.join(code, (c) => openEditor(c));
}

/** Bahn aus dem Editor allein ausprobieren */
function testCourse(c: CustomCourse, hole: number) {
  testing = { course: c, hole };
  const def = courseToDef(c);
  players = [me()];
  startGame([myId], newSeed(), { ...def, holes: [def.holes[hole]], party: undefined });
  toast('Esc: zurück zum Editor', true);
}

function stopTest() {
  if (!testing) return;
  testing = null;
  endReplay();
  inGame = false;
  phase = 'play';
  game.startBuild(null);
  setSpectate(null);
}

function backToEditor() {
  if (!testing) return;
  const { course: c, hole } = testing;
  stopTest();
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
  worldMap.show(hardShown);
}
const worldMap = new WorldMap($('world-map'), { play: playCampaign, practice: showPractice, bonus: playFixed, ball: () => skinPreview(mySkin, myColor, 88) });

function showAlbum() {
  show('album');
  renderAlbum($('album-count'), $('album-list'), { search: playPractice, bonus: playFixed });
}

/** Geheimes Loch oder Einstieg allein spielen */
function playFixed(id: string) {
  soloMode = id;
  leaveRoom();
  players = [me()];
  startGame([myId]);
}
$('first-steps').onclick = () => requireName(() => playFixed('einstieg')) && playFixed('einstieg');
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
  const complete = playoff.regular(COURSE).every((_, i) => strokes[i] != null);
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
  if (medal) sfx.play((['bronze', 'silver', 'gold'] as const)[medal - 1]);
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
let drill: { hole: number } | null = null;
/** Kurs und Nummer, aus denen ein Loch der Runde stammt */
const sourceOf = (i = holeIndex): HoleSource => {
  const hole = playoff.source(i, gameSeed);
  return course.sources?.[hole] ?? { course: course.id, hole: testing?.hole ?? drill?.hole ?? hole, theme: course.theme };
};
/** Nur beim Üben und bei der Testfahrt aus dem Editor darf man von vorn anfangen */
const canRestart = () => inGame && (!!drill || !!testing);

function showPractice(id: string) {
  if (isCampaignId(id)) hardShown = isHardId(id);
  show('drill');
  renderPractice($('drill-title'), $('drill-list'), id, (hole) => playPractice(id, hole));
  $('drill-back').onclick = () => (isCampaignId(id) ? showCampaigns() : openSolo());
}

function playPractice(id: string, hole: number) {
  soloMode = id;
  leaveRoom();
  players = [me()];
  const def = getCourse(id);
  drill = { hole };
  startGame([myId], newSeed(), { ...def, holes: [def.holes[hole]] });
}

function restartHole() {
  if (!canRestart()) return;
  setPaused(false);
  scores.clear();
  gaveUp.clear();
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
    practice.stop();
    document.body.classList.remove('practicing');
    $('practice-bar').hidden = true;
    $('build').hidden = true;
    document.body.classList.remove('building');
  }
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== screen);
  document.body.classList.toggle('playing', screen === 'hud');
  document.body.classList.toggle('editing', screen === 'editor');
  if (screen !== 'editor' && editor.isOpen) editor.close();
  // Bei der Testfahrt (hud) bauen die anderen weiter
  if (screen !== 'editor' && screen !== 'hud') editor.leaveTogether();
  music.play(screen === 'hud' ? 'game' : 'menu');
  ambience.setActive(screen === 'hud');
  if (screen === 'browse') watchDirectory();
  if (screen === 'home') renderContinue();
  if (screen === 'ball') ballPage.render();
  if (screen === 'plate') platePage.render();
  if (screen === 'profile') rankView.render();
  if (screen === 'updates') renderNews();
  ballView.show(screen === 'ball');
  homeBall.show(screen === 'home');
  if (screen === 'lexicon') lexicon.show();
  else lexicon.close();
  if (screen !== 'trophies') trophyRoom.close();
  backButton.visit(screen);
}

/** Zurück im Browser: dasselbe wie der Pfeil der Seite, im Spiel öffnet es die Pause */
const backButton = new BackButton({
  layers: () => Number(settings.isOpen) + Number(paused),
  back: (screen) => {
    if (settings.isOpen) settings.close();
    else if (paused) setPaused(false);
    else if (screen === 'hud') $('menu-btn').click();
    else if (screen === 'end') $('to-menu').click();
    else $(screen).querySelector<HTMLElement>('.back')?.click();
  },
});

/** Eigenes Pokalzimmer oder das eines Freundes */
function showTrophies(friend: boolean) {
  const open = SKINS.filter((x) => UNLOCKS[x.id] && isUnlocked(x.id)).map((x) => x.id);
  const mine = { save: localSave(), color: myColor, skin: mySkin, balls: [...(localStorage.getItem('cp-own') ? ownBalls() : []), ...open] };
  trophyRoom.show((friend && friendPage.room) || mine);
}

document.querySelectorAll<HTMLElement>('[data-go]').forEach((el) => {
  el.addEventListener('click', () => {
    const target = el.dataset.go as Screen;
    if (!['home', 'profile', 'friends', 'ball', 'account', 'manage', 'records', 'stats', 'tech', 'friend', 'plate', 'trophies', 'lexicon', 'updates'].includes(target) && !requireName(() => el.click())) return;
    if (target === 'home' || target === 'profile' || target === 'ball') afterName = null;
    if (target === 'create') lobbyForm.create(`${myName()}s Lobby`);
    show(target);
    if (target === 'courses') courseBrowser.show();
    if (target === 'campaign') showCampaigns();
    if (target === 'album') showAlbum();
    // Einstieg anbieten, bis man ihn oder ein paar andere Löcher gespielt hat
    if (target === 'play') $('first-steps').hidden = !!localBest('einstieg').length || (loadStats().n.holes ?? 0) > 9;
    // Von mehreren Seiten erreichbar: Zurück führt dorthin, wo man herkam
    const from = el.classList.contains('back') ? null : el.closest('.screen');
    if (from && ['ball', 'records', 'account', 'stats', 'trophies'].includes(target)) setBack(target, from.id);
    if (target === 'trophies') showTrophies('friend' in el.dataset);
    if (target === 'records') recordsPage.show();
    if (target === 'stats') statsPage.show(from?.id === 'ball' ? 'achievements' : undefined);
    if (target === 'tech') void techPage.show();
    if (target === 'friends') friendsOnline.show();
    if (target === 'account') $<HTMLInputElement>('account-name').focus();
    if (target === 'create' || target === 'solo') refreshCustomSelects();
    if (target === 'solo') refreshSoloPractice();
    if (target === 'code') $<HTMLInputElement>('code-input').focus();
  });
});

/** Wohin der Zurück-Pfeil einer Seite führt */
function setBack(screen: string, to: string) {
  $(screen).querySelector<HTMLElement>('.back')!.dataset.go = to;
}

function myName() {
  return nameInput.value.trim() || 'Spieler';
}

/** Wohin es nach der Namenseingabe weitergeht */
let afterName: (() => void) | null = null;

/** Ohne Namen erst „Mein Ball“ zeigen und danach mit then weitermachen */
function requireName(then: () => void): boolean {
  if (nameInput.value.trim()) return true;
  show('ball');
  setBack('ball', 'home');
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
  else $('ball').querySelector<HTMLElement>('.back')!.click();
};

function me(lobby?: LobbyMeta): PlayerInfo {
  return { id: myId, name: myName(), color: myColor, skin: mySkin, ...myStyle, ...storedPlate(), rank: myRank(), account: getAccount()?.id, joinedAt: Date.now(), build: BUILD || undefined, lobby };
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
  const owns = ownBalls();
  owns.forEach((id, i) => {
    const own = document.createElement('button');
    own.className = `skin${isOwn(mySkin) && i === activeOwn() ? ' active' : ''}`;
    own.innerHTML = `<span class="skin-ball"><img alt="" src="${skinPreview(id, myColor)}"></span><small>${owns.length > 1 ? `Eigener ${i + 1}` : 'Eigener'}</small>`;
    own.onclick = () => chooseSkin(selectOwn(i));
    box.appendChild(own);
  });
  if (owns.length < MAX_OWN) {
    const add = document.createElement('button');
    add.className = 'skin';
    add.innerHTML = '<span class="skin-new" aria-hidden="true">+</span><small>Neuer</small>';
    add.onclick = () => chooseSkin(addOwn(COLORS.find((c) => c !== myColor && c !== '#ffffff')!));
    box.appendChild(add);
  }
  ballPage.render();
}
const ballView = new BallView($('ball-view'));
const homeBall = new HomeBall($('home'), () => ({ color: myColor, skin: mySkin }), () => lifetime.addNow('pokes'));
const lexicon = new Lexicon({ thumb: (type) => game.thumb(type), model: (type) => game.itemModel(type) });
const trophyRoom = new TrophyRoom($('trophy-view'));
const friendPage = new FriendPage();
const rankView = new RankView();
const platePage = new PlatePage(myName, (p) => void room?.updateMe(p));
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

/** Eigener Ball auf Startseite und Account-Seite und groß auf „Mein Ball“ */
function renderChip() {
  const src = skinPreview(getSkin(mySkin).id, myColor);
  document.querySelectorAll<HTMLImageElement>('.my-ball').forEach((img) => (img.src = src));
  ballView.set(myColor, mySkin);
  homeBall.paint();
  $('chip-name').textContent = nameInput.value.trim() || 'Account';
  $('profile-name').textContent = myName();
}
renderChip();

// ---------- Account und Bestenliste ----------

const statsPage = new StatsPage((id, hole) => requireName(() => playPractice(id, hole)) && playPractice(id, hole));
const recordsPage = new Records();
const techPage = new TechPage(() => {
  show('tech');
  void techPage.show();
});
if (import.meta.env.PROD) {
  watchCrashes(() => (inGame ? `${course.id} · ${course.party ? 'Runde' : 'Loch'} ${sourceOf().hole + 1}${phase === 'build' ? ' (Bauen)' : ''}${room ? ' · online' : ''}` : ''));
  watchUsage(sendUsage);
}
watchTapes();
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
    btn.textContent = full ? 'Voll' : l.inGame ? 'Zuschauen' : 'Beitreten';
    btn.disabled = full;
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
const getBumps = segmented('bumps');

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
segmented('build-time');
const getRounds = renderRounds('mode', 'rounds');
const getSoloRounds = renderRounds('solo-mode', 'solo-rounds');

/** Rundenzahl nur zeigen, wenn der gewählte Modus sie erlaubt */
function renderRounds(modeId: string, id: string) {
  const get = segmented(id);
  const update = () => {
    const party = COURSES[$(modeId).querySelector<HTMLElement>('button.active')?.dataset.value ?? '']?.party?.choose;
    $(`${id}-field`).hidden = !party;
    if (id === 'rounds') $('build-field').hidden = !party;
  };
  $(modeId).addEventListener('click', update);
  update();
  return () => Number(get());
}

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
let soloRounds: number | undefined;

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
    ...lobbyForm.limits,
    noBump: getBumps() === 'off' || undefined,
    rounds: getCourse(mode).party?.choose ? getRounds() : undefined,
    ...(getCourse(mode).party?.choose ? lobbyForm.building : { build: undefined, off: undefined }),
  };
  if (lobbyForm.editing) {
    // Inzwischen kann die Runde gestartet oder die Verbindung weg sein
    if (!room || inGame) return;
    if (room.isHost) await room.claimMeta({ ...room.meta, ...meta, maxPlayers: Math.max(meta.maxPlayers, players.length) });
    show('lobby');
    onRoomChanged();
    return;
  }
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

const KICKED = 'Du wurdest aus der Lobby entfernt.';

async function joinRoom(code: string, meta?: LobbyMeta) {
  if (!requireName(() => joinRoom(code, meta))) return;
  $('code-error').textContent = wasKicked(code) ? KICKED : '';
  if (wasKicked(code)) {
    show('code');
    return;
  }
  comeback = savedRoom(code);
  const self = me(meta);
  if (comeback) self.joinedAt = comeback.joinedAt;
  const r = new Room(code, self, {
    onPlayers: updatePlayers,
    onLink: () => {
      if (room !== r) return;
      // Verbindung war kurz weg: Verpasstes nachholen und Eigenes nachreichen
      sync.ask();
      if (inGame) r.sendTrap({ id: myId, caught: traps.of(myId) });
    },
    onHello: (m) => sync.onHello(m),
    onState: (m) => sync.onState(m),
    onPulse: (id, ping) => links.pulse(id, ping),
    onBye: (id) => roster.drop(id),
    onKicked: () => {
      rememberKick(code);
      if (room !== r) return;
      leaveRoom();
      showMenuScene();
      show('home');
      toast(KICKED, true);
    },
    onStart: (ids, seed, meta) => {
      roundMeta = meta ?? r.meta ?? null;
      sync.stop();
      void startGame(ids, seed);
    },
    onHole: (i, list, tied) => {
      if (inGame && tied && i === COURSE.length && i > holeIndex) addPlayoff(tied);
      if (!inGame || i >= COURSE.length || (phase === 'play' && i <= holeIndex)) return;
      if (list) {
        items = list;
        // falls eine Nachricht vom Bauen verloren ging
        built.push(...list.filter((i) => i.type !== 'banana' && !built.some((b) => b.id === i.id)));
      }
      beginHole(i);
    },
    onBuild: (r) => inGame && course.party && r < COURSE.length && r > holeIndex && !(phase === 'build' && r === buildRound) && beginBuild(r),
    onPlace: (owner, item) => {
      if (!inGame) return;
      // höchstens ein Gegenstand pro Spieler und Runde, Bananenschalen kommen auch später dazu
      if (item && item.type !== 'banana' && (phase !== 'build' || placedBy.has(owner))) return;
      if (item) placeItem(item);
      else placedBy.add(owner);
      game.holds.set(owner, null);
      renderBuild();
    },
    onHold: (owner, hold) => {
      const p = players.find((x) => x.id === owner);
      if (inGame && phase === 'build' && p && !placedBy.has(owner) && participants.includes(owner)) game.holds.set(owner, hold, p.name, p.color);
    },
    onUsed: ({ id, by }) => {
      if (!inGame) return;
      game.markUsed(id);
      const it = items.find((i) => i.id === id);
      if (it?.type === 'mine') game.explodeAt(it.pos);
      if (it?.type === 'fakebox') game.explodeAt(it.pos, 0.6);
      feedUsed(id, by);
      removeItem(id);
    },
    onHit: (target, dv) => {
      if ((inGame || practice.active) && target === myId) game.receiveHit(dv);
    },
    onFinish: () => {
      if (!inGame) return;
      fillMissing(holeIndex);
      finish();
    },
    onBall: (s) => {
      const p = players.find((x) => x.id === s.id);
      if (!p) return;
      if (s.hole === PRACTICE_HOLE) {
        if (!inGame) practice.ball(p, s);
        return;
      }
      if (!inGame) {
        // Startsignal verpasst
        if (room === r && !sync.waiting && !$('lobby').classList.contains('hidden')) sync.ask();
        return;
      }
      liveStrokes.set(s.id, s.strokes);
      if (s.hole === holeIndex) ballsBy.set(s.id, { p: s.p, strokes: s.strokes });
      const done = scores.get(s.id)?.[s.hole] != null;
      game.setGhost(s.id, p.color, s.hole === holeIndex && !done ? s.p : null, p.skin, p.name, s.t && s.t / 1000);
      if (spectating === s.id) renderSpectate();
    },
    onAim: (a) => {
      if (inGame && a.hole === holeIndex) game.setAim(a.id, a.yaw, a.power);
    },
    onScore: (s) => {
      setScore(s.id, s.hole, s.strokes);
      if (inGame && phase === 'play' && s.hole === holeIndex && s.strokes < holeMax()) game.friendSunk(s.strokes, s.id);
    },
    onShot: (s) => {
      if (inGame && s.hole === holeIndex && s.shot?.path?.length) holeShots.set(s.id, s.shot);
    },
    onReplay: (hole, id) => {
      if (inGame && hole === holeIndex) showReplay(id);
    },
    onWorn: (id) => inGame && course.party && game.wearItem(id),
    onTrap: ({ id, caught, hit }) => {
      traps.set(id, caught);
      const owner = players.find((p) => p.id === hit?.owner);
      const victim = players.find((p) => p.id === id);
      if (inGame && hit && owner && victim) feed.trap(owner, victim, ITEMS[hit.type].name);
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
    r.leave();
    $('code-error').textContent = (e as Error).message;
    show('code');
    return;
  }
  room = r;
  // Anmeldung kann erst während des Verbindens fertig geworden sein
  if (r.me.account !== getAccount()?.id) void r.updateMe({ account: getAccount()?.id });

  // Kurz warten, bis die Spielerliste da ist, dann prüfen, ob es die Lobby gibt und Platz ist
  await new Promise((res) => setTimeout(res, 700));
  if (room !== r) return;
  if (r.kicked) {
    leaveRoom();
    $('code-error').textContent = KICKED;
    show('code');
    return;
  }
  // Nach dem Neuladen allein: die eigene Lobby wieder aufmachen
  if (!r.meta && players.length <= 1 && comeback?.lobby) await r.claimMeta(comeback.lobby);
  const lobbyMeta = r.meta;
  if (!lobbyMeta || (!meta && !comeback && players.length <= 1)) {
    leaveRoom();
    $('code-error').textContent = 'Lobby nicht gefunden.';
    show('code');
    return;
  }
  const myIndex = players.findIndex((p) => p.id === myId);
  if (!comeback && myIndex >= lobbyMeta.maxPlayers) {
    leaveRoom();
    $('code-error').textContent = 'Lobby ist voll.';
    show('code');
    return;
  }

  backButton.setUrl(`?room=${code}`);
  show('lobby');
  onRoomChanged();
  sync.ask();
  // gleich merken, sonst kommt man nach schnellem Neuladen als Fremder zurück
  remember();
  friendsOnline.roomChanged();
}

/** list = wer laut Server da ist; wer mitten in der Runde wegbricht, bleibt noch kurz dabei */
function updatePlayers(list: PlayerInfo[]) {
  const wasHost = players[0]?.id === myId;
  const next = hostFirst(roster.update(list, (id) => inGame && id !== myId && participants.includes(id)), room?.meta?.host);
  for (const g of players) if (!next.some((p) => p.id === g.id)) {
    game.removeGhost(g.id);
    game.holds.set(g.id, null);
  }
  if (!wasHost && players.length && room?.isHost && room.meta?.host === myId) toast('Du bist jetzt Host', true);
  players = next;
  onRoomChanged();
}

function leaveRoom() {
  if (room) {
    room.leave();
    saveRoom(undefined);
  }
  room = null;
  roundMeta = null;
  comeback = undefined;
  sync.stop();
  roster.clear();
  links.clear();
  players = [];
  inGame = false;
  getDirectory()?.publish(null);
  backButton.setUrl(location.pathname);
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
  if (room.metaStale) void room.claimMeta(room.meta!);
  publishListing();
  renderLobby();
  renderBoard();
}

function publishListing() {
  const dir = getDirectory();
  if (!dir || !room) return;
  const meta = room.meta;
  if (room.isHost && meta?.isPublic) {
    dir.publish({ ...meta, kicked: undefined, code: room.code, host: myName(), players: players.length, inGame });
  } else {
    dir.publish(null);
  }
}

/** Zeichen für „Leitung abgeben“ */
const CROWN = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 13h16l1-10-5 4-4-6-4 6-5-4z"/></svg>';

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
  const newest = Math.max(...players.map((p) => p.build ?? 0));
  for (let i = 0; i < Math.max(max, players.length); i++) {
    const p = players[i];
    if (!p) {
      slots.push('<li class="empty-slot" aria-label="Freier Platz"></li>');
      continue;
    }
    slots.push(
      `<li class="${p.id === myId ? 'me' : ''}"><span class="dot" style="background:${dotBg(p.color)}"></span><span class="name">${escapeHtml(p.name)}${titleName(p.title) ? `<small>${titleName(p.title)}</small>` : ''}</span>${p.rank === undefined ? '' : rankBadge(p.rank)}${signalIcon(linkOf(p.id))}${p.build && p.build < newest ? '<span class="tag old">Alte Version</span>' : ''}${
        i === 0 ? '<span class="tag">Host</span>' : p.ready ? '<span class="ready">Bereit</span>' : ''
      }${room.isHost && p.id !== myId ? `<button class="make-host" data-host="${escapeHtml(p.id)}" title="Zum Host machen" aria-label="${escapeHtml(p.name)} zum Host machen">${CROWN}</button><button class="kick${kickAsk === p.id ? ' sure' : ''}" data-kick="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name)} entfernen">${kickAsk === p.id ? 'Entfernen?' : '×'}</button>` : ''}</li>`,
    );
  }
  $('lobby-players').innerHTML = slots.join('');
  $('lobby-edit').hidden = !room.isHost;
  const guests = players.slice(1);
  const ready = guests.filter((p) => p.ready).length;
  for (const id of ['ready', 'practice-ready']) {
    $(id).hidden = room.isHost;
    $(id).setAttribute('aria-pressed', String(!!room.me.ready));
  }
  $('practice-start').hidden = !room.isHost;
  $('practice-count').textContent = guests.length ? `${ready}/${guests.length} bereit` : '1 Spieler';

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
    ? `<b>${escapeHtml(c.name)}</b><br>${roundsOf(c, meta?.rounds)} Runden &middot; Par ${c.holes[0].par}`
    : c.mix
      ? `<b>${escapeHtml(c.name)}</b><br>9 Bahnen`
      : `<b>${escapeHtml(c.name)}</b><br>${c.holes.length} ${c.holes.length === 1 ? 'Bahn' : 'Bahnen'} &middot; Par ${par}`;

  const start = $<HTMLButtonElement>('start');
  start.hidden = !room.isHost;
  friendsOnline.render();
  $('lobby-hint').textContent = !room.isHost ? `Warte auf ${players[0]?.name ?? 'den Host'} …` : guests.length ? `${ready}/${guests.length} bereit` : '';
  const limits = limitText(meta);
  if (limits) $('course-summary').append(document.createElement('br'), limits);
}

// Leitung der Lobby mit einem Klick abgeben
$('lobby-players').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-host]')?.dataset.host;
  if (!room?.isHost || !room.meta || !id || !room.players.some((p) => p.id === id)) return;
  void room.claimMeta({ ...room.meta, host: id });
  updatePlayers(room.players);
});

/** Spieler, bei dem der Host schon einmal auf × gedrückt hat */
let kickAsk: string | null = null;
$('lobby-players').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-kick]')?.dataset.kick;
  const p = players.find((x) => x.id === id);
  if (!p || !room?.isHost) return;
  if (kickAsk !== p.id) {
    kickAsk = p.id;
    renderLobby();
    return;
  }
  kickAsk = null;
  const meta = room.meta!;
  void room.claimMeta({ ...meta, kicked: [...(meta.kicked ?? []), p.id, ...(p.account ? [p.account] : [])].slice(-64) });
  updatePlayers(room.players.filter((x) => x.id !== p.id));
});

$('lobby-edit').onclick = () => {
  if (!room?.isHost || !room.meta) return;
  show('create');
  lobbyForm.edit(room.meta);
};

for (const id of ['ready', 'practice-ready']) {
  $(id).onclick = () => {
    void room?.updateMe({ ready: !room.me.ready });
    renderLobby();
  };
}

// ---------- Übungsgrün ----------

$('practice').onclick = () => {
  if (!room || inGame) return;
  show('hud');
  document.body.classList.add('practicing');
  $('practice-bar').hidden = false;
  for (const id of ['spectate', 'wait-info', 'replay', 'progress']) $(id).hidden = true;
  $('hole-info').textContent = 'Übungsgrün';
  setSpectate(null);
  game.bumps = !room.meta?.noBump;
  practice.start(room.code);
  renderLobby();
};
$('practice-back').onclick = () => {
  showMenuScene();
  show('lobby');
  renderLobby();
};
$('practice-start').onclick = () => $('start').click();

// ---------- Verbindungsanzeige ----------

/** Wie gut ist die Verbindung dieses Mitspielers? */
function linkOf(id: string): Quality {
  if (id === myId) return room?.connected && navigator.onLine ? 'ok' : 'lost';
  return roster.isAway(id) ? 'lost' : links.quality(id);
}

let linksShown = '';
setInterval(() => {
  const self = !!room && linkOf(myId) === 'lost';
  const bad = !room ? [] : self ? [] : players.filter((p) => p.id !== myId && linkOf(p.id) !== 'ok');
  const html = self
    ? `<span>${signalIcon('lost')}Verbinde neu …</span>`
    : inGame
      ? bad.map((p) => `<span>${signalIcon(linkOf(p.id))}${escapeHtml(p.name)}</span>`).join('')
      : '';
  const key = `${html}|${bad.map((p) => p.id + linkOf(p.id))}`;
  if (key === linksShown) return;
  linksShown = key;
  $('links').innerHTML = html;
  if (room && !inGame) renderLobby();
}, 500);
setInterval(() => room?.sendPulse(), PULSE_EVERY);

const friendsOnline = new FriendsOnline({
  room: () => room && { code: room.code, isPublic: !!room.meta?.isPublic, playing: inGame, accounts: players.map((p) => p.account) },
  join: (code) => {
    if (room) leaveRoom();
    void joinRoom(code);
  },
  profile: (f) => {
    show('friend');
    void friendPage.show(f);
  },
  toast: (msg) => toast(msg, true),
});

watchVersion(() => notify({ key: 'version', text: 'Neue Version', action: 'Neu laden', run: () => location.reload() }));

$('copy-link').onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  toast('Link kopiert', true);
};

$('start').onclick = () => {
  const ids = players.map((p) => p.id);
  const seed = newSeed();
  roundMeta = room?.meta ?? null;
  room?.start(ids, seed);
  startGame(ids, seed);
};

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
  soloRounds = getSoloRounds();
  leaveRoom();
  players = [me()];
  startGame([myId]);
};

const isMulti = () => !!room && (participants.length > 1 || !participants.includes(myId));
/** Allein hält die Pause das Spiel wirklich an */
const isFrozen = () => paused && inGame && !isMulti();
/** Wie setTimeout, wartet aber das Ende einer Pause ab */
/** Läuft die Pause nach dem eigenen Loch noch? Überspringen mit Klick oder Leertaste */
let skipPause: (() => void) | null = null;

function afterHole(fn: () => void, ms: number) {
  const go = () => {
    if (skipPause !== go) return;
    skipPause = null;
    fn();
  };
  skipPause = go;
  later(go, ms);
}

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

/** run = schon gespielte Löcher einer fortgesetzten Kampagne, from = in eine laufende Online-Runde einsteigen */
async function startGame(ids: string[], seed = newSeed(), override?: CourseDef, run: number[] = [], from?: Snapshot) {
  practice.stop();
  document.body.classList.remove('practicing');
  $('practice-bar').hidden = true;
  gameSeed = seed;
  participants = ids.length ? ids : [myId];
  if (!override) testing = drill = null;
  const inRoom = room;
  const mode = room ? roundMeta?.mode : soloMode;
  if (!override && isCustomId(mode) && !hasCourse(mode)) {
    try {
      await ensureCourse(mode);
    } catch (e) {
      toast(`Strecke konnte nicht geladen werden: ${(e as Error).message}`, true);
      return;
    }
    if (room !== inRoom) return;
  }
  if (!override && !from && mode && mode.startsWith('custom:') && (!room || room.isHost)) countPlay(mode);
  gameReady = false;
  setCourse(mode, override, room ? roundMeta?.rounds : soloRounds);
  game.bumps = !room || !roundMeta?.noBump;
  clearRecords();
  if (room) playedWith(activePlayers().map((p) => p.account));
  inGame = true;
  if (room?.me.ready) void room.updateMe({ ready: false });
  publishListing();
  show('hud');
  scores.clear();
  gaveUp.clear();
  traps.clear();
  rerolled = false;
  feed.clear();
  standings.reset();
  liveStrokes.clear();
  myStats = {};
  statsBy.clear();
  items = [];
  built = [];
  hideMemory();
  game.wear.clear();
  openBefore = openSkins();
  hardBefore = isHardOpen(course.id);
  lifetime.startRound();
  game.setBallColor(myColor, mySkin);
  if (run.length) scores.set(myId, [...run]);
  rankView.begin();
  if (from) enterRound(from, comeback?.game?.seed === seed ? (comeback.game.scores[myId] ?? []) : []);
  else if (testing) beginHole(run.length);
  else {
    const first = run.length;
    holeIndex = first;
    phase = 'play';
    myDone = false;
    holeStartedAt = performance.now();
    const round = ++attempt;
    const h = COURSE[first];
    void withLoading(sceneryFor(first).theme.id, h.name, h.par, () => {
      // Inzwischen kann die Runde verlassen oder vom Host weitergeschaltet sein
      if (inGame && attempt === round) beginHole(first);
    });
  }
}

// ---------- Wiedereinstieg und Zuschauen ----------

const secondsSince = (t: number) => Math.max(0, (performance.now() - t) / 1000);

/** Stand der laufenden (oder zuletzt beendeten) Online-Runde */
function snapshot(): Snapshot | null {
  if (!room || !roundMeta || !participants.length) return null;
  const building = phase === 'build';
  const balls = Object.fromEntries(ballsBy);
  if (inGame && !building && !myDone) balls[myId] = game.rest;
  return {
    meta: roundMeta,
    seed: gameSeed,
    participants,
    phase: inGame ? phase : 'end',
    hole: building ? buildRound : holeIndex,
    elapsed: secondsSince(building ? buildStartedAt : holeStartedAt),
    items,
    gone: built.filter((b) => !items.some((i) => i.id === b.id)),
    placed: building ? [...placedBy] : [],
    scores: Object.fromEntries([...scores].map(([id, list]) => [id, Array.from(list, (v) => v ?? null)])),
    caught: traps.all(),
    balls,
    wear: game.wear.all(items.map((i) => i.id)),
    boxes: game.boxes,
    playoff: playoff.extra.length ? playoff.extra : undefined,
  };
}

/** Stand eines Mitspielers übernehmen: nach einer Unterbrechung, nach dem Neuladen oder als Zuschauer */
async function restore(s: Snapshot) {
  if (!room) return;
  const same = inGame && gameSeed === s.seed;
  if (s.phase === 'end') {
    // Runde ging ohne mich zu Ende
    if (same) {
      takePlayoff(s);
      takeScores(s, scores.get(myId) ?? []);
      finish();
    }
  } else if (same) enterRound(s, scores.get(myId) ?? []);
  else {
    roundMeta = s.meta;
    await startGame(s.participants, s.seed, undefined, [], s);
  }
  comeback = undefined;
}

/** Eigene Ergebnisse gehen vor, auch wenn die anderen inzwischen die Höchstzahl eingetragen haben */
function takeScores(s: Snapshot, mine: (number | null)[]) {
  for (const [id, list] of Object.entries(s.scores)) scores.set(id, list.map((v, i) => (id === myId ? (mine[i] ?? v) : v)) as number[]);
  if (!s.scores[myId] && mine.length) scores.set(myId, mine as number[]);
  scores.get(myId)?.forEach((v, i) => v != null && v >= (roundMeta?.strokes ?? 99) && gaveUp.add(i));
  for (const [id, caught] of Object.entries(s.caught)) if (id !== myId || !Object.keys(traps.of(myId)).length) traps.set(id, caught);
}

function enterRound(s: Snapshot, mine: (number | null)[]) {
  takePlayoff(s);
  if (s.hole >= COURSE.length) return;
  // Bin ich schon an derselben Stelle, bleiben Ball und Kamera, wie sie sind
  const here = phase === s.phase && gameReady && (phase === 'build' ? buildRound : holeIndex) === s.hole;
  takeScores(s, mine);
  game.loadWear(s.wear);
  built = [...s.gone, ...s.items.filter((i) => i.type !== 'banana')];
  const placed = items.find((i) => i.owner === myId && i.type !== 'banana' && !s.items.some((x) => x.id === i.id));
  if (s.phase === 'build') {
    if (!here) {
      holeIndex = Math.max(0, s.hole - 1);
      beginBuild(s.hole);
      myPlaced = isWatching() || s.placed.includes(myId);
      if (myPlaced) game.startBuild(null);
    }
    items = s.items;
    placedBy.clear();
    for (const id of s.placed) placedBy.add(id);
    // Während der Unterbrechung gebaut
    if (here && myPlaced && !isWatching() && !placedBy.has(myId)) {
      room?.sendPlace(myId, placed ?? null);
      if (placed) {
        items = applyItem(items, placed);
        built.push(placed);
      }
      placedBy.add(myId);
    }
    buildStartedAt = performance.now() - s.elapsed * 1000;
    game.setItems(items);
    renderBuild();
    return;
  }
  if (!here) {
    holeIndex = s.hole;
    items = s.items;
    beginHole(s.hole);
  }
  holeStartedAt = performance.now() - s.elapsed * 1000;
  items = s.items;
  game.setItems(items);
  game.setBoxes(s.boxes);
  for (const [id, b] of Object.entries(s.balls)) {
    const p = players.find((x) => x.id === id);
    if (id === myId || !p || scores.get(id)?.[s.hole] != null) continue;
    liveStrokes.set(id, b.strokes);
    ballsBy.set(id, b);
    game.setGhost(id, p.color, b.p, p.skin, p.name);
  }
  if (!myDone && scores.get(myId)?.[s.hole] != null) {
    myDone = true;
    skipPause = null;
    game.forceFinish();
  } else if (!here && !myDone) {
    // Eigener Ball: dort weiter, wo er vor dem Neuladen lag
    const b = comeback?.ball;
    const known = b?.seed === s.seed && b.hole === s.hole ? b : undefined;
    const strokes = Math.max(known?.strokes ?? 0, s.balls[myId]?.strokes ?? 0);
    if (strokes) game.resume(known?.p ?? COURSE[s.hole].start, Math.min(strokes, holeMax() - 1));
  }
  renderBoard();
  updateWaiting();
}

/** Zum Wiederfinden nach dem Neuladen */
function remember() {
  if (!room) return;
  // Solange der Stand der anderen noch fehlt, den gespeicherten nicht überschreiben
  if ((sync.waiting || comeback) && savedRoom(room.code)) return;
  const playing = inGame && participants.includes(myId);
  saveRoom({
    code: room.code,
    joinedAt: room.me.joinedAt,
    lobby: room.meta,
    game: playing ? (snapshot() ?? undefined) : undefined,
    ball: playing && phase === 'play' && !myDone ? { seed: gameSeed, hole: holeIndex, ...game.rest } : undefined,
  });
}
setInterval(remember, 2000);
window.addEventListener('pagehide', remember);

/** Löcher, in denen ich nicht eingelocht habe */
const gaveUp = new Set<number>();
/** Eigene Ergebnisse für Medaillen und Rekorde: ein niedriges Schlaglimit der Lobby macht Aufgeben nicht billiger */
function myRecord(): number[] {
  return (scores.get(myId) ?? []).map((v, i) => (gaveUp.has(i) ? Math.max(v, course.holes[i]?.maxStrokes ?? MAX_STROKES) : v));
}

/** Wer ein Loch nicht beendet hat (Zeit abgelaufen, Verbindung weg), bekommt die Maximalzahl */
function fillMissing(hole: number) {
  if (!isMulti()) return;
  for (const id of participants) {
    if (scores.get(id)?.[hole] != null || !playoff.plays(id, hole)) continue;
    if (id === myId) {
      myDone = true;
      gaveUp.add(hole);
      room?.sendScore({ id, hole, strokes: COURSE[hole]?.maxStrokes ?? MAX_STROKES });
    }
    setScore(id, hole, COURSE[hole]?.maxStrokes ?? MAX_STROKES);
    if (id === myId && isCampaignId(course.id) && !playoff.isExtra(hole)) saveCampaignHole(course.id, hole, myRecord(), !room);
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

/** Stechen: ein Loch anhängen, das nur diese Spieler spielen */
function addPlayoff(ids: string[]) {
  playoff.extra.push(ids);
  COURSE = [...COURSE, COURSE[course.party ? playoff.base - 1 : playoff.source(COURSE.length, gameSeed)]];
}

function takePlayoff(s: Snapshot) {
  for (const ids of (s.playoff ?? []).slice(playoff.extra.length)) if (COURSE.length < 18) addPlayoff(ids);
}

/** Landschaft für ein Loch oder eine Runde: fest (Kampagne, eigene Strecke) oder gemischt */
function sceneryFor(i: number) {
  // Testfahrt: so, wie die Bahn später in der ganzen Strecke aussieht
  const { theme, hole } = sourceOf(i);
  return theme ? campaignScenery(theme, hole) : pickScenery(gameSeed, i, course.avoid);
}

function beginBuild(round: number) {
  if (round > holeIndex) fillMissing(holeIndex);
  endReplay();
  phase = 'build';
  buildRound = round;
  buildStartedAt = performance.now();
  myPlaced = isWatching();
  placedBy.clear();
  ballsBy.clear();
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
  showOffers(randomOffer(roundMeta?.off));
  $('build').hidden = false;
  renderBuild();
  if (isMulti()) standings.show(activePlayers(), currentTotals());
  if (COURSE[round].final) {
    music.play('final');
    toast('Finalrunde!');
  }
}

const currentTotals = () => activePlayers().map((p) => ({ id: p.id, total: totalOf(p.id) }));

let offered: ItemType[] = [];
/** Drei Gegenstände zur Auswahl zeigen. Die Bilder kommen eins pro Bild nach, damit nichts stockt */
function showOffers(types: ItemType[]) {
  offered = types;
  const offers = $('build-offers');
  offers.innerHTML = '';
  types.forEach((type, i) => {
    const b = document.createElement('button');
    b.className = 'offer';
    b.dataset.type = type;
    b.innerHTML = `<img alt=""><b>${ITEMS[type].name}</b><small>${ITEMS[type].description}</small>`;
    b.onclick = () => pickItem(type);
    offers.appendChild(b);
    setTimeout(() => {
      if (b.isConnected) b.querySelector('img')!.src = game.thumb(type);
    }, 60 + i * 60);
  });
}

$('reroll').onclick = () => {
  if (rerolled || myPlaced || phase !== 'build') return;
  rerolled = true;
  game.startBuild(null);
  showOffers(randomOffer(roundMeta?.off, offered));
  renderBuild();
};

function pickItem(type: ItemType) {
  $('build-offers').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  game.startBuild(type, ({ pos, normal, yaw }) => {
    const item: PlacedItem = { id: crypto.randomUUID(), type, pos, normal, yaw, owner: myId };
    myPlaced = true;
    tips.learn('place');
    room?.sendPlace(myId, item);
    placeItem(item);
    if (type === 'bomb') toast('Bumm!', true);
    renderBuild();
    if (!isMulti()) later(() => inGame && phase === 'build' && startRound(), 900);
  });
}

/** Alle haben gebaut */
function startRound() {
  room?.nextHole(buildRound, items);
  beginHole(buildRound);
}

function placeItem(item: PlacedItem) {
  if (item.type === 'bomb') game.explodeAt(item.pos, 1.4);
  else sfx.play('pop');
  items = applyItem(items, item);
  built.push(item);
  placedBy.add(item.owner);
  game.setItems(items);
}

function renderBuild() {
  if (phase !== 'build') return;
  const active = activePlayers();
  const done = active.filter((p) => placedBy.has(p.id)).length;
  $('build-title').textContent = isWatching() ? `Die anderen bauen (${done}/${active.length}) …` : !myPlaced ? 'Gegenstand wählen' : isMulti() ? `Warte auf die anderen (${done}/${active.length}) …` : 'Steht!';
  $('build-offers').hidden = myPlaced;
  $('reroll').hidden = myPlaced || rerolled;
}

/** Zählt jeden Anfang eines Lochs, damit nichts Verspätetes ein neu gestartetes Loch beendet */
let attempt = 0;

/** Aufschrift für das Schild am Abschlag */
const teeLabel = (i: number) => {
  const from = sourceOf(i);
  return { n: isBonusId(course.id) ? 10 : (drill?.hole ?? playoff.source(i, gameSeed)) + 1, name: COURSE[i].name, par: COURSE[i].par, best: testing ? [] : bestOf(from.course, from.hole) };
};

/** Bestwerte des laufenden Lochs: stehen oben, bis der erste Schlag fällt */
let holeBest = '';
function showHoleInfo() {
  if (!inGame || phase !== 'play') return;
  const h = COURSE[holeIndex];
  const best = myStrokes || !isPlaying(myId) ? '' : holeBest;
  $('hole-info').textContent = `${isBonusId(course.id) ? 'Geheimes Loch' : drill ? `Loch ${drill.hole + 1}` : playoff.isExtra(holeIndex) ? 'Stechen' : `${course.party ? 'Runde' : 'Loch'} ${holeIndex + 1}/${COURSE.length}`} · Par ${h.par}${best}`;
  const medals = isCampaignId(course.id) && !drill && !isWatching() && !playoff.isExtra(holeIndex);
  renderChance($('medal-chance'), medals ? medalChance(course, myRecord(), myDone ? null : myStrokes) : null);
}

function showBest(i: number) {
  const label = teeLabel(i);
  holeBest = label.best.map((b) => ` · ${b.name} ${b.strokes}`).join('');
  showHoleInfo();
  return label;
}

function beginHole(i: number) {
  attempt++;
  if (inGame && i > holeIndex) fillMissing(holeIndex);
  endReplay();
  holeShots.clear();
  phase = 'play';
  standings.hide();
  game.startBuild(null);
  document.body.classList.remove('building');
  $('build').hidden = true;
  holeIndex = i;
  const playing = isPlaying(myId);
  myDone = !playing;
  skipPause = null;
  myStrokes = 0;
  advancing = false;
  holeStartedAt = performance.now();
  liveStrokes.clear();
  ballsBy.clear();
  setSpectate(null);
  const h = COURSE[i];
  const from = sourceOf(i);
  // Fest aufgestellte Gegenstände der Bahn; im Party-Modus bleibt liegen, was die Spieler gebaut haben
  if (!course.party) items = [...(h.items ?? [])];
  game.setScenery(sceneryFor(i));
  game.loadHole(h, showBest(i));
  if (!testing) {
    const now = attempt;
    void loadRecords(from.course).then(() => attempt === now && inGame && phase === 'play' && game.relabel(showBest(i)));
  }
  if (isCampaignId(from.course) && from.theme && !playoff.isExtra(i) && !foundBalls(from.course).includes(from.hole)) {
    game.hideBall(campaignScenery(from.theme, from.hole).seed, () => {
      saveFound(from.course, from.hole);
      sfx.play('pickup');
      sfx.play('sparkle');
      toast(`Golfball gefunden: ${foundBalls(from.course).length}/${getCourse(from.course).holes.length}`, true);
      if (foundBalls(from.course).length === getCourse(from.course).holes.length) announce('Geheimes Loch offen', getCourse(normalId(from.course)).name);
      if (localSave().found === ALL_BALLS) announce('Neuer Schweif', 'Goldspur');
    }, BALL_PLACES[from.course.replace('campaign:', '')]?.[from.hole]);
  }
  if (isMulti()) game.lineUp(activePlayers().filter((p) => p.id !== myId && isPlaying(p.id)));
  game.setItems(items);
  game.setPowerups(gameSeed + i * 7919);
  gameReady = true;
  if (!drill && !testing && COURSE[i + 1]) game.preload(COURSE[i + 1], sceneryFor(i + 1));
  if (!playing) game.forceFinish();
  $('stroke-info').textContent = strokesText(0);
  $('stroke-info').hidden = !playing;
  if (playoff.isExtra(i)) toast('Stechen!');
  $('timer').hidden = !isMulti() || participants.length < 2;
  $('wait-info').hidden = true;
  renderBoard();
  updateWaiting();
}

function holeDone(strokes: number, how: 'cup' | 'max' | 'time' = 'cup') {
  if (myDone) return;
  myDone = true;
  const par = COURSE[holeIndex].par;
  if (how !== 'cup') gaveUp.add(holeIndex);
  setScore(myId, holeIndex, strokes);
  const from = sourceOf();
  // Ein Stechen zählt nur für den Sieg
  const extra = playoff.isExtra(holeIndex);
  const ranked = !testing && !extra && isRanked(from.course);
  if (!extra && isCampaignId(from.course)) {
    if (drill || course.mix) savePracticeHole(from.course, from.hole, myRecord()[holeIndex]);
    else saveCampaignHole(from.course, from.hole, myRecord(), !room);
  } else if (ranked) saveBest(from.course, from.hole, myRecord()[holeIndex]);
  else if (!testing && !extra && hasCourseRecords(course)) saveCourseBest(course, holeIndex, myRecord()[holeIndex]);
  if (ranked && how === 'cup') submitTape(from.course, from.hole, strokes, bestScores(from.course)[from.hole], game.tape.take());
  if (!testing) lifetime.hole(strokes, par, how === 'cup', game.themeId, holeMax(), ranked ? holeKey(from.course, from.hole) : undefined);
  const isRecord = how === 'cup' && !testing && !extra && beatsRecord(from.course, from.hole, strokes);
  showHoleInfo();
  room?.sendScore({ id: myId, hole: holeIndex, strokes });
  const best = game.getBestShot();
  if (best) {
    holeShots.set(myId, best);
    room?.sendShot({ id: myId, hole: holeIndex, shot: best });
  }
  toast(how === 'time' ? 'Zeit abgelaufen' : how === 'max' ? 'Zu viele Schläge' : strokes === 1 ? 'Hole in One!' : isRecord ? 'Neuer Rekord!' : scoreName(strokes - par));
  const pause = how === 'cup' ? CUP_LAP * 1000 : DONE_PAUSE;
  if (!isMulti()) {
    const round = ++attempt;
    const next = () => {
      if (!inGame || attempt !== round) return;
      if (drill) restartHole();
      else if (holeIndex + 1 < COURSE.length) advance(holeIndex + 1);
      else {
        room?.finish();
        finish();
      }
    };
    afterHole(() => {
      if (!inGame || attempt !== round) return;
      // Testfahrt aus dem Editor: ohne Wiederholung direkt zurück
      if (testing || !showReplay(myId, next)) next();
    }, pause);
    return;
  }
  // Multiplayer: warten, bis alle fertig sind, solange anderen zuschauen
  const index = holeIndex;
  afterHole(() => {
    if (!inGame || !myDone || holeIndex !== index) return;
    const next = stillPlaying()[0];
    if (next) setSpectate(next.id);
    updateWaiting();
  }, pause);
}

/** Wer hat das aktuelle Loch noch nicht beendet? */
function stillPlaying() {
  return activePlayers().filter((p) => p.id !== myId && isPlaying(p.id) && scores.get(p.id)?.[holeIndex] == null);
}

function updateWaiting() {
  if (!inGame || !myDone || !isMulti() || skipPause) return;
  const left = stillPlaying();
  const info = $('wait-info');
  info.hidden = left.length === 0;
  info.textContent = !isPlaying(myId) ? 'Du schaust zu' : left.length === 1 ? `Warte auf ${left[0].name} …` : `Warte auf ${left.length} Spieler …`;
  if (spectating && !left.some((p) => p.id === spectating)) setSpectate(left[0]?.id ?? null);
  else if (!spectating && left.length) setSpectate(left[0].id);
}

/** Schaltet dieser Browser die Runde weiter? Nicht, solange der eigene Stand veraltet sein kann */
const leads = () => !!room?.isHost && room.connected && !sync.waiting;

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

  if (leads() && !activePlayers().length) {
    // Alle Mitspieler sind gegangen, nur Zuschauer übrig
    room!.finish();
    finish();
    return;
  }
  if (leads() && !advancing) {
    const allDone = activePlayers().every((p) => !isPlaying(p.id) || scores.get(p.id)?.[holeIndex] != null);
    // Sicherheitsnetz, falls jemand hängt: kurz nach Ablauf der Zeit trotzdem weiter
    if (allDone || elapsed > holeTime() + 8) {
      advancing = true;
      const hole = holeIndex;
      const next = () => {
        if (!inGame || !room || holeIndex !== hole) return;
        if (holeIndex + 1 < COURSE.length) {
          advance(holeIndex + 1);
        } else {
          fillMissing(holeIndex);
          const tied = playoff.next(activePlayers().map((p) => p.id), totalOf, scores);
          if (tied) {
            addPlayoff(tied);
            room.nextHole(hole + 1, course.party ? items : undefined, tied);
            beginHole(hole + 1);
            return;
          }
          room.finish();
          finish();
        }
      };
      // wer als Letzter einlocht, sieht die Runde um die Fahne auch ganz
      setTimeout(() => {
        if (!inGame || !room || holeIndex !== hole) return;
        // Erst die Wiederholung des besten Schlags für alle, dann weiter
        const bestId = bestShotOwner();
        if (!bestId) return next();
        room.sendReplay(hole, bestId);
        showReplay(bestId);
        setTimeout(next, replayLength(holeShots.get(bestId)!) * 1000 + 600);
      }, allDone ? CUP_LAP * 1000 : 2000);
    }
  }
}, 250);

function buildTick() {
  const elapsed = (performance.now() - buildStartedAt) / 1000;
  const left = Math.max(0, buildTime() - elapsed);
  const t = $('timer');
  t.hidden = false;
  t.textContent = `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`;
  t.classList.toggle('urgent', left <= 10);
  // Zeit um: wer nichts platziert hat, setzt diese Runde aus
  if (!myPlaced && left <= 0) {
    myPlaced = true;
    game.startBuild(null);
    room?.sendPlace(myId, null);
    placedBy.add(myId);
    toast('Zeit um', true);
    renderBuild();
    if (!isMulti()) startRound();
  }
  if (isMulti() && leads() && !advancing) {
    const all = activePlayers().every((p) => placedBy.has(p.id));
    if (all || elapsed > buildTime() + 4) {
      advancing = true;
      setTimeout(() => {
        if (!inGame || !room || phase !== 'build') return;
        startRound();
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
    activePlayers().filter((p) => isPlaying(p.id)).map((p) => {
      const mine = p.id === myId;
      const done = mine ? myDone : scores.get(p.id)?.[holeIndex] != null;
      return { id: p.id, name: p.name, color: p.color, me: mine, left: done ? 0 : game.distanceLeft(mine ? undefined : p.id) };
    }),
    length,
    isWatching() ? null : game.nextBox,
  );
}, 100);

// ---------- Tipps ----------

setInterval(() => {
  const building = inGame && !paused && phase === 'build' && !!$('build-offers').querySelector('.active') && !myPlaced;
  const situation = game.situation;
  // eigener Ball ist fertig: keine Tipps zum Schlagen mehr
  const state = myDone && situation !== 'freecam' ? (spectating && !paused ? 'watch' : null) : situation;
  const learning = inGame && course.id === 'einstieg' && situation === 'aim' && !myDone;
  tips.update(!inGame && !practice.active ? null : building ? 'build' : state, learning ? lesson(game.rest.p, myStrokes, tips.knows('look')) : '');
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
  $('spectate-name').innerHTML = `<span class="dot" style="background:${dotBg(p.color)}"></span>${escapeHtml(p.name)}`;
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
  const played = participants.includes(myId);
  inGame = false;
  phase = 'play';
  game.startBuild(null);
  setSpectate(null);
  if (room) updatePlayers(room.players);
  publishListing();
  const mine = playoff.regular(scores.get(myId) ?? []);
  if (room && played) saveRound(room.code, myName(), mine, traps.bonus(myId));
  const totals = participants.map(rankOf);
  const rivals = participants.filter((id) => id !== myId).map(totalOf);
  // Vorsprung ohne Stechen: bei Gleichstand 0
  if (played) lifetime.round({ strokes: mine, pars: COURSE.map((h) => h.par), players: participants.length, won: rankOf(myId) <= Math.min(...totals), party: !!course.party, lead: Math.min(...rivals) - totalOf(myId) });
  show('end');
  if (course.party) void showMemory(game, course.name, built, (id) => items.some((i) => i.id === id), activePlayers());
  startCeremony(game, activePlayers(), rankOf);
  renderBoard();
  renderRewards(mine);
  rankView.end(played);
  if (played) {
    void room?.updateMe({ rank: myRank() });
    statsBy.set(myId, myStats);
    room?.sendStats(myId, myStats);
    room?.sendTrap({ id: myId, caught: traps.of(myId) });
  }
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
  $('replay-name').innerHTML = `<span class="dot" style="background:${dotBg(p.color)}"></span>${escapeHtml(p.name)}`;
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
  }, { trail: p.trail, cup: p.cup, club: p.club, tone: p.tone });
  return true;
}

function endReplay() {
  replayDone = null;
  game.stopReplay();
}

window.addEventListener('keydown', (e) => {
  if (keyOf(e) !== ' ' || paused || !(game.replaying || skipPause)) return;
  e.preventDefault();
  if (game.replaying) game.stopReplay();
  else skipPause?.();
});
$('stage').addEventListener('pointerdown', (e) => {
  if (e.button === 0 && !paused) skipPause?.();
});

// ---------- Ehrungen ----------

function renderAwards() {
  const ids = participants.length ? participants : [myId];
  const list = ids.map((id) => players.find((p) => p.id === id) ?? (id === myId ? me() : null)).filter((p): p is PlayerInfo => !!p);
  const awards = computeAwards(list, new Map([...scores].map(([id, s]) => [id, playoff.regular(s)])), statsBy, playoff.regular(COURSE));
  // Sieger zuerst: wenigste Schläge insgesamt (nur mit mehreren Spielern)
  const cards: { title: string; detail: string; winners: PlayerInfo[]; champion?: boolean }[] = [];
  if (list.length > 1) {
    const totals = list.map((p) => ({ p, t: rankOf(p.id) }));
    const min = Math.min(...totals.map((x) => x.t));
    cards.push({ title: 'Turniersieger', detail: strokesText(min) + (playoff.extra.length ? ' · Stechen' : ''), winners: totals.filter((x) => x.t === min).map((x) => x.p), champion: true });
  }
  cards.push(...awards);
  $('awards-wrap').hidden = cards.length === 0;
  $('awards').innerHTML = cards
    .map(
      (a, i) => `<div class="award${a.champion ? ' champion' : ''}" style="animation-delay:${i * 0.12}s">
        <span class="award-title">${escapeHtml(a.title)}</span>
        <span class="award-names">${a.winners.map((w) => `<span><span class="dot" style="background:${dotBg(w.color)}"></span>${escapeHtml(w.name)}</span>`).join('')}</span>
        <span class="award-detail">${escapeHtml(a.detail)}</span>
      </div>`,
    )
    .join('');
}

$('again').onclick = () => {
  const ids = room ? players.map((p) => p.id) : [myId];
  const seed = newSeed();
  roundMeta = room?.meta ?? null;
  room?.start(ids, seed);
  startGame(ids, seed);
};
$('to-menu').onclick = () => {
  if (room) {
    show('lobby');
    renderLobby();
  } else if (isCampaignId(course.id) || isBonusId(course.id)) showCampaigns();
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
  const head = `<tr><th></th>${COURSE.map((_, i) => (playoff.isExtra(i) ? '<th title="Stechen">S</th>' : `<th>${i + 1}</th>`)).join('')}${anyTrap ? '<th>Fallen</th>' : ''}<th>Gesamt</th></tr>`;
  const par = `<tr class="par"><td>Par</td>${COURSE.map((h) => `<td>${h.par}</td>`).join('')}${anyTrap ? '<td></td>' : ''}<td>${playoff.regular(COURSE).reduce((a, h) => a + h.par, 0)}</td></tr>`;
  const rows = (participants.length ? players.filter((p) => participants.includes(p.id)) : players)
    .map((p) => {
      const s = scores.get(p.id) ?? [];
      return { p, s, total: totalOf(p.id), rank: rankOf(p.id), trap: traps.bonus(p.id), done: playoff.regular(s).filter((x) => x != null).length };
    })
    .sort((a, b) => b.done - a.done || a.rank - b.rank)
    .map(
      ({ p, s, total, trap }) =>
        `<tr${p.id === myId ? ' class="me"' : ''}><td><span class="dot" style="background:${dotBg(p.color)}"></span>${escapeHtml(p.name)}</td>${COURSE.map(
          (h, i) => `<td>${s[i] != null ? scoreCell(s[i], h.par) : i === holeIndex && inGame && isPlaying(p.id) ? '·' : ''}</td>`,
        ).join('')}${anyTrap ? `<td>${trap ? `−${trap}` : ''}</td>` : ''}<td><b>${total}</b></td></tr>`,
    )
    .join('');
  const html = `<table>${head}${par}${rows}</table>`;
  $('board').innerHTML = html;
  $('end-board').innerHTML = html;
  if (phase === 'build') standings.update(activePlayers(), currentTotals());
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
  backButton.update();
  $('pause-title').textContent = COURSE[holeIndex]?.name ?? 'Pause';
  $('restart-hole').hidden = !canRestart();
  $('leave-game').textContent = testing ? 'Zum Editor' : drill ? 'Anderes Loch' : room ? 'Lobby verlassen' : 'Hauptmenü';
}

$('menu-btn').onclick = () => (practice.active ? $('practice-back').click() : setPaused(true));
$('resume').onclick = () => setPaused(false);
// Einstellungen legen sich über Startseite oder Pausenmenü und führen dorthin zurück
for (const [button, below] of [['open-settings', 'home'], ['pause-settings', 'pause']]) {
  $(button).onclick = () => {
    $(below).classList.add('hidden');
    settings.open(() => {
      $(below).classList.remove('hidden');
      backButton.update();
    });
    backButton.update();
  };
}
$('open-news').onclick = () => {
  if (inGame) return;
  settings.close();
  show('updates');
};
$('leave-game').onclick = () => {
  endReplay();
  if (testing) {
    backToEditor();
    return;
  }
  const campaign = !room && (isCampaignId(course.id) || isBonusId(course.id));
  const practiced = drill && course.id;
  drill = null;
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
  if (e.key === 'Escape' && practice.active) {
    if (!game.cancelCharge()) $('practice-back').click();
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
  if (keyOf(e) === 'g' && inGame && !paused && game.situation === 'aim') tips.learn('read');
  if (keyOf(e) === 'tab' && inGame && !paused) {
    e.preventDefault();
    tips.learn('board');
    $('board').classList.toggle('hidden');
  }
});

announceNews(!!nameInput.value.trim(), () => show('updates'));

// Einladungslink geöffnet? Erst hier am Ende, weil joinRoom sofort eine Seite zeigen kann
const params = new URLSearchParams(location.search);
const linkCode = params.get('room')?.toUpperCase();
if (isRoomCode(linkCode) && onlineAvailable) {
  codeInput.value = linkCode;
  // ohne Namen öffnet sich erst „Mein Ball“, danach geht es direkt in die Lobby
  joinRoom(linkCode);
}

// Link auf eine geteilte Strecke (?course=<id>)
const linkCourse = params.get('course');
// Einladung zum gemeinsamen Bauen (?build=<code>)
const linkBuild = params.get('build');
if (!isRoomCode(linkCode) || !onlineAvailable) {
  if (linkBuild && /^[a-z0-9]{12}$/.test(linkBuild) && onlineAvailable) {
    backButton.setUrl(location.pathname);
    joinBuild(linkBuild);
  } else if (linkCourse && /^[0-9a-f-]{36}$/i.test(linkCourse)) {
    show('courses');
    courseBrowser.show(linkCourse);
    backButton.setUrl(location.pathname);
  } else show('home');
}

// Entwickler-Hilfe: ?debug in der URL → in der Konsole cp.loadHole(2) usw.
if (params.has('debug')) Object.assign(window, { cp: {
      loadHole: beginHole,
      THEMES,
      pickScenery,
      campaignScenery,
      BALL_PLACES,
      festival: forceFestival,
      courseIds: [...Object.keys(COURSES).filter((id) => !COURSES[id].mix), ...CAMPAIGNS.map((c) => c.id)],
      getCourse,
      music,
      sfx,
      game,
      editor,
      holeDone,
      replay: showReplay,
      stat: addStat,
      finish,
      online: () => ({ players, scores: Object.fromEntries(scores), host: room?.isHost, connected: room?.connected, meta: room?.meta, waiting: sync.waiting, inGame, practice: practice.active, liveStrokes: Object.fromEntries(liveStrokes) }),
      state: () => ({ holeIndex, myDone, spectating, participants, phase, items: items.length }),
      place: (type: ItemType, pos: [number, number, number]) => {
        pickItem(type);
        const b = (game as unknown as { build: { onPlace: (p: unknown) => void } }).build;
        game.startBuild(null);
        b.onPlace({ pos, normal: [0, 1, 0], yaw: 0 });
      },
    } });
