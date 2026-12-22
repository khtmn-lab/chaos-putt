// Neuen Account anlegen: nur Name und Passwort, ohne E-Mail.
// Supabase Auth braucht eine Adresse, darum bekommt jeder Name eine feste, erfundene. Es werden nie Mails verschickt.
// Öffentlich erreichbar (verify_jwt aus), denn wer sich registriert, ist noch nicht angemeldet.
import { createClient } from 'npm:@supabase/supabase-js@2';

const MAX_PER_HOUR = 60;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// nameKey und emailFor müssen zu src/account/name.ts passen
const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
async function emailFor(key: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return `p-${[...hash.slice(0, 20)].map((b) => b.toString(16).padStart(2, '0')).join('')}@khtmn-lab.github.io`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'failed' });
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  const password = body?.password;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,15}$/u.test(name) || name.length > 16) return reply(400, { error: 'name' });
  if (typeof password !== 'string' || password.length < 6 || new TextEncoder().encode(password).length > 72) return reply(400, { error: 'password' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { count, error: countError } = await db
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', new Date(Date.now() - 3600_000).toISOString());
  if (countError) return reply(500, { error: 'failed' });
  if ((count ?? 0) >= MAX_PER_HOUR) return reply(429, { error: 'busy' });

  const key = nameKey(name);
  const { data, error } = await db.auth.admin.createUser({ email: await emailFor(key), password, email_confirm: true, user_metadata: { name } });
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
