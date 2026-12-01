#!/usr/bin/env node
/* Keeps the icon sprite, assets/icons.svg, to the icons the kit draws.

     node tools/icons.mjs            say which icons are asked for but missing
                                     from the sprite, and which symbols in it
                                     nothing asks for; exit 1 if there are any
     node tools/icons.mjs --prune    the same, and take the symbols nothing
                                     asks for out of the sprite

   Needs nothing but Node.

   WHERE IT LOOKS
     The showcase pages and the benchmark's comparison page, for
     "icons.svg#name" anywhere in them and for the names in data-icon-toggle.

     design_language.js and the pages' own scripts, for a name handed to
     icon(), iconHTML(), setIcon(), UI.icon() or UI.setIcon(), a name given
     as an "icon:" property, and a name handed to one of the helpers in
     PASSES_A_NAME below, which hand theirs on.

   WHAT IT CANNOT SEE
     A name the script puts together while it runs. So a symbol also counts
     as asked for when its name is anywhere in the script as a string of its
     own, 'close' say, and "missing" can only be trusted for names written
     out in one of the places above.

     The icons the stylesheet draws through a mask (--icon-* in
     design_language.css). Those carry their own outline and do not use the
     sprite. */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPRITE = 'assets/icons.svg';
const SCRIPT = 'design_language.js';
const EXTRA_PAGES = ['tests/perf/compare/wavefront/index.html'];

/* Helpers in the script whose first argument is an icon's name. */
const PASSES_A_NAME = ['navButton', 'yearButton', 'iconButton'];

const NAME = /^[a-z0-9_]+$/;
const read = (file) => readFile(join(ROOT, file), 'utf8');

/* name -> the files that ask for it */
const asked = new Map();
function ask(name, file) {
  if (!NAME.test(name)) return;
  if (!asked.has(name)) asked.set(name, new Set());
  asked.get(name).add(file);
}

/* The quoted strings in the arguments of every call to one of these
   functions. A second argument such as 'icon-sm' has a hyphen in it, which
   no icon's name does, so it drops out in ask(). */
function namesInCalls(source, file, functions) {
  const call = new RegExp(`(?<![\\w$])(?:UI\\.)?(?:${functions.join('|')})\\(`, 'g');
  for (let match; (match = call.exec(source));) {
    let depth = 1, end = call.lastIndex;
    while (end < source.length && depth > 0) {
      if (source[end] === '(') depth++;
      else if (source[end] === ')') depth--;
      end++;
    }
    for (const [, name] of source.slice(call.lastIndex, end).matchAll(/'([^'\n]*)'/g)) ask(name, file);
  }
}

function namesInScript(source, file) {
  namesInCalls(source, file, ['icon', 'iconHTML', 'setIcon', ...PASSES_A_NAME]);
  for (const [, name] of source.matchAll(/\bicon:\s*'([^']*)'/g)) ask(name, file);
}

const pages = (await readdir(ROOT)).filter((name) => name.endsWith('.html')).sort().concat(EXTRA_PAGES);
for (const page of pages) {
  const html = await read(page);
  for (const [, name] of html.matchAll(/icons\.svg#([A-Za-z0-9_-]+)/g)) ask(name, page);
  for (const [, pair] of html.matchAll(/data-icon-toggle="([^"]*)"/g)) pair.split('|').forEach((name) => ask(name, page));
  for (const [, body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) namesInScript(body, page);
}
const script = await read(SCRIPT);
namesInScript(script, SCRIPT);

const sprite = await read(SPRITE);
const symbols = [...sprite.matchAll(/^<symbol id="([^"]+)".*<\/symbol>\r?\n/gm)];
const drawn = new Set(symbols.map(([, id]) => id));
if (drawn.size !== symbols.length) {
  const seen = new Set();
  const twice = symbols.map(([, id]) => id).filter((id) => seen.size === seen.add(id).size);
  console.error(`${SPRITE} has more than one symbol called: ${twice.join(', ')}`);
  process.exit(1);
}

const missing = [...asked.keys()].filter((name) => !drawn.has(name)).sort();
const unused = [...drawn].filter((id) => !asked.has(id) && !script.includes(`'${id}'`)).sort();

console.log(`${SPRITE}: ${drawn.size} symbols, ${(Buffer.byteLength(sprite) / 1024).toFixed(1)} KB. ` +
  `${asked.size} icons asked for across ${pages.length} pages and ${SCRIPT}.`);
if (missing.length) {
  console.log(`\nAsked for, but not in the sprite (these draw as nothing):`);
  for (const name of missing) console.log(`  ${name.padEnd(26)} ${[...asked.get(name)].join(', ')}`);
}
if (unused.length) {
  console.log(`\nIn the sprite, but nothing asks for them:`);
  console.log(`  ${unused.join(', ')}`);
}

if (unused.length && process.argv.includes('--prune')) {
  const gone = new Set(unused);
  let pruned = sprite;
  for (const [line, id] of symbols) if (gone.has(id)) pruned = pruned.replace(line, '');
  await writeFile(join(ROOT, SPRITE), pruned);
  console.log(`\nTook ${unused.length} out. ${SPRITE} is now ${(Buffer.byteLength(pruned) / 1024).toFixed(1)} KB.`);
  unused.length = 0;
}

if (!missing.length && !unused.length) console.log('Nothing missing, nothing unused.');
process.exit(missing.length || unused.length ? 1 : 0);
