// Anmelden, Registrieren, Freunde und deren Ergebnisse
import { courseScores } from '../editor/records';
import { supabase } from '../net';
import { emailFor, nameKey } from './name';
import { mergeBest, startSync, stopSync, syncNow } from './sync';

export interface Account {
  id: string;
  name: string;
}

export interface FriendScore {
  id: string;
  name: string;
  best: (number | null)[];
  total: number | null;
  /** Eigene Löcher, die der Server noch nicht nachgerechnet hat */
  open: number[];
}

let account: Account | null = null;
const listeners: (() => void)[] = [];
export const getAccount = () => account;
export const onAccount = (fn: () => void) => listeners.push(fn);

function setAccount(next: Account | null) {
  if (next?.id === account?.id) return;
  account = next;
  for (const fn of listeners) fn();
}

supabase?.auth.onAuthStateChange((_event, session) => {
  const user = session?.user;
  if (user) {
    if (user.id === account?.id) return;
    setAccount({ id: user.id, name: String(user.user_metadata?.name ?? '') });
    // nicht direkt im Rückruf abfragen, supabase-js würde sich sonst selbst blockieren
    setTimeout(() => void startSync(user.id), 0);
  } else if (account) {
    stopSync(false);
    setAccount(null);
  }
});

/** Gilt für neue Passwörter, muss zu supabase/functions/_shared/common.ts passen */
const MIN_PASSWORD = 8;
const MESSAGES: Record<string, string> = {
  taken: 'Name ist schon vergeben',
  name: 'Name: 2 bis 16 Buchstaben oder Zahlen',
  password: `Passwort: mindestens ${MIN_PASSWORD} Zeichen`,
  leaked: 'Dieses Passwort steht in bekannten Datenlecks, nimm ein anderes',
  similar: 'Passwort darf nicht der Name sein',
  wrong: 'Aktuelles Passwort ist falsch',
  busy: 'Gerade zu viele Anmeldungen, versuch es später',
};
const OFFLINE = 'Keine Verbindung';

/** Gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat */
export async function signIn(name: string, password: string): Promise<string | null> {
  if (!supabase) return OFFLINE;
  const { error } = await supabase.auth.signInWithPassword({ email: await emailFor(nameKey(name)), password });
  if (!error) return null;
  if (error.code === 'invalid_credentials') return 'Name oder Passwort falsch';
  return error.status === 429 ? MESSAGES.busy : OFFLINE;
}

export async function signUp(name: string, password: string): Promise<string | null> {
  if (!supabase) return OFFLINE;
  if (password.length < MIN_PASSWORD) return MESSAGES.password;
  return (await callFunction('signup', { name, password })) ?? signIn(name, password);
}

/** Fehlermeldung oder null */
async function callFunction(name: string, body: Record<string, string>): Promise<string | null> {
  const { error } = await supabase!.functions.invoke(name, { body });
  if (!error) return null;
  const reason = await (error.context as Response | undefined)?.json?.().catch(() => null);
  return MESSAGES[reason?.error] ?? OFFLINE;
}

/** Meldet alle anderen Geräte ab */
export async function changePassword(password: string, next: string): Promise<string | null> {
  if (!supabase || !account) return OFFLINE;
  if (next.length < MIN_PASSWORD) return MESSAGES.password;
  const { name } = account;
  const problem = await callFunction('account', { action: 'password', password, next });
  if (problem) return problem;
  // Supabase beendet dabei auch diese Anmeldung
  return (await signIn(name, next)) && 'Passwort geändert, bitte neu anmelden';
}

/** Löscht Account und Spielstand, auch in diesem Browser */
export async function deleteAccount(password: string): Promise<string | null> {
  if (!supabase || !account) return OFFLINE;
  const problem = await callFunction('account', { action: 'delete', password });
  if (problem) return problem;
  stopSync(true);
  setAccount(null);
  await supabase.auth.signOut({ scope: 'local' });
  return null;
}

/** Erst hochladen, dann abmelden. false = keine Verbindung, bleibt angemeldet */
export async function signOut(): Promise<boolean> {
  if (!supabase || !(await syncNow())) return false;
  stopSync(true);
  setAccount(null);
  await supabase.auth.signOut({ scope: 'local' });
  return true;
}

// ---------- Freunde ----------

/** Alle Freunde, null = nicht angemeldet oder keine Verbindung */
export async function listFriends(): Promise<Account[] | null> {
  const me = account?.id;
  // die Funktion liefert unabhängig vom Kurs immer alle Freunde
  return (await friendScores('classic'))?.filter((f) => f.id !== me).map(({ id, name }) => ({ id, name })) ?? null;
}

/** Eigene Ergebnisse und die der Freunde auf einem Kurs, null = nicht angemeldet oder keine Verbindung */
export async function friendScores(course: string): Promise<FriendScore[] | null> {
  if (!supabase || !account) return null;
  if (course.startsWith('custom:')) return (await courseScores(course, account.id))?.map((s) => ({ ...s, total: null, open: [] })) ?? null;
  const { data, error } = await supabase.rpc('friend_scores', { p_course: course });
  if (error) {
    console.warn('Bestenliste:', error.message);
    return null;
  }
  return (data as { id: string; name: string; best: unknown; total: unknown; open?: unknown }[]).map((r) => ({
    id: r.id,
    name: r.name,
    best: mergeBest(r.best, null),
    total: typeof r.total === 'number' && r.total > 0 && r.total < 1000 ? r.total : null,
    open: Array.isArray(r.open) ? r.open.filter(Number.isInteger) : [],
  }));
}

/** Spielstand eines Freundes, null = nicht befreundet oder keine Verbindung */
export async function friendProfile(id: string): Promise<Record<string, unknown> | null> {
  if (!supabase || !account) return null;
  const { data, error } = await supabase.rpc('friend_profile', { p_id: id });
  if (error) console.warn('Profil:', error.message);
  return !error && data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

export async function addFriend(name: string): Promise<string | null> {
  if (!supabase) return OFFLINE;
  const { data, error } = await supabase.rpc('add_friend', { p_name_key: nameKey(name) });
  return error?.message === 'rate_limit' ? 'Zu viele Versuche, warte etwas' : error ? OFFLINE : data ? null : 'Name nicht gefunden';
}

export async function removeFriend(id: string): Promise<boolean> {
  return !!supabase && !(await supabase.rpc('remove_friend', { p_id: id })).error;
}

/** Wer zusammen spielt, sieht sich danach in der Bestenliste */
export function playedWith(ids: (string | undefined)[]) {
  const others = ids.filter((id): id is string => !!id && id !== account?.id && /^[0-9a-f-]{36}$/i.test(id));
  if (!supabase || !account || !others.length) return;
  void supabase.rpc('played_with', { p_ids: others }).then(({ error }) => error && console.warn('Freunde:', error.message));
}
