// Gemeinsame Teile der Functions signup, account und referee
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const MIN_PASSWORD = 8;
const MAX_BODY = 2000;
const ORIGINS = ['https://khtmn-lab.github.io', 'http://localhost:5173', 'http://localhost:4173'];

// nameKey und emailFor müssen zu src/account/name.ts passen
export const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function emailFor(key: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return `p-${hex(hash.slice(0, 20))}@khtmn-lab.github.io`;
}

/**
 * Steht das Passwort in bekannten Datenlecks (haveibeenpwned.com)? Übertragen werden nur die ersten 5 Zeichen
 * seines Hashes, daraus lässt es sich nicht ableiten. Ist der Dienst nicht erreichbar, geht es ohne die Prüfung weiter.
 */
export async function isLeaked(password: string): Promise<boolean> {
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

/** Fehlerkürzel oder null, wenn das neue Passwort in Ordnung ist (Datenlecks prüft isLeaked) */
export function passwordProblem(password: unknown, name: string): 'password' | 'similar' | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || new TextEncoder().encode(password).length > 72) return 'password';
  return nameKey(password) === nameKey(name) ? 'similar' : null;
}

/** Darf alles, umgeht Row Level Security */
export const serviceClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
/** Dieselben Rechte wie der Browser */
export const publicClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

/** Prüft Herkunft, Methode und Größe und liest das JSON. Ist response gesetzt, ist die Anfrage damit beantwortet. */
export async function open(req: Request, maxBody = MAX_BODY) {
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
  const stop = (response: Response) => ({ body: {} as Record<string, unknown>, reply, response });

  if (req.method === 'OPTIONS') return stop(new Response('ok', { headers }));
  if (req.method !== 'POST') return stop(reply(405, { error: 'failed' }));
  if (origin && !ORIGINS.includes(origin)) return stop(reply(403, { error: 'failed' }));
  if (!(Number(req.headers.get('content-length') ?? 0) <= maxBody)) return stop(reply(413, { error: 'failed' }));
  const text = await req.text();
  if (text.length > maxBody) return stop(reply(413, { error: 'failed' }));
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object') return { body: body as Record<string, unknown>, reply, response: null };
  } catch {
    // unten abgelehnt
  }
  return stop(reply(400, { error: 'failed' }));
}
