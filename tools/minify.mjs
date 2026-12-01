#!/usr/bin/env node
/* Builds the minified copies of the kit's two files, and a source map for
   each.

     node tools/minify.mjs                     write the .min files and their .map files
     node tools/minify.mjs --watch             the same, again whenever a source is saved
     node tools/minify.mjs --check             exit 1 unless they were built from the
                                               sources as they are now
     node tools/minify.mjs --check --staged    the same, for what is staged in git and
                                               not what is on disk; what a pre-commit
                                               hook wants (tools/hooks/pre-commit)

   Building needs the two minifiers: run "npm ci" in tools/ once. Checking
   needs nothing but Node.

   WHAT THE MINIFIED FILES PROMISE
     They are drop-in replacements for the sources. A page can change
     design_language.css to design_language.min.css and design_language.js to
     design_language.min.js in its two tags, and nothing else, in either
     direction, on any release. That is why:

     - the file names never change and carry no content hash;
     - the stylesheet only loses its comments and white space. Every rule,
       selector, custom property and value is still there, in the same order.
       The one respelling is that a string in single quotes comes out in
       double quotes, which a script reading a custom property such as
       --font-sans back out of the page would see. Letting the minifier merge
       and rewrite rules as well saved under 100 bytes after gzip, which is
       not worth a cascade that differs from the file people read;
     - the script loses comments and white space, has the names of its
       private variables shortened, and has its statements tightened by
       terser's default, standards-safe rewrites. Property names are never
       touched, so window.UI, every data-* attribute and every class name the
       script reads or writes is spelled as it is in the source. The syntax
       level is left where the source has it (ES5).

     tests/minify/verify.mjs checks all of that in a browser.

   SOURCE MAPS
     design_language.min.css.map and design_language.min.js.map let a
     browser's developer tools show the readable source while the page runs
     the minified file. A browser only fetches one when its developer tools
     are open, so they cost a visitor nothing. They point at the full files by
     name and do not carry a copy of them, so they work when the full files
     are served from the same folder, which is how the kit is vendored.

   Each minified file records the SHA-256 of the source it was built from in
   its first line, and each map in an "x_source_sha256" field. --check
   compares those with the source, so a stale file is caught without
   installing anything. */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { gzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

export const TARGETS = [
  {
    source: 'design_language.css', output: 'design_language.min.css', map: 'design_language.min.css.map',
    minify: minifyCss, link: (map) => `/*# sourceMappingURL=${map} */`
  },
  {
    source: 'design_language.js', output: 'design_language.min.js', map: 'design_language.min.js.map',
    minify: minifyJs, link: (map) => `//# sourceMappingURL=${map}`
  }
];

const STAMP = /source sha256:([0-9a-f]{64})/;

/* Line endings as git stores them, so a checkout that converts them hashes,
   and minifies, to the same bytes as one that does not. */
const normalise = (text) => text.replace(/\r\n/g, '\n');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/* A file as it is on disk, or null. */
async function fromDisk(name) {
  const path = join(ROOT, name);
  return existsSync(path) ? normalise(await readFile(path, 'utf8')) : null;
}

/* A file as it is staged, or null when the index does not have it. */
async function fromIndex(name) {
  try {
    const out = execFileSync('git', ['show', `:${name}`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
    return normalise(out.toString('utf8'));
  } catch {
    return null;
  }
}

function banner(target, hash) {
  return `/*! Wavefront ${target.source}, minified. GNU GPLv3, see LICENSE.txt. ` +
    `Built by tools/minify.mjs: edit ${target.source}, not this file. source sha256:${hash} */`;
}

async function need(name) {
  try {
    return await import(name);
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    throw new Error(`"${name}" is not installed. Run "npm ci" in ${HERE} first.`);
  }
}

/* Both minifiers are handed the banner to write themselves, so that the map
   they return already allows for the line it takes up. */
async function minifyCss(source, target, top) {
  const esbuild = await need('esbuild');
  const result = await esbuild.transform(source, {
    loader: 'css',
    /* White space and comments only. Not "minify: true", which also merges
       rules and rewrites values. */
    minifyWhitespace: true,
    legalComments: 'none',
    /* Leave characters as the source has them, not as \\XXXX escapes. */
    charset: 'utf8',
    banner: top,
    sourcemap: 'external',
    sourcefile: target.source,
    sourcesContent: false
  });
  if (result.warnings.length) {
    const lines = result.warnings.map((w) => `  line ${w.location?.line ?? '?'}: ${w.text}`);
    throw new Error(`${target.source} has something the CSS parser did not understand:\n${lines.join('\n')}`);
  }
  return { code: result.code, map: result.map };
}

async function minifyJs(source, target, top) {
  const { minify } = await need('terser');
  const result = await minify({ [target.source]: source }, {
    /* Never raise the syntax level above the source's. */
    ecma: 5,
    /* Terser's defaults. None of the "unsafe" rewrites are on. */
    compress: true,
    /* Local variable and function names only. Property names are left
       alone, which is what keeps the public surface spelled the same. */
    mangle: true,
    format: { comments: false, preamble: top },
    sourceMap: { filename: target.output, includeSources: false }
  });
  /* Compiles without running: a minified file that does not parse must not
     be written over one that does. */
  new Script(result.code, { filename: target.output });
  return { code: result.code, map: result.map };
}

async function write(name, text) {
  const path = join(ROOT, name);
  const before = existsSync(path) ? await readFile(path, 'utf8') : null;
  if (before === text) return false;
  await writeFile(path, text);
  return true;
}

async function build({ quiet = false } = {}) {
  const rows = [];
  for (const target of TARGETS) {
    const text = await fromDisk(target.source);
    if (text === null) throw new Error(`${target.source} is missing.`);
    const hash = sha256(text);
    const top = banner(target, hash);
    const result = await target.minify(text, target, top);
    if (!result.code.startsWith(top + '\n')) throw new Error(`${target.output}: the minifier did not keep the banner as its first line.`);
    const code = `${result.code.trimEnd()}\n${target.link(target.map)}\n`;
    const map = JSON.parse(typeof result.map === 'string' ? result.map : JSON.stringify(result.map));
    map.file = target.output;
    map.sources = [target.source];
    map.x_source_sha256 = hash;
    const changed = [await write(target.output, code), await write(target.map, JSON.stringify(map) + '\n')];
    rows.push([target, text, code, changed.includes(true) ? 'written' : 'unchanged']);
  }
  if (quiet) return rows.some((row) => row[3] === 'written');
  const kb = (text, gzip) => {
    const buffer = Buffer.from(text);
    return ((gzip ? gzipSync(buffer, { level: 6 }).length : buffer.length) / 1024).toFixed(1).padStart(6);
  };
  console.log('                           raw KB  gzip KB');
  for (const [target, text, code, state] of rows) {
    console.log(`${target.source.padEnd(26)} ${kb(text)}   ${kb(text, true)}`);
    console.log(`${target.output.padEnd(26)} ${kb(code)}   ${kb(code, true)}   ${state}, with ${target.map}`);
  }
  return true;
}

async function check(staged) {
  const read = staged ? fromIndex : fromDisk;
  const where = staged ? 'staged' : 'on disk';
  const problems = [];
  for (const target of TARGETS) {
    const source = await read(target.source);
    if (source === null) { problems.push(`${target.source} is not ${where}.`); continue; }
    const hash = sha256(source);

    const code = await read(target.output);
    if (code === null) {
      problems.push(`${target.output} is not ${where}.`);
    } else {
      const stamp = STAMP.exec(code.slice(0, 1024));
      if (!stamp) problems.push(`${target.output} has no source hash in its first line. It was not built by this script.`);
      else if (stamp[1] !== hash) problems.push(`${target.output} is out of date: it was not built from ${target.source} as ${where}.`);
      if (!code.trimEnd().endsWith(target.link(target.map))) problems.push(`${target.output} does not end by naming ${target.map}.`);
    }

    const map = await read(target.map);
    if (map === null) { problems.push(`${target.map} is not ${where}.`); continue; }
    let parsed = null;
    try { parsed = JSON.parse(map); } catch { problems.push(`${target.map} is not valid JSON.`); }
    if (parsed && parsed.x_source_sha256 !== hash) problems.push(`${target.map} is out of date: it was not built from ${target.source} as ${where}.`);
  }
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    console.error(staged
      ? 'Run "node tools/minify.mjs", then stage the .min files and their .map files along with the source.'
      : 'Run "node tools/minify.mjs" to rebuild.');
    process.exit(1);
  }
  console.log(`The minified files ${where} match their sources.`);
}

/* For working on the kit while the showcase pages link the minified files:
   save a source, reload the page. */
async function watchSources() {
  await build();
  console.log('\nWatching design_language.css and design_language.js. Ctrl+C to stop.');
  const names = new Set(TARGETS.map((target) => target.source));
  let timer = null;
  let busy = false;
  const run = async () => {
    if (busy) { timer = setTimeout(run, 100); return; }
    busy = true;
    const started = Date.now();
    try {
      const changed = await build({ quiet: true });
      if (changed) console.log(`${new Date().toLocaleTimeString()}  rebuilt in ${Date.now() - started} ms`);
    } catch (error) {
      console.error(`${new Date().toLocaleTimeString()}  not rebuilt: ${error.message || error}`);
    }
    busy = false;
  };
  watch(ROOT, (event, name) => {
    if (!name || !names.has(String(name))) return;
    clearTimeout(timer);
    /* Editors save in more than one step. */
    timer = setTimeout(run, 150);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const has = (flag) => process.argv.includes(flag);
  const job = has('--check') ? check(has('--staged')) : has('--watch') ? watchSources() : build();
  job.catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}
