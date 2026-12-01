/* Builds what the comparison needs that is not already a plain file.

   mui and vuetify need a bundler, so they are built the way their own
   project templates build them: Vite, production mode, minified, with
   components imported on demand. Output goes to <candidate>/dist, which the
   benchmark serves.

   The kit's own two candidates need nothing from here. Both are
   wavefront/index.html: once against the sources, and once against the
   minified files tools/minify.mjs writes to the repository root. */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import vuetify from 'vite-plugin-vuetify';

const here = dirname(fileURLToPath(import.meta.url));

const candidates = {
  mui: () => [react()],
  vuetify: () => [vue(), vuetify({ autoImport: true })]
};

for (const [name, plugins] of Object.entries(candidates)) {
  await build({
    root: join(here, name),
    /* Relative, so the build works from whatever path it is served at. */
    base: './',
    configFile: false,
    logLevel: 'error',
    plugins: plugins(),
    build: { outDir: 'dist', emptyOutDir: true }
  });
  console.log(`built ${name}`);
}
