import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const require = createRequire(import.meta.url);
const engineDist = path.join(path.dirname(require.resolve('littlejsengine/package.json')), 'dist');

const BOX2D_FILES: Record<string, string> = {
  'box2d.wasm.js': 'text/javascript',
  'box2d.wasm.wasm': 'application/wasm',
};

function box2dAssets(): Plugin {
  return {
    name: 'minecart-box2d-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.split('?')[0]?.replace(/^\//, '') ?? '';
        const contentType = BOX2D_FILES[name];
        if (!contentType) {
          next();
          return;
        }
        readFile(path.join(engineDist, name)).then((body) => {
          response.setHeader('Content-Type', contentType);
          response.end(body);
        }, next);
      });
    },
    async generateBundle() {
      for (const fileName of Object.keys(BOX2D_FILES)) {
        this.emitFile({
          type: 'asset',
          fileName,
          source: await readFile(path.join(engineDist, fileName)),
        });
      }
    },
  };
}

function fullReload(): Plugin {
  return {
    name: 'minecart-full-reload',
    handleHotUpdate({ server, modules, timestamp }) {
      const invalidated = new Set<(typeof modules)[number]>();
      for (const module of modules) {
        server.moduleGraph.invalidateModule(module, invalidated, timestamp, true);
      }
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

const SKY_BLUE = '#58c4f5';

export default defineConfig({
  base: './',
  server: { host: true },
  preview: { host: true },
  build: { target: 'es2022' },
  plugins: [
    box2dAssets(),
    fullReload(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Minecart',
        short_name: 'Minecart',
        description: 'Brzdi, nebo leť. Důlní vozík, setrvačnost a jedna brzda.',
        lang: 'cs',
        categories: ['games'],
        theme_color: SKY_BLUE,
        background_color: SKY_BLUE,
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
});
