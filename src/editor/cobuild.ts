// Gemeinsam bauen: mehrere Browser an derselben Strecke. Wem die Strecke gehört, der hat den gültigen Stand
// (Besitzer). Die anderen schicken ihre Änderungen dorthin und bekommen den neuen Stand zurück; was inzwischen
// jemand anders geändert hat, wird zusammengeführt (merge.ts). Gespeichert wird nur beim Besitzer.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../net';
import * as check from '../validate';
import { sanitizeDoc, type CourseDoc, type EdHole } from './format';
import { merge3, same } from './merge';
import { countMessage } from '../watch/usage';

export const MAX_BUILDERS = 4;
/** So viele frühere Stände merkt sich der Besitzer, um verspätete Änderungen einzuordnen */
const HISTORY = 40;
/** Ohne Antwort nach dieser Zeit wird der ganze Stand neu angefragt */
const PATIENCE_MS = 3000;
const PULSE_MS = 4000;
const CURSOR_MS = 110;

export interface Builder {
  id: string;
  name: string;
  color: string;
  owner: boolean;
  joinedAt: number;
  /** Bahn, an der gerade gebaut wird */
  hole: number;
}

/** Unterschied zwischen zwei Ständen: nur geänderte Bahnen */
export interface DocChange {
  meta?: Omit<CourseDoc, 'holes'>;
  count: number;
  holes: [index: number, hole: EdHole][];
}

export interface EditMsg { from: string; seq: number; run: string; rev: number; change: DocChange }
export interface DocMsg { run: string; rev: number; by: string; seq: number; change: DocChange }
export interface FullMsg { to: string; run: string; rev: number; ack: number; doc: CourseDoc }
export interface CursorMsg { id: string; hole: number; p: [number, number, number] }

export interface CoHooks {
  /** Strecke, wie sie gerade im Editor steht */
  read: () => CourseDoc;
  /** Neuen Stand übernehmen */
  adopt: (doc: CourseDoc) => void;
  /** Wird gerade etwas gezogen? Dann warten Änderungen der anderen */
  busy: () => boolean;
  changed: () => void;
  cursor: (m: CursorMsg) => void;
  /** full = kein Platz mehr, bye = Besitzer hat beendet, nobody = niemand da */
  ended: (why: 'full' | 'bye' | 'nobody') => void;
}

const metaOf = ({ holes: _, ...meta }: CourseDoc) => meta;

function diff(a: CourseDoc, b: CourseDoc): DocChange {
  return {
    meta: same(metaOf(a), metaOf(b)) ? undefined : metaOf(b),
    count: b.holes.length,
    holes: b.holes.flatMap((h, i): [number, EdHole][] => (same(h, a.holes[i]) ? [] : [[i, h]])),
  };
}

/** null = passt nicht zu diesem Stand */
function patch(a: CourseDoc, c: DocChange): CourseDoc | null {
  const news = new Map(c.holes);
  const holes = Array.from({ length: c.count }, (_, i) => news.get(i) ?? a.holes[i]);
  return holes.every(Boolean) ? { ...(c.meta ?? metaOf(a)), holes } : null;
}

export class CoBuild {
  people: Builder[] = [];
  connected = false;
  private channel: RealtimeChannel;
  /** Letzter gemeinsamer Stand; beim Besitzer der gültige */
  private doc: CourseDoc | null = null;
  private run = '';
  private rev = 0;
  /** Nur Besitzer: frühere Stände und bis wohin die Änderungen der anderen übernommen sind */
  private history = new Map<number, CourseDoc>();
  private acks = new Map<string, number>();
  /** Nur Gäste: abgeschickt, aber noch nicht bestätigt */
  private pending: { seq: number; doc: CourseDoc; at: number } | null = null;
  /** Beginnt mit der Uhrzeit, damit sie auch nach dem Neuladen weiter steigt */
  private seq = Date.now();
  private asked = 0;
  private held: (() => void)[] = [];
  private lastCursor = 0;
  private timers: number[] = [];
  private closed = false;

  constructor(
    readonly code: string,
    private me: Builder,
    private h: CoHooks,
  ) {
    if (!supabase) throw new Error('Keine Verbindung');
    if (me.owner) {
      this.run = crypto.randomUUID();
      this.doc = this.copy();
      this.history.set(0, this.doc);
    }
    this.channel = supabase.channel(`build-${code}`, { config: { broadcast: { self: false }, presence: { key: me.id } } });
    this.channel
      .on('presence', { event: 'sync' }, () => {
        countMessage();
        this.onPeople();
      })
      .on('broadcast', { event: 'edit' }, this.on(check.coEdit, (m) => me.owner && this.hold(() => this.onEdit(m))))
      .on('broadcast', { event: 'sync' }, this.on(check.byeMsg, (id) => me.owner && this.hold(() => this.sendFull(id))))
      .on('broadcast', { event: 'doc' }, this.on(check.coDoc, (m) => !me.owner && this.hold(() => this.onDoc(m))))
      .on('broadcast', { event: 'full' }, this.on(check.coFull, (m) => !me.owner && m.to === me.id && this.hold(() => this.onFull(m))))
      .on('broadcast', { event: 'pulse' }, this.on(check.coPulse, (m) => !me.owner && !this.held.length && (m.run !== this.run || m.rev !== this.rev) && this.ask()))
      .on('broadcast', { event: 'cursor' }, this.on(check.coCursor, (m) => this.people.some((p) => p.id === m.id) && this.h.cursor(m)))
      .on('broadcast', { event: 'bye' }, this.on(check.byeMsg, (id) => !me.owner && this.owner?.id === id && this.end('bye')))
      .subscribe((status) => {
        if (this.closed) return;
        this.connected = status === 'SUBSCRIBED';
        if (this.connected) {
          void this.channel.track(this.me);
          if (!me.owner) this.ask(true);
        }
        this.h.changed();
      });
    this.timers.push(window.setInterval(() => (me.owner ? this.people.length > 1 && this.send('pulse', { run: this.run, rev: this.rev }) : this.impatient()), me.owner ? PULSE_MS : 1000));
    if (!me.owner) this.timers.push(window.setTimeout(() => !this.doc && this.end('nobody'), 10000));
  }

  private on<T>(parse: (v: unknown) => T | null, handle: (m: T) => unknown) {
    return ({ payload }: { payload?: unknown }) => {
      countMessage();
      const m = this.closed ? null : parse(payload);
      if (m !== null) handle(m);
    };
  }

  private send(event: string, payload: object) {
    if (!this.connected) return;
    countMessage();
    void this.channel.send({ type: 'broadcast', event, payload });
  }

  get owner() {
    return this.people.find((p) => p.owner);
  }

  get isOwner() {
    return this.me.owner;
  }

  /** Alle außer mir */
  get others() {
    return this.people.filter((p) => p.id !== this.me.id);
  }

  private onPeople() {
    const all = Object.entries(this.channel.presenceState()).flatMap(([key, metas]) => check.builder(metas[metas.length - 1], key) ?? []);
    all.sort((a, b) => Number(b.owner) - Number(a.owner) || a.joinedAt - b.joinedAt);
    this.people = all.slice(0, MAX_BUILDERS);
    if (all.some((p) => p.id === this.me.id) && !this.people.some((p) => p.id === this.me.id)) this.end('full');
    else this.h.changed();
  }

  // ---------- Änderungen ----------

  private copy(): CourseDoc {
    return structuredClone(this.h.read());
  }

  /** Während jemand zieht, warten die Änderungen der anderen bis zum Loslassen (flush) */
  private hold(job: () => void) {
    if (this.held.length || this.h.busy()) this.held.push(job);
    else job();
  }

  /** Nach jeder eigenen Änderung und nach dem Loslassen aufrufen */
  flush() {
    if (this.h.busy()) return;
    this.commit();
    for (const job of this.held.splice(0)) job();
  }

  private commit() {
    if (!this.doc || this.pending) return;
    const now = this.copy();
    if (same(now, this.doc)) return;
    if (this.me.owner) this.publish(now, this.me.id, 0);
    else {
      this.pending = { seq: ++this.seq, doc: now, at: Date.now() };
      this.send('edit', { from: this.me.id, seq: this.seq, run: this.run, rev: this.rev, change: diff(this.doc, now) } satisfies EditMsg);
    }
  }

  // ---------- Besitzer ----------

  private publish(next: CourseDoc, by: string, seq: number) {
    const change = diff(this.doc!, next);
    this.doc = next;
    this.history.set(++this.rev, next);
    this.history.delete(this.rev - HISTORY);
    this.send('doc', { run: this.run, rev: this.rev, by, seq, change } satisfies DocMsg);
  }

  private onEdit(m: EditMsg) {
    if (!this.people.some((p) => p.id === m.from)) return;
    this.commit();
    const base = m.run === this.run ? this.history.get(m.rev) : undefined;
    const theirs = base && patch(base, m.change);
    if (!base || !theirs || m.seq <= (this.acks.get(m.from) ?? 0)) {
      this.sendFull(m.from);
      return;
    }
    this.acks.set(m.from, m.seq);
    this.publish(sanitizeDoc(merge3(base, this.doc!, theirs)), m.from, m.seq);
    this.h.adopt(structuredClone(this.doc!));
  }

  private sendFull(to: string) {
    this.commit();
    this.send('full', { to, run: this.run, rev: this.rev, ack: this.acks.get(to) ?? 0, doc: this.doc! } satisfies FullMsg);
  }

  // ---------- Gäste ----------

  private ask(now = false) {
    if (!now && Date.now() - this.asked < PATIENCE_MS) return;
    this.asked = Date.now();
    this.send('sync', { id: this.me.id });
  }

  private impatient() {
    if (!this.doc || (this.pending && Date.now() - this.pending.at > PATIENCE_MS)) this.ask();
  }

  private onDoc(m: DocMsg) {
    if (!this.doc) return;
    if (m.run === this.run && m.rev <= this.rev) return;
    const next = m.run === this.run && m.rev === this.rev + 1 ? patch(this.doc, m.change) : null;
    if (!next) {
      this.ask();
      return;
    }
    this.rev = m.rev;
    this.take(next, m.by === this.me.id && m.seq === this.pending?.seq);
  }

  private onFull(m: FullMsg) {
    if (m.run === this.run && m.rev < this.rev) return;
    // nach einem Neustart des Besitzers zählt er die Änderungen neu, dann entscheidet nur der Inhalt
    const acked = !!this.pending && m.run === this.run && m.ack >= this.pending.seq;
    this.run = m.run;
    this.rev = m.rev;
    if (!this.doc) {
      this.doc = m.doc;
      this.h.adopt(structuredClone(m.doc));
      return;
    }
    if (!acked) this.pending = null;
    this.take(m.doc, acked);
  }

  /** Neuen gemeinsamen Stand übernehmen und eigene, noch nicht bestätigte Änderungen darauf setzen */
  private take(next: CourseDoc, acked: boolean) {
    const base = acked ? this.pending!.doc : this.doc!;
    const mine = sanitizeDoc(merge3(base, next, this.copy()));
    if (acked) this.pending = null;
    else if (this.pending) this.pending.doc = sanitizeDoc(merge3(this.doc!, next, this.pending.doc));
    this.doc = next;
    this.h.adopt(mine);
    this.commit();
  }

  // ---------- Anzeige ----------

  setHole(hole: number) {
    if (this.me.hole === hole) return;
    this.me = { ...this.me, hole };
    if (this.connected) void this.channel.track(this.me);
  }

  cursor(p: CursorMsg['p']) {
    const now = performance.now();
    if (this.people.length < 2 || now - this.lastCursor < CURSOR_MS) return;
    this.lastCursor = now;
    this.send('cursor', { id: this.me.id, hole: this.me.hole, p: p.map((x) => Math.round(x * 100) / 100) as CursorMsg['p'] } satisfies CursorMsg);
  }

  private end(why: Parameters<CoHooks['ended']>[0]) {
    if (this.closed) return;
    this.leave();
    this.h.ended(why);
  }

  leave() {
    if (this.closed) return;
    this.send('bye', { id: this.me.id });
    this.closed = true;
    this.connected = false;
    this.timers.forEach((t) => clearTimeout(t));
    void this.channel.unsubscribe();
  }
}
