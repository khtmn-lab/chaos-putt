// Passwort ändern oder Account löschen. Beides nur angemeldet und mit dem aktuellen Passwort,
// damit ein offen gelassener Browser oder eine gestohlene Anmeldung dafür nicht reicht.
import { isLeaked, open, passwordProblem, publicClient, serviceClient } from '../_shared/common.ts';

Deno.serve(async (req: Request) => {
  const { body, reply, response } = await open(req);
  if (response) return response;
  const { action, password, next } = body;
  if ((action !== 'password' && action !== 'delete') || typeof password !== 'string' || !password) return reply(400, { error: 'failed' });

  const db = serviceClient();
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  const { data: auth } = await db.auth.getUser(token);
  const user = auth.user;
  if (!user?.email) return reply(401, { error: 'failed' });

  if (action === 'password') {
    const problem = passwordProblem(next, String(user.user_metadata?.name ?? ''));
    if (problem) return reply(400, { error: problem });
  }

  // Supabase begrenzt selbst, wie oft man ein Passwort probieren darf
  const { data: check, error: wrong } = await publicClient().auth.signInWithPassword({ email: user.email, password });
  if (wrong) return wrong.code === 'invalid_credentials' ? reply(400, { error: 'wrong' }) : reply(wrong.status === 429 ? 429 : 500, { error: wrong.status === 429 ? 'busy' : 'failed' });
  if (check.user?.id !== user.id) return reply(400, { error: 'wrong' });

  if (action === 'delete') {
    // Profil, Spielstand und Freundschaften hängen per „on delete cascade“ daran
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) console.error('deleteUser', error.code, error.message);
    return error ? reply(500, { error: 'failed' }) : reply(200, { ok: true });
  }

  if (await isLeaked(next as string)) return reply(400, { error: 'leaked' });
  const { error } = await db.auth.admin.updateUserById(user.id, { password: next as string });
  if (error) {
    if (error.code === 'weak_password') return reply(400, { error: 'password' });
    console.error('updateUser', error.code, error.message);
    return reply(500, { error: 'failed' });
  }
  // Wer sonst noch angemeldet war, fliegt raus; dieser Browser bleibt drin
  await db.auth.admin.signOut(token, 'others');
  return reply(200, { ok: true });
});
