// Rechnet neue Rekorde nach. Der Prüfer selbst ist das Spiel ohne Bild und Ton (src/referee) und liegt fertig gebaut
// neben dem Spiel auf GitHub Pages, damit er nach jedem Update zur Physik passt, die gerade online ist.
// Eine Anfrage rechnet nur ein kurzes Stück, der Browser fragt so lange weiter, bis das Ergebnis feststeht.
import { open, serviceClient } from '../_shared/common.ts';

const CODE = 'https://khtmn-lab.github.io/chaos-putt/referee.js';
/** So lange gilt ein geladener Prüfer (ms) */
const FRESH = 5 * 60 * 1000;
/** Rechenzeit pro Anfrage (ms). Supabase erlaubt 2 Sekunden, das Laden des Prüfers gehört dazu */
const BUDGET = 500;
const MAX_TAPE = 200_000;

interface Judge {
  run(course: string, hole: number, strokes: number, tape: unknown, progress: unknown, budget: number): { done: false; progress: unknown } | { done: true; ok: boolean; why?: string };
}

const db = serviceClient();
// Der Prüfer braucht keine Zugangsdaten, also bekommt er auch keine zu sehen
for (const name of Object.keys(Deno.env.toObject())) {
  try {
    Deno.env.delete(name);
  } catch {
    // manche Umgebungen erlauben das nicht
  }
}

let loaded: { judge: Judge; at: number } | null = null;
async function judge(): Promise<Judge> {
  if (loaded && Date.now() - loaded.at < FRESH) return loaded.judge;
  const res = await fetch(CODE, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`referee.js: ${res.status}`);
  const { Judge } = new Function(`${await res.text()}\nreturn Referee;`)();
  loaded = { judge: new Judge(), at: Date.now() };
  return loaded.judge;
}

Deno.serve(async (req: Request) => {
  const { body, reply, response } = await open(req, MAX_TAPE);
  if (response) return response;
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  const { data: auth } = await db.auth.getUser(token);
  const user = auth.user?.id;
  if (!user) return reply(401, { error: 'failed' });

  let id = body.id;
  if (id === undefined) {
    const { course, hole, strokes, tape } = body;
    if (typeof course !== 'string' || !Number.isInteger(hole) || !Number.isInteger(strokes) || !tape) return reply(400, { error: 'failed' });
    const { data, error } = await db.rpc('replay_start', { p_user: user, p_course: course, p_hole: hole, p_strokes: strokes, p_tape: tape });
    if (error) return error.message === 'rate_limit' ? reply(429, { error: 'busy' }) : reply(400, { error: 'failed' });
    id = data;
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return reply(400, { error: 'failed' });

  const { data: job, error } = await db.rpc('replay_next', { p_user: user, p_id: id });
  if (error) return reply(500, { error: 'failed' });
  // Aufgebraucht oder nie da gewesen
  if (!job) return reply(200, { done: true, ok: false });
  try {
    const result = (await judge()).run(job.course, job.hole, job.strokes, job.tape, job.progress, BUDGET);
    if (!result.done) {
      const { error: failed } = await db.rpc('replay_save', { p_id: id, p_progress: result.progress });
      return failed ? reply(500, { error: 'failed' }) : reply(200, { id, done: false });
    }
    if (!result.ok) console.log('abgelehnt', job.course, job.hole, job.strokes, result.why);
    const { error: failed } = await db.rpc('replay_done', { p_id: id, p_ok: result.ok });
    return failed ? reply(500, { error: 'failed' }) : reply(200, { done: true, ok: result.ok });
  } catch (e) {
    console.error('referee', e);
    return reply(500, { error: 'failed', id });
  }
});
