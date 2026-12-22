// Accounts bestehen nur aus Name und Passwort. Supabase Auth braucht eine Adresse, darum bekommt
// jeder Name eine feste, erfundene. Muss zu supabase/functions/signup/index.ts passen.

export const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export async function emailFor(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return `p-${[...hash.slice(0, 20)].map((b) => b.toString(16).padStart(2, '0')).join('')}@khtmn-lab.github.io`;
}
