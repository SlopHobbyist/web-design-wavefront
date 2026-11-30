/* Builds what the comparison needs that is not already a plain file.

   - mui and vuetify need a bundler, so they are built the way their own
     project templates build them: Vite, production mode, minified, with
     components imported on demand.
   - wavefront/dist is the kit's own page again with the stylesheet and the
     script minified. The kit does not ship minified yet; this is a preview of
     what that step would be worth, not something to deploy. The minifiers
     are the ones Vite itself uses, so no settings here are tuned in the
     kit's favor.

   Output goes to <candidate>/dist, which the benchmark serves. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, minify } from 'vite';
import { transform } from 'lightningcss';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import vuetify from 'vite-plugin-vuetify';

const here = dirname(fileURLToPath(import.meta.url));
const kit = resolve(here, '..', '..', '..');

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

/* ------------------------------------------------------ wavefront, minified */
const out = join(here, 'wavefront', 'dist');
await mkdir(out, { recursive: true });

const script = await readFile(join(kit, 'design_language.js'), 'utf8');
const minified = await minify('design_language.js', script, { compress: true, mangle: true });
await writeFile(join(out, 'design_language.min.js'), minified.code);

/* The stylesheet names its fonts relative to itself, and the copy lives
   somewhere else. */
const sheet = (await readFile(join(kit, 'design_language.css'), 'utf8'))
  .replaceAll("url('assets/fonts/", "url('/assets/fonts/");
const { code } = transform({ filename: 'design_language.css', code: Buffer.from(sheet), minify: true });
await writeFile(join(out, 'design_language.min.css'), code);

const page = (await readFile(join(here, 'wavefront', 'index.html'), 'utf8'))
  .replace('href="/design_language.css"', 'href="design_language.min.css"')
  .replace('src="/design_language.js"', 'src="design_language.min.js"')
  .replace('(Wavefront)', '(Wavefront, minified)');
if (!page.includes('design_language.min.css') || !page.includes('design_language.min.js')) {
  throw new Error('wavefront/index.html no longer references the kit the way this script expects.');
}
await writeFile(join(out, 'index.html'), page);
console.log(`built wavefront (minified): script ${script.length} -> ${minified.code.length} bytes, ` +
  `stylesheet ${sheet.length} -> ${code.length} bytes`);
