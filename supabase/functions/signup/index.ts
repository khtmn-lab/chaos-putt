// Neuen Account anlegen: nur Name und Passwort, ohne E-Mail.
// Supabase Auth braucht eine Adresse, darum bekommt jeder Name eine feste, erfundene. Es werden nie Mails verschickt.
// Öffentlich erreichbar (verify_jwt aus), denn wer sich registriert, ist noch nicht angemeldet.
// Nur hier entstehen Accounts: private.users_guard lehnt jeden Nutzer ab, den begin_signup nicht angekündigt hat.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const MAX_PER_HOUR = 60;
const MIN_PASSWORD = 8;
const MAX_BODY = 2000;
const ORIGINS = ['https://khtmn-lab.github.io', 'http://localhost:5173', 'http://localhost:4173'];

// nameKey und emailFor müssen zu src/account/name.ts passen
const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
async function emailFor(key: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return `p-${hex(hash.slice(0, 20))}@khtmn-lab.github.io`;
}

/** Lateinische und z.B. kyrillische Buchstaben gemischt: so sehen Namen täuschend gleich aus */
function mixedScripts(name: string) {
  const letters = [...name].filter((c) => /\p{L}/u.test(c));
  const latin = letters.filter((c) => /\p{Script=Latin}/u.test(c)).length;
  return latin > 0 && latin < letters.length;
}

/**
 * Steht das Passwort in bekannten Datenlecks (haveibeenpwned.com)? Übertragen werden nur die ersten 5 Zeichen
 * seines Hashes, daraus lässt es sich nicht ableiten. Ist der Dienst nicht erreichbar, geht es ohne die Prüfung weiter.
 */
async function isLeaked(password: string): Promise<boolean> {
  try {
    const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password)))).toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(2500) });
    if (!res.ok) return false;
    return (await res.text()).split('\n').some((line) => {
      const [suffix, count] = line.trim().split(':');
      return suffix === hash.slice(5) && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply(405, { error: 'failed' });
  if (origin && !ORIGINS.includes(origin)) return reply(403, { error: 'failed' });
  if (!(Number(req.headers.get('content-length') ?? 0) <= MAX_BODY)) return reply(413, { error: 'failed' });
  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, { error: 'failed' });

  let body: { name?: unknown; password?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: 'failed' });
  }
  const name = typeof body?.name === 'string' ? body.name.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  const password = body?.password;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,15}$/u.test(name) || name.length > 16 || mixedScripts(name)) return reply(400, { error: 'name' });
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || new TextEncoder().encode(password).length > 72) return reply(400, { error: 'password' });
  const key = nameKey(name);
  if (nameKey(password) === key) return reply(400, { error: 'similar' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { count, error: countError } = await db
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', new Date(Date.now() - 3600_000).toISOString());
  if (countError) return reply(500, { error: 'failed' });
  if ((count ?? 0) >= MAX_PER_HOUR) return reply(429, { error: 'busy' });

  const email = await emailFor(key);
  const { data: allowed, error: beginError } = await db.rpc('begin_signup', { p_email: email, p_ip: req.headers.get('cf-connecting-ip') });
  if (beginError) {
    console.error('begin_signup', beginError.message);
    return reply(500, { error: 'failed' });
  }
  if (!allowed) return reply(429, { error: 'busy' });
  if (await isLeaked(password)) return reply(400, { error: 'leaked' });

  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  if (error || !data.user) {
    if (error?.code === 'email_exists') return reply(409, { error: 'taken' });
    if (error?.code === 'weak_password') return reply(400, { error: 'password' });
    console.error('createUser', error?.code, error?.message);
    return reply(500, { error: 'failed' });
  }
  const { error: profileError } = await db.from('profiles').insert({ id: data.user.id, name, name_key: key });
  if (profileError) {
    console.error('profile', profileError.message);
    await db.auth.admin.deleteUser(data.user.id);
    return reply(profileError.code === '23505' ? 409 : 500, { error: profileError.code === '23505' ? 'taken' : 'failed' });
  }
  return reply(200, { ok: true });
});
