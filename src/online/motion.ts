// Bewegung der Mitspieler-Bälle: Positionen kommen unregelmäßig an und werden darum kurz gepuffert und im Takt
// des Absenders abgespielt. Der Puffer wächst bei schwankendem Internet und schrumpft wieder.
import type { Vector3 } from 'three';

type P = [number, number, number];

/** Abstand, in dem Positionen gesendet werden (Sekunden) */
const STEP = 0.08;
const MIN_DELAY = 0.1;
const MAX_DELAY = 0.45;
/** Längere Lücke: der Ball lag still */
const REST = 0.3;
/** Weiter springt ein Ball nicht zwischen zwei Meldungen: zurückgesetzt nach dem Aus */
const JUMP = 4;
/** So lange rollt ein Ball weiter, wenn die nächste Meldung fehlt */
const COAST = 0.1;

export class GhostMotion {
  private queue: { t: number; p: P }[] = [];
  /** Kleinster gemessener Abstand zwischen Senden und Ankommen (enthält auch den Uhrenunterschied) */
  private offset: number | null = null;
  private jitter = 0;
  private delay = MIN_DELAY;
  private last = 0;

  /** Ball ohne Übergang hierhin setzen */
  reset(p: P) {
    this.queue = [{ t: -Infinity, p }];
  }

  /** sent = Uhr des Absenders in Sekunden, fehlt bei alten Versionen */
  push(p: P, now: number, sent = now) {
    const lag = now - sent;
    if (this.offset === null || Math.abs(lag - this.offset) > 5) {
      this.offset = lag;
      this.queue = this.queue.slice(-1).map((q) => ({ t: -Infinity, p: q.p }));
    }
    this.offset = Math.min(lag, this.offset + 0.0005);
    this.jitter = Math.max(lag - this.offset, this.jitter * 0.98);
    const prev = this.queue[this.queue.length - 1];
    if (prev && sent <= prev.t) return;
    if (prev) {
      const far = Math.hypot(p[0] - prev.p[0], p[1] - prev.p[1], p[2] - prev.p[2]) > JUMP;
      if (far) this.queue.push({ t: sent - 0.001, p: prev.p });
      else if (sent - prev.t > REST) this.queue.push({ t: sent - STEP, p: prev.p });
    }
    this.queue.push({ t: sent, p });
    if (this.queue.length > 60) this.queue.shift();
  }

  /** Position und Tempo für jetzt nach pos und vel schreiben */
  apply(pos: Vector3, vel: Vector3, now: number) {
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    const want = Math.min(MAX_DELAY, Math.max(MIN_DELAY, this.jitter + STEP * 0.6));
    // Langsam anpassen, damit der Ball dabei nicht sichtbar schneller oder langsamer wird
    this.delay += Math.max(-dt * 0.04, Math.min(dt * 0.25, want - this.delay));
    const t = now - (this.offset ?? 0) - this.delay;
    const q = this.queue;
    while (q.length > 2 && q[1].t <= t) q.shift();
    if (!q.length) return;
    const a = q[0];
    const b = q[1];
    if (!b || t <= a.t) {
      pos.set(...a.p);
      vel.set(0, 0, 0);
      return;
    }
    const span = b.t - a.t;
    const moving = Number.isFinite(span) && span > 0.005;
    if (moving) vel.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]).divideScalar(span).clampLength(0, 15);
    else vel.set(0, 0, 0);
    const over = t - b.t;
    if (over >= 0) {
      // Nachschub fehlt: kurz weiterrollen, dann liegen bleiben
      const coast = vel.length() > 0.4 && over < COAST * 3 ? Math.min(over, COAST) : 0;
      pos.set(b.p[0] + vel.x * coast, b.p[1], b.p[2] + vel.z * coast);
      if (over > COAST) vel.set(0, 0, 0);
      return;
    }
    const k = moving ? (t - a.t) / span : 0;
    pos.set(a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k);
  }
}
