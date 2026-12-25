import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Keep even the shortest effects independently cacheable and out of the JS bundle.
  build: { assetsInlineLimit(file) { if (file.endsWith('.ogg')) return false; } },
  worker: { format: 'es' },
  plugins: [VitePWA({
    // Keep the existing manifest, icons and production-only registration.
    manifest: false,
    injectRegister: false,
    registerType: 'prompt',
    devOptions: { enabled: false },
    strategies: 'injectManifest',
    srcDir: 'src',
    filename: 'sw.ts',
    injectManifest: {
      rollupFormat: 'iife',
      globPatterns: ['index.html', 'manifest.webmanifest', 'assets/**/*', 'icons/**/*', 'voice/**/*.ogg', 'music/**/*.{mid,sf3}'],
      globIgnores: ['**/*.map'],
    },
    integration: {
      beforeBuildServiceWorker({ injectManifest }) {
        // Workbox can safely refill an evicted key only with the original build's bytes.
        injectManifest.manifestTransforms = [manifest => {
          for (const entry of manifest) {
            const bytes = readFileSync(join(injectManifest.globDirectory, entry.url));
            entry.integrity = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
          }
          return { manifest };
        }];
      },
    },
  })],
});
