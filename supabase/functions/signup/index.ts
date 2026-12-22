// Neuen Account anlegen: nur Name und Passwort, ohne E-Mail.
// Supabase Auth braucht eine Adresse, darum bekommt jeder Name eine feste, erfundene. Es werden nie Mails verschickt.
// Öffentlich erreichbar (verify_jwt aus), denn wer sich registriert, ist noch nicht angemeldet.
// Nur hier entstehen Accounts: private.users_guard lehnt jeden Nutzer ab, den begin_signup nicht angekündigt hat.
import { emailFor, isLeaked, nameKey, open, passwordProblem, serviceClient } from '../_shared/common.ts';

const MAX_PER_HOUR = 60;

/** Lateinische und z.B. kyrillische Buchstaben gemischt: so sehen Namen täuschend gleich aus */
function mixedScripts(name: string) {
  const letters = [...name].filter((c) => /\p{L}/u.test(c));
  const latin = letters.filter((c) => /\p{Script=Latin}/u.test(c)).length;
  return latin > 0 && latin < letters.length;
}

Deno.serve(async (req: Request) => {
  const { body, reply, response } = await open(req);
  if (response) return response;
  const name = typeof body?.name === 'string' ? body.name.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  const password = body?.password;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,15}$/u.test(name) || name.length > 16 || mixedScripts(name)) return reply(400, { error: 'name' });
  const key = nameKey(name);
  const problem = passwordProblem(password, name);
  if (problem) return reply(400, { error: problem });

  const db = serviceClient();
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
  if (await isLeaked(password as string)) return reply(400, { error: 'leaked' });

  const { data, error } = await db.auth.admin.createUser({ email, password: password as string, email_confirm: true, user_metadata: { name } });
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
