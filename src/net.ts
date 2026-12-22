import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { PlacedItem } from './course/types';
import type { ShotRecord } from './game';
import type { TrapMsg } from './traps';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const onlineAvailable = supabase !== null;

export interface LobbyMeta {
  name: string;
  /** Modus/Kurs-ID, siehe src/course/index.ts */
  mode: string;
  isPublic: boolean;
  maxPlayers: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  joinedAt: number;
  /** Ball-Design, siehe src/skins.ts */
  skin?: string;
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
  onUsed?: (id: string) => void;
  /** Ein anderer Spieler hat meinen Ball angestoßen */
  onHit?: (target: string, dv: [number, number, number]) => void;
  onFinish: () => void;
  onBall: (s: BallState) => void;
  onScore: (s: ScoreMsg) => void;
  /** Bester Schlag eines Spielers im Loch (für die Wiederholung) */
  onShot?: (s: ShotMsg) => void;
  /** Host startet die Wiederholung des besten Schlags */
  onReplay?: (hole: number, id: string) => void;
  onStats?: (id: string, stats: Stats) => void;
  /** Ein Spieler wurde vom Gegenstand eines anderen von der Bahn geworfen */
  onTrap?: (m: TrapMsg) => void;
};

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
        for (const metas of Object.values(state)) {
          const m = metas[0];
          if (m) list.push({ id: m.id, name: m.name, color: m.color, skin: m.skin, account: m.account, joinedAt: m.joinedAt, lobby: m.lobby });
        }
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        this.players = list;
        this.h.onPlayers(list);
      })
      .on('broadcast', { event: 'start' }, ({ payload }) => this.h.onStart(payload.participants ?? [], payload.seed))
      .on('broadcast', { event: 'hole' }, ({ payload }) => this.h.onHole(payload.index, payload.items))
      .on('broadcast', { event: 'build' }, ({ payload }) => this.h.onBuild(payload.round))
      .on('broadcast', { event: 'place' }, ({ payload }) => this.h.onPlace(payload.owner, payload.item ?? null))
      .on('broadcast', { event: 'used' }, ({ payload }) => this.h.onUsed?.(payload.id))
      .on('broadcast', { event: 'hit' }, ({ payload }) => this.h.onHit?.(payload.target, payload.dv))
      .on('broadcast', { event: 'finish' }, () => this.h.onFinish())
      .on('broadcast', { event: 'ball' }, ({ payload }) => this.h.onBall(payload as BallState))
      .on('broadcast', { event: 'score' }, ({ payload }) => this.h.onScore(payload as ScoreMsg))
      .on('broadcast', { event: 'shot' }, ({ payload }) => this.h.onShot?.(payload as ShotMsg))
      .on('broadcast', { event: 'replay' }, ({ payload }) => this.h.onReplay?.(payload.hole, payload.id))
      .on('broadcast', { event: 'stats' }, ({ payload }) => this.h.onStats?.(payload.id, payload.stats ?? {}))
      .on('broadcast', { event: 'trap' }, ({ payload }) => this.h.onTrap?.(payload as TrapMsg));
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

  sendUsed(id: string) {
    this.channel.send({ type: 'broadcast', event: 'used', payload: { id } });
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
        const m = metas[0];
        if (m && m.code) byCode.set(m.code, { code: m.code, name: m.name, mode: m.mode, host: m.host, players: m.players, maxPlayers: m.maxPlayers, isPublic: true, inGame: m.inGame });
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
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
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
