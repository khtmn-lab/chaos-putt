import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { ItemType, PlacedItem } from './course/types';
import type { Hold } from './holds';
import type { ShotRecord } from './game';
import type { HelloMsg, StateMsg } from './online/snapshot';
import type { TrapMsg } from './traps';
import * as check from './validate';
import { countMessage } from './watch/usage';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // Es gibt keine Anmelde-Links. Sonst könnte ein fremder Link (#access_token=...) jemanden heimlich in einen anderen Account einloggen.
        auth: { detectSessionInUrl: false },
        // Eine tote Verbindung (WLAN weg) fällt nach höchstens zwei Abständen auf, danach verbindet die Bibliothek neu
        realtime: { heartbeatIntervalMs: 5000 },
      })
    : null;
export const onlineAvailable = supabase !== null;

/** Antwortzeit des Servers in ms */
let ping = 0;
supabase?.realtime.onHeartbeat((status, latency) => {
  if (status === 'ok' && latency !== undefined) ping = latency;
});
export const serverPing = () => ping;

export interface LobbyMeta {
  name: string;
  /** Modus/Kurs-ID, siehe src/course/index.ts */
  mode: string;
  isPublic: boolean;
  maxPlayers: number;
  /** Zeitlimit pro Loch in Sekunden, fehlt = wie im Kurs */
  time?: number;
  /** Höchstzahl der Schläge, fehlt = wie im Kurs */
  strokes?: number;
  /** Zählt mit jeder Änderung hoch, die höchste gilt */
  rev?: number;
  /** Kennungen (Spieler und Account) entfernter Mitspieler */
  kicked?: string[];
  /** Rundenzahl im Chaos-Modus */
  rounds?: number;
  /** Bauzeit im Chaos-Modus in Sekunden, fehlt = normal */
  build?: number;
  /** Gegenstände, die der Host abgewählt hat */
  off?: ItemType[];
  /** Bälle stoßen nicht zusammen */
  noBump?: boolean;
  /** Wem die Leitung übergeben wurde. Fehlt er oder ist er weg, leitet, wer am längsten da ist */
  host?: string;
}

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  joinedAt: number;
  /** Ball-Design, siehe src/skins.ts */
  skin?: string;
  /** Schweif und Einloch-Effekt, siehe src/ball-effects.ts */
  trail?: string;
  cup?: string;
  /** Titel und Rahmen des Namensschilds, siehe src/profile/nameplate.ts */
  title?: string;
  tag?: string;
  /** Spielerrang 0 bis 9 */
  rank?: number;
  /** Schläger, siehe src/clubs.ts */
  club?: string;
  /** Einloch-Ton, siehe src/cup-sounds.ts */
  tone?: string;
  /** Id des Accounts, fehlt bei Gästen */
  account?: string;
  /** Wann diese Angaben gesendet wurden */
  at?: number;
  /** Bereit für die nächste Runde */
  ready?: boolean;
  /** Fassung des Spiels, siehe src/online/version.ts */
  build?: number;
  /** Nur beim Host gesetzt: Einstellungen der Lobby */
  lobby?: LobbyMeta;
}

/** Eintrag in der Liste öffentlicher Spiele */
export interface LobbyListing extends LobbyMeta {
  code: string;
  host: string;
  players: number;
  inGame: boolean;
}

export interface BallState {
  id: string;
  hole: number;
  p: [number, number, number];
  strokes: number;
  /** Uhr des Absenders in ms, für gleichmäßiges Abspielen */
  t?: number;
}

/** Zielen eines Spielers, damit Zuschauer mitfiebern können. power -1 = gerade geschlagen */
export interface AimMsg {
  id: string;
  hole: number;
  yaw: number;
  power: number;
}

export interface ShotMsg {
  id: string;
  hole: number;
  shot: ShotRecord;
}

/** Zähler eines Spielers für die Ehrungen am Ende */
export type Stats = Partial<Record<string, number>>;

export interface ScoreMsg {
  id: string;
  hole: number;
  strokes: number;
}

type Handlers = {
  onPlayers: (players: PlayerInfo[]) => void;
  onStart: (participants: string[], seed?: number, meta?: LobbyMeta) => void;
  /** tied = Stechen: nur diese Spieler spielen das Loch */
  onHole: (index: number, items?: PlacedItem[], tied?: string[]) => void;
  onBuild: (round: number) => void;
  onPlace: (owner: string, item: PlacedItem | null) => void;
  /** Wo ein Mitspieler seinen Gegenstand gerade hinhält, null = nichts in der Hand */
  onHold?: (owner: string, hold: Hold | null) => void;
  /** Einmal-Gegenstand (Mine) wurde ausgelöst und verschwindet */
  onUsed?: (m: { id: string; by?: string }) => void;
  onWorn?: (id: string) => void;
  /** Ein anderer Spieler hat meinen Ball angestoßen */
  onHit?: (target: string, dv: [number, number, number]) => void;
  onFinish: () => void;
  onBall: (s: BallState) => void;
  onAim?: (a: AimMsg) => void;
  onScore: (s: ScoreMsg) => void;
  /** Bester Schlag eines Spielers im Loch (für die Wiederholung) */
  onShot?: (s: ShotMsg) => void;
  /** Host startet die Wiederholung des besten Schlags */
  onReplay?: (hole: number, id: string) => void;
  onStats?: (id: string, stats: Stats) => void;
  /** Ein Spieler wurde vom Gegenstand eines anderen von der Bahn geworfen */
  onTrap?: (m: TrapMsg) => void;
  /** Verbindung steht (auch nach einer Unterbrechung wieder) */
  onLink?: () => void;
  onHello?: (m: HelloMsg) => void;
  onState?: (m: StateMsg) => void;
  onPulse?: (id: string, ping: number) => void;
  /** Jemand ist absichtlich gegangen */
  onBye?: (id: string) => void;
  /** Der Host hat mich entfernt */
  onKicked?: () => void;
};

/** Der Host steht immer vorn, danach geht es nach der Reihenfolge des Beitritts */
export function hostFirst(players: PlayerInfo[], host: string | undefined): PlayerInfo[] {
  return [...players].sort((a, b) => Number(b.id === host) - Number(a.id === host) || a.joinedAt - b.joinedAt);
}

/** So viele Einträge werden höchstens beachtet, falls jemand einen Kanal flutet */
const MAX_PRESENT = 24;
const MAX_LISTINGS = 50;

/** Ein Raum = ein Supabase-Realtime-Kanal mit Presence (wer ist da) und Broadcast (Bälle, Punkte). */
export class Room {
  private channel: RealtimeChannel;
  /** Wer laut Server gerade da ist, der erste ist Host */
  players: PlayerInfo[] = [];
  /** false während einer Unterbrechung */
  connected = false;
  /** Vom Host entfernt */
  kicked = false;
  /** Neueste bekannte Einstellungen, auch wenn der Host gerade weg ist */
  private lobby?: LobbyMeta;

  constructor(
    public code: string,
    public me: PlayerInfo,
    private h: Handlers,
  ) {
    if (!supabase) throw new Error('Supabase ist nicht konfiguriert');
    this.channel = supabase.channel(`room-${code}`, {
      config: { broadcast: { self: false }, presence: { key: me.id } },
    });
    this.channel
      .on('presence', { event: 'sync' }, () => {
        countMessage();
        const state = this.channel.presenceState<PlayerInfo>();
        const list: PlayerInfo[] = [];
        for (const [key, metas] of Object.entries(state)) {
          // Nach einer Unterbrechung steht kurz noch der alte Eintrag daneben
          const p = metas.map((m) => check.playerInfo(m, key)).reduce((a, b) => (!a || (b && b.at! >= a.at!) ? b : a), null);
          if (p) list.push(p);
        }
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        for (const p of list) this.learn(p.lobby);
        const kicked = this.lobby?.kicked ?? [];
        const isKicked = (p: PlayerInfo) => kicked.includes(p.id) || (!!p.account && kicked.includes(p.account));
        if (isKicked(this.me)) {
          this.kicked = true;
          this.h.onKicked?.();
          return;
        }
        for (let i = list.length - 1; i >= 0; i--) if (isKicked(list[i])) list.splice(i, 1);
        const mine = list.find((p) => p.id === me.id);
        list.length = Math.min(list.length, MAX_PRESENT);
        if (mine && !list.includes(mine)) list.push(mine);
        this.players = hostFirst(list, this.lobby?.host);
        this.h.onPlayers(this.players);
      })
      .on('broadcast', { event: 'start' }, this.on(check.startMsg, (m) => this.h.onStart(m.participants, m.seed, m.meta)))
      .on('broadcast', { event: 'hole' }, this.on(check.holeMsg, (m) => this.h.onHole(m.index, m.items, m.tied)))
      .on('broadcast', { event: 'build' }, this.on(check.buildMsg, (round) => this.h.onBuild(round)))
      .on('broadcast', { event: 'place' }, this.on(check.placeMsg, (m) => this.isOther(m.owner) && this.h.onPlace(m.owner, m.item)))
      .on('broadcast', { event: 'hold' }, this.on(check.holdMsg, (m) => this.isOther(m.owner) && this.h.onHold?.(m.owner, m.hold)))
      .on('broadcast', { event: 'worn' }, this.on(check.wornMsg, (id) => this.h.onWorn?.(id)))
      .on('broadcast', { event: 'used' }, this.on(check.usedMsg, (m) => this.h.onUsed?.(m)))
      .on('broadcast', { event: 'hit' }, this.on(check.hitMsg, (m) => this.h.onHit?.(m.target, m.dv)))
      .on('broadcast', { event: 'finish' }, () => this.h.onFinish())
      .on('broadcast', { event: 'ball' }, this.on(check.ballMsg, (m) => this.isOther(m.id) && this.h.onBall(m)))
      .on('broadcast', { event: 'aim' }, this.on(check.aimMsg, (m) => this.isOther(m.id) && this.h.onAim?.(m)))
      .on('broadcast', { event: 'score' }, this.on(check.scoreMsg, (m) => this.isOther(m.id) && this.h.onScore(m)))
      .on('broadcast', { event: 'shot' }, this.on(check.shotMsg, (m) => this.isOther(m.id) && this.h.onShot?.(m)))
      .on('broadcast', { event: 'replay' }, this.on(check.replayMsg, (m) => this.h.onReplay?.(m.hole, m.id)))
      .on('broadcast', { event: 'stats' }, this.on(check.statsMsg, (m) => this.isOther(m.id) && this.h.onStats?.(m.id, m.stats)))
      .on('broadcast', { event: 'trap' }, this.on(check.trapMsg, (m) => this.isOther(m.id) && this.h.onTrap?.(m)))
      .on('broadcast', { event: 'hello' }, this.on(check.helloMsg, (m) => this.isOther(m.id) && this.h.onHello?.(m)))
      .on('broadcast', { event: 'state' }, this.on(check.stateMsg, (m) => this.h.onState?.(m)))
      .on('broadcast', { event: 'pulse' }, this.on(check.pulseMsg, (m) => this.isOther(m.id) && this.h.onPulse?.(m.id, m.ping)))
      .on('broadcast', { event: 'bye' }, this.on(check.byeMsg, (id) => this.isOther(id) && this.h.onBye?.(id)));
  }

  private learn(meta: LobbyMeta | undefined) {
    if (meta && (!this.lobby || (meta.rev ?? 0) > (this.lobby.rev ?? 0))) this.lobby = meta;
  }

  /** Nachricht erst prüfen, dann weitergeben; ungültige fallen weg */
  private on<T>(parse: (v: unknown) => T | null, handle: (m: T) => void) {
    return ({ payload }: { payload?: unknown }) => {
      countMessage();
      const m = parse(payload);
      if (m !== null) handle(m);
    };
  }

  /** Über den eigenen Ball und die eigenen Punkte entscheidet nur dieser Browser, und wer nicht im Raum ist, zählt nicht */
  private isOther(id: string) {
    return id !== this.me.id && this.players.some((p) => p.id === id);
  }

  /** Meldet sich nach jeder Unterbrechung von selbst wieder an */
  join(): Promise<void> {
    this.learn(this.me.lobby);
    return new Promise((resolve, reject) => {
      this.channel.subscribe(async (status) => {
        this.connected = status === 'SUBSCRIBED';
        if (this.connected) {
          await this.track();
          this.h.onLink?.();
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          reject(new Error('Keine Verbindung'));
        }
      });
    });
  }

  private async track() {
    // Ohne Verbindung nicht nötig: beim Wiederverbinden wird immer neu angemeldet
    if (this.connected) await this.channel.track({ ...this.me, at: Date.now() });
  }

  get isHost(): boolean {
    return this.players.length > 0 && this.players[0].id === this.me.id;
  }

  /** Lobby-Einstellungen in der neuesten bekannten Fassung */
  get meta(): LobbyMeta | undefined {
    return this.lobby;
  }

  /** Muss der Host die Einstellungen (neu) veröffentlichen? */
  get metaStale(): boolean {
    return this.isHost && !!this.lobby && this.me.lobby?.rev !== this.lobby.rev;
  }

  /** Als Host die Einstellungen übernehmen oder ändern und veröffentlichen */
  async claimMeta(meta: LobbyMeta) {
    this.lobby = { ...meta, rev: (this.lobby?.rev ?? 0) + 1 };
    this.me = { ...this.me, lobby: this.lobby };
    this.players = hostFirst(this.players, this.lobby.host);
    await this.track();
  }

  /** Während einer Unterbrechung geht nichts raus; danach gleicht src/online/snapshot.ts alles ab */
  private send(event: string, payload: object) {
    if (!this.connected) return;
    countMessage();
    void this.channel.send({ type: 'broadcast', event, payload });
  }

  start(participants: string[], seed: number) {
    this.send('start', { participants, seed, meta: this.meta });
  }

  nextHole(index: number, items?: PlacedItem[], tied?: string[]) {
    this.send('hole', { index, items, tied });
  }

  startBuild(round: number) {
    this.send('build', { round });
  }

  /** Mein Ball hat einen Gegenstand getroffen */
  sendWorn(id: string) {
    this.send('worn', { id });
  }

  sendUsed(id: string, by: string) {
    this.send('used', { id, by });
  }

  sendHit(target: string, dv: [number, number, number]) {
    this.send('hit', { target, dv });
  }

  sendPlace(owner: string, item: PlacedItem | null) {
    this.send('place', { owner, item });
  }

  sendHold(owner: string, hold: Hold | null) {
    this.send('hold', { owner, hold });
  }

  finish() {
    this.send('finish', {});
  }

  sendBall(s: BallState) {
    this.send('ball', { ...s, t: Date.now() });
  }

  sendAim(a: AimMsg) {
    this.send('aim', a);
  }

  sendScore(s: ScoreMsg) {
    this.send('score', s);
  }

  sendShot(s: ShotMsg) {
    this.send('shot', s);
  }

  sendReplay(hole: number, id: string) {
    this.send('replay', { hole, id });
  }

  sendTrap(m: TrapMsg) {
    this.send('trap', m);
  }

  sendStats(id: string, stats: Stats) {
    this.send('stats', { id, stats });
  }

  sendHello(m: HelloMsg) {
    this.send('hello', m);
  }

  sendState(m: StateMsg) {
    this.send('state', m);
  }

  sendPulse() {
    this.send('pulse', { id: this.me.id, ping: Math.round(ping) });
  }

  /** Eigene Daten (z.B. neues Ball-Design) in der Lobby aktualisieren */
  async updateMe(patch: Partial<PlayerInfo>) {
    this.me = { ...this.me, ...patch };
    await this.track();
  }

  leave() {
    this.send('bye', { id: this.me.id });
    this.connected = false;
    void this.channel.unsubscribe();
  }
}

/**
 * Verzeichnis öffentlicher Lobbys: ein gemeinsamer Presence-Kanal,
 * in dem jeder Host einer öffentlichen Lobby seinen Eintrag hält.
 */
export class Directory {
  private channel: RealtimeChannel;
  private ready: Promise<void>;
  private current: LobbyListing | null = null;
  listings: LobbyListing[] = [];
  onChange: (list: LobbyListing[]) => void = () => {};

  constructor() {
    if (!supabase) throw new Error('Supabase ist nicht konfiguriert');
    this.channel = supabase.channel('lobby-directory', {
      config: { presence: { key: crypto.randomUUID() } },
    });
    this.channel.on('presence', { event: 'sync' }, () => {
      const state = this.channel.presenceState<LobbyListing>();
      const byCode = new Map<string, LobbyListing>();
      for (const metas of Object.values(state)) {
        const l = check.lobbyListing(metas[0]);
        if (l && byCode.size < MAX_LISTINGS) byCode.set(l.code, l);
      }
      this.listings = [...byCode.values()].sort((a, b) => Number(a.inGame) - Number(b.inGame) || b.players - a.players);
      this.onChange(this.listings);
    });
    this.ready = new Promise((resolve) => {
      this.channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        resolve();
        // Nach einer Unterbrechung den eigenen Eintrag wieder aushängen
        if (this.current) void this.channel.track(this.current);
      });
    });
  }

  /** Eigene Lobby eintragen/aktualisieren oder mit null austragen */
  async publish(listing: LobbyListing | null) {
    await this.ready;
    const same = JSON.stringify(listing) === JSON.stringify(this.current);
    if (same) return;
    this.current = listing;
    if (listing) await this.channel.track(listing);
    else await this.channel.untrack();
  }
}

let directory: Directory | null = null;
export function getDirectory(): Directory | null {
  if (!supabase) return null;
  directory ??= new Directory();
  return directory;
}

export function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // 32 Zeichen, darum trifft jedes Byte jedes Zeichen gleich oft
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => chars[b % chars.length]).join('');
}

/** Verbrauch melden, siehe src/watch/usage.ts */
export async function sendUsage(n: number): Promise<boolean> {
  return !!supabase && !(await supabase.rpc('count_messages', { p_count: n })).error;
}

/** Speichert das Endergebnis einer Runde, bonus = abgezogene Fallen-Punkte (optional, nur wenn Supabase konfiguriert ist). */
export async function saveRound(roomCode: string, playerName: string, strokes: number[], bonus = 0) {
  if (!supabase) return;
  const { error } = await supabase.from('rounds').insert({
    room_code: roomCode,
    player_name: playerName,
    strokes,
    total: strokes.reduce((a, b) => a + b, 0) - bonus,
  });
  if (error) console.warn('Runde konnte nicht gespeichert werden:', error.message);
}
