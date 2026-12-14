import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), {
      name: 'kindo-offline-revision',
      apply: 'build',
      writeBundle(options, bundle) {
        const out = options.dir!;
        const worker = path.join(out, 'sw.js');
        const source = readFileSync(worker, 'utf8');
        const hash = createHash('sha256').update(source).update(Object.keys(bundle).sort().join('\n'));
        const icons = readdirSync(path.join(out, 'icons')).sort().map(name => 'icons/' + name);
        for (const file of ['offline.html', 'manifest.webmanifest', ...icons]) {
          hash.update(readFileSync(path.join(out, file)));
        }
        writeFileSync(worker, source.replace('__PWA_REVISION__', hash.digest('hex').slice(0, 16)));
      },
    }],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            // Cache stable SDK/framework code separately from application pages.
            includeDependenciesRecursively: true,
            groups: [
              // Shared SDK initialization must not depend on the application entry.
              {
                name: 'firebase-core',
                test: /[\\/]node_modules[\\/]@firebase[\\/](?!auth[\\/]|firestore[\\/])/,
                priority: 10,
              },
              { name: 'firebase-firestore', test: /[\\/]node_modules[\\/]@firebase[\\/]firestore[\\/]/ },
              { name: 'firebase-auth', test: /[\\/]node_modules[\\/]@firebase[\\/]auth[\\/]/ },
              { name: 'react-vendor', test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
              { name: 'motion-vendor', test: /[\\/]node_modules[\\/](?:motion|motion-dom|motion-utils|framer-motion)[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
