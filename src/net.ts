import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const onlineAvailable = supabase !== null;

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  joinedAt: number;
}

export interface BallState {
  id: string;
  hole: number;
  p: [number, number, number];
}

export interface ScoreMsg {
  id: string;
  hole: number;
  strokes: number;
}

type Handlers = {
  onPlayers: (players: PlayerInfo[]) => void;
  onStart: () => void;
  onBall: (s: BallState) => void;
  onScore: (s: ScoreMsg) => void;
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
          if (m) list.push({ id: m.id, name: m.name, color: m.color, joinedAt: m.joinedAt });
        }
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        this.players = list;
        this.h.onPlayers(list);
      })
      .on('broadcast', { event: 'start' }, () => this.h.onStart())
      .on('broadcast', { event: 'ball' }, ({ payload }) => this.h.onBall(payload as BallState))
      .on('broadcast', { event: 'score' }, ({ payload }) => this.h.onScore(payload as ScoreMsg));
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

  start() {
    this.channel.send({ type: 'broadcast', event: 'start', payload: {} });
  }

  sendBall(s: BallState) {
    this.channel.send({ type: 'broadcast', event: 'ball', payload: s });
  }

  sendScore(s: ScoreMsg) {
    this.channel.send({ type: 'broadcast', event: 'score', payload: s });
  }

  leave() {
    this.channel.unsubscribe();
  }
}

export function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Speichert das Endergebnis einer Runde (optional, nur wenn Supabase konfiguriert ist). */
export async function saveRound(roomCode: string, playerName: string, strokes: number[]) {
  if (!supabase) return;
  const { error } = await supabase.from('rounds').insert({
    room_code: roomCode,
    player_name: playerName,
    strokes,
    total: strokes.reduce((a, b) => a + b, 0),
  });
  if (error) console.warn('Runde konnte nicht gespeichert werden:', error.message);
}
