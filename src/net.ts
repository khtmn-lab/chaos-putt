import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { PlacedItem } from './course/types';
import type { ShotRecord } from './game';
import type { TrapMsg } from './traps';
import * as check from './validate';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // Es gibt keine Anmelde-Links. Sonst könnte ein fremder Link (#access_token=...) jemanden heimlich in einen anderen Account einloggen.
        auth: { detectSessionInUrl: false },
      })
    : null;
export const onlineAvailable = supabase !== null;

export interface LobbyMeta {
  name: string;
  /** Modus/Kurs-ID, siehe src/course/index.ts */
  mode: string;
  isPublic: boolean;
  maxPlayers: number;
  /** Rundenzahl im Chaos-Modus */
  rounds?: number;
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
  /** Id des Accounts, fehlt bei Gästen */
  account?: string;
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
  onStart: (participants: string[], seed?: number) => void;
  onHole: (index: number, items?: PlacedItem[]) => void;
  onBuild: (round: number) => void;
  onPlace: (owner: string, item: PlacedItem | null) => void;
  /** Einmal-Gegenstand (Mine) wurde ausgelöst und verschwindet */
  onUsed?: (m: { id: string; by?: string }) => void;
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
};

/** So viele Einträge werden höchstens beachtet, falls jemand einen Kanal flutet */
const MAX_PRESENT = 24;
const MAX_LISTINGS = 50;

/** Ein Raum = ein Supabase-Realtime-Kanal mit Presence (wer ist da) und Broadcast (Bälle, Punkte). */
export class Room {
  private channel: RealtimeChannel;
  players: PlayerInfo[] = [];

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
        const state = this.channel.presenceState<PlayerInfo>();
        const list: PlayerInfo[] = [];
        for (const [key, metas] of Object.entries(state)) {
          const p = check.playerInfo(metas[0], key);
          if (p) list.push(p);
        }
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        const mine = list.find((p) => p.id === me.id);
        list.length = Math.min(list.length, MAX_PRESENT);
        if (mine && !list.includes(mine)) list.push(mine);
        this.players = list;
        this.h.onPlayers(list);
      })
      .on('broadcast', { event: 'start' }, this.on(check.startMsg, (m) => this.h.onStart(m.participants, m.seed)))
      .on('broadcast', { event: 'hole' }, this.on(check.holeMsg, (m) => this.h.onHole(m.index, m.items)))
      .on('broadcast', { event: 'build' }, this.on(check.buildMsg, (round) => this.h.onBuild(round)))
      .on('broadcast', { event: 'place' }, this.on(check.placeMsg, (m) => this.isOther(m.owner) && this.h.onPlace(m.owner, m.item)))
      .on('broadcast', { event: 'used' }, this.on(check.usedMsg, (m) => this.h.onUsed?.(m)))
      .on('broadcast', { event: 'hit' }, this.on(check.hitMsg, (m) => this.h.onHit?.(m.target, m.dv)))
      .on('broadcast', { event: 'finish' }, () => this.h.onFinish())
      .on('broadcast', { event: 'ball' }, this.on(check.ballMsg, (m) => this.isOther(m.id) && this.h.onBall(m)))
      .on('broadcast', { event: 'aim' }, this.on(check.aimMsg, (m) => this.isOther(m.id) && this.h.onAim?.(m)))
      .on('broadcast', { event: 'score' }, this.on(check.scoreMsg, (m) => this.isOther(m.id) && this.h.onScore(m)))
      .on('broadcast', { event: 'shot' }, this.on(check.shotMsg, (m) => this.isOther(m.id) && this.h.onShot?.(m)))
      .on('broadcast', { event: 'replay' }, this.on(check.replayMsg, (m) => this.h.onReplay?.(m.hole, m.id)))
      .on('broadcast', { event: 'stats' }, this.on(check.statsMsg, (m) => this.isOther(m.id) && this.h.onStats?.(m.id, m.stats)))
      .on('broadcast', { event: 'trap' }, this.on(check.trapMsg, (m) => this.isOther(m.id) && this.h.onTrap?.(m)));
  }

  /** Nachricht erst prüfen, dann weitergeben; ungültige fallen weg */
  private on<T>(parse: (v: unknown) => T | null, handle: (m: T) => void) {
    return ({ payload }: { payload?: unknown }) => {
      const m = parse(payload);
      if (m !== null) handle(m);
    };
  }

  /** Über den eigenen Ball und die eigenen Punkte entscheidet nur dieser Browser, und wer nicht im Raum ist, zählt nicht */
  private isOther(id: string) {
    return id !== this.me.id && this.players.some((p) => p.id === id);
  }

  join(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await this.channel.track(this.me);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          reject(new Error(`Verbindung fehlgeschlagen (${status})`));
        }
      });
    });
  }

  get isHost(): boolean {
    return this.players.length > 0 && this.players[0].id === this.me.id;
  }

  /** Lobby-Einstellungen, wie sie der aktuelle Host veröffentlicht hat */
  get meta(): LobbyMeta | undefined {
    return this.players.find((p) => p.lobby)?.lobby ?? this.me.lobby;
  }

  /** Als neuer Host die Einstellungen übernehmen und veröffentlichen */
  async claimMeta(meta: LobbyMeta) {
    this.me = { ...this.me, lobby: meta };
    await this.channel.track(this.me);
  }

  start(participants: string[], seed: number) {
    this.channel.send({ type: 'broadcast', event: 'start', payload: { participants, seed } });
  }

  nextHole(index: number, items?: PlacedItem[]) {
    this.channel.send({ type: 'broadcast', event: 'hole', payload: { index, items } });
  }

  startBuild(round: number) {
    this.channel.send({ type: 'broadcast', event: 'build', payload: { round } });
  }

  sendUsed(id: string, by: string) {
    this.channel.send({ type: 'broadcast', event: 'used', payload: { id, by } });
  }

  sendHit(target: string, dv: [number, number, number]) {
    this.channel.send({ type: 'broadcast', event: 'hit', payload: { target, dv } });
  }

  sendPlace(owner: string, item: PlacedItem | null) {
    this.channel.send({ type: 'broadcast', event: 'place', payload: { owner, item } });
  }

  finish() {
    this.channel.send({ type: 'broadcast', event: 'finish', payload: {} });
  }

  sendBall(s: BallState) {
    this.channel.send({ type: 'broadcast', event: 'ball', payload: s });
  }

  sendAim(a: AimMsg) {
    this.channel.send({ type: 'broadcast', event: 'aim', payload: a });
  }

  sendScore(s: ScoreMsg) {
    this.channel.send({ type: 'broadcast', event: 'score', payload: s });
  }

  sendShot(s: ShotMsg) {
    this.channel.send({ type: 'broadcast', event: 'shot', payload: s });
  }

  sendReplay(hole: number, id: string) {
    this.channel.send({ type: 'broadcast', event: 'replay', payload: { hole, id } });
  }

  sendTrap(m: TrapMsg) {
    this.channel.send({ type: 'broadcast', event: 'trap', payload: m });
  }

  sendStats(id: string, stats: Stats) {
    this.channel.send({ type: 'broadcast', event: 'stats', payload: { id, stats } });
  }

  /** Eigene Daten (z.B. neues Ball-Design) in der Lobby aktualisieren */
  async updateMe(patch: Partial<PlayerInfo>) {
    this.me = { ...this.me, ...patch };
    await this.channel.track(this.me);
  }

  leave() {
    this.channel.unsubscribe();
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
        if (status === 'SUBSCRIBED') resolve();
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
