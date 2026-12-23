// Speichern und Teilen eigener Strecken: lokal im Browser (Entwürfe) und online in Supabase (Tabelle courses).
import { getCourse, hasCourse, isCustomId, registerCourse, type CourseDef } from '../course';
import { supabase } from '../net';
import { courseToDef, sanitizeCourse, shareData, type CustomCourse } from './format';

const LOCAL_KEY = 'cp-courses';

// ---------- Lokal ----------

export function loadLocal(): CustomCourse[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    return (Array.isArray(raw) ? raw : []).map(sanitizeCourse).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveLocal(c: CustomCourse) {
  c.updatedAt = Date.now();
  const list = loadLocal().filter((x) => x.id !== c.id);
  list.unshift(c);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  registerCourse(courseToDef(c));
}

export function deleteLocal(id: string) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(loadLocal().filter((x) => x.id !== id)));
}

/** Alle lokalen Strecken als spielbare Kurse bekannt machen */
export function registerLocal() {
  for (const c of loadLocal()) registerCourse(courseToDef(c));
}

// ---------- Online ----------

export interface RemoteCourse {
  id: string;
  name: string;
  author: string;
  holes: number;
  plays: number;
  updated_at: string;
  /** Runden im Party-Modus, 0 = aus */
  party: number | null;
}

export interface CourseFilter {
  name: string;
  /** id aus scenery/themes.ts, leer = alle */
  theme: string;
  /** Anzahl der Bahnen von bis, null = alle */
  holes: [min: number, max: number] | null;
}

const LIST_COLUMNS = 'id,name,author,holes,plays,updated_at,party:data->party';

/** Die neuesten geteilten Strecken; der Filter sucht in allen, nicht nur in den neuesten */
export async function listRemote(f?: CourseFilter): Promise<RemoteCourse[]> {
  if (!supabase) return [];
  let query = supabase.from('courses').select(LIST_COLUMNS);
  if (f?.name) query = query.ilike('name', `%${f.name.replace(/[\\%_]/g, '\\$&')}%`);
  if (f?.theme) query = query.eq('data->>theme', f.theme);
  if (f?.holes) query = query.gte('holes', f.holes[0]).lte('holes', f.holes[1]);
  const { data, error } = await query.order('updated_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as RemoteCourse[];
}

export async function fetchRemote(id: string): Promise<CustomCourse> {
  if (!supabase) throw new Error('Online-Speicher ist nicht verfügbar');
  const { data, error } = await supabase.from('courses').select('id,name,author,data').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Diese Strecke gibt es nicht (mehr).');
  const c = sanitizeCourse({ ...(data.data as object), id: `remote-${data.id}`, name: data.name, author: data.author });
  c.remoteId = data.id;
  return c;
}

/** Veröffentlichen oder (mit Schlüssel) die eigene Online-Kopie aktualisieren. Gibt die Online-Id zurück. */
export async function publish(c: CustomCourse): Promise<string> {
  if (!supabase) throw new Error('Online-Speicher ist nicht verfügbar');
  const payload = { p_name: c.name, p_author: c.author, p_data: shareData(c) };
  if (c.remoteId && c.editKey) {
    const { data, error } = await supabase.rpc('update_course', { ...payload, p_id: c.remoteId, p_key: c.editKey });
    if (error) throw new Error(error.message);
    if (data === true) return c.remoteId;
    // Online-Kopie gibt es nicht mehr: neu veröffentlichen
  }
  const key = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
  const { data, error } = await supabase.rpc('publish_course', { ...payload, p_key: key });
  if (error) throw new Error(error.message);
  c.remoteId = data as string;
  c.editKey = key;
  return c.remoteId;
}

export async function unpublish(c: CustomCourse) {
  if (!supabase || !c.remoteId || !c.editKey) return;
  const { error } = await supabase.rpc('delete_course', { p_id: c.remoteId, p_key: c.editKey });
  if (error) throw new Error(error.message);
  c.remoteId = undefined;
  c.editKey = undefined;
}

export function countPlay(courseId: string) {
  if (!supabase || !courseId.startsWith('custom:')) return;
  supabase.rpc('course_played', { p_id: courseId.slice(7) }).then(({ error }) => error && console.warn(error.message));
}

/** Sorgt dafür, dass ein Kurs (auch eine geteilte Strecke) geladen ist */
export async function ensureCourse(id: string | undefined): Promise<CourseDef | null> {
  if (!id) return null;
  if (hasCourse(id)) return getCourse(id);
  if (!isCustomId(id) || !id.startsWith('custom:')) return null;
  const c = await fetchRemote(id.slice(7));
  const def = courseToDef(c);
  registerCourse(def);
  return def;
}
