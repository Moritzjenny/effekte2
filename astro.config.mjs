import { defineConfig } from 'astro/config';

// Die Seite liegt auf GitHub Pages unter https://moritzjenny.github.io/effekte2/.
// Für eine eigene Domain: SITE_URL und BASE_PATH beim Bauen setzen (BASE_PATH=/).
const site = process.env.SITE_URL || 'https://moritzjenny.github.io';
const base = process.env.BASE_PATH || '/effekte2';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: { format: 'directory', assets: '_a' },
  compressHTML: true,
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1' },
});
