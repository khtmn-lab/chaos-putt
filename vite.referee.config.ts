import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** Baut den Prüfer: das Spiel ohne Bild und Ton, für die Edge Function „referee“ */
export default defineConfig({
  define: { __BUILD__: 0, 'import.meta.env.VITE_SUPABASE_URL': 'undefined' },
  plugins: [{ name: 'no-css', enforce: 'pre', resolveId: (id) => (id.endsWith('.css') ? '\0no-css' : null), load: (id) => (id === '\0no-css' ? 'export {}' : null) }],
  resolve: { alias: [{ find: /^three$/, replacement: fileURLToPath(new URL('./src/referee/three.ts', import.meta.url)) }] },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    minify: true,
    lib: { entry: 'src/referee/index.ts', name: 'Referee', formats: ['iife'], fileName: () => 'referee.js' },
  },
});
