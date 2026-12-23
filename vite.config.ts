import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Content Security Policy: Der Browser führt nur eigene Skripte aus und spricht nur mit unserem Supabase-Projekt.
 * GitHub Pages kann keine Header senden, darum als <meta>. Nur im Build, der Dev-Server braucht eigene Inline-Skripte.
 */
function csp(supabaseUrl: string | undefined): Plugin {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : null;
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    // style-Attribute in Vorlagen (Farben, Verzögerungen) brauchen unsafe-inline
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self'",
    `connect-src 'self'${supabase ? ` https://${supabase.host} wss://${supabase.host}` : ''}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

/** Fassung des Builds: steckt im Spiel und in version.json, damit offene Tabs ein Update bemerken */
const BUILD = Date.now();
const version: Plugin = {
  name: 'version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
  },
};

export default defineConfig(({ mode, command }) => ({
  base: './',
  define: { __BUILD__: command === 'build' ? BUILD : 0 },
  plugins: [version, csp(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
}));
