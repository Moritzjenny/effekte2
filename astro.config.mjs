import { defineConfig } from 'astro/config';

// GitHub Pages bedient das Projekt unter https://moritzjenny.github.io/effekte2/.
// Für eine eigene Domain: SITE_URL und BASE_PATH (z. B. "/") als Umgebungsvariablen setzen.
const site = process.env.SITE_URL || 'https://moritzjenny.github.io';
const base = process.env.BASE_PATH || '/effekte2';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: {
    format: 'directory',
    assets: '_a',
  },
  compressHTML: true,
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  server: { host: '127.0.0.1' },
  vite: {
    // Mehrere Entwicklungsserver nebeneinander: eigener Zwischenspeicher pro Server möglich.
    cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
    build: { chunkSizeWarningLimit: 900 },
  },
});
