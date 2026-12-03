#!/usr/bin/env node
/* Works out the numbers in the fallback @font-face rules at the top of
   design_language.css: the ones that make a font already on the machine take
   up the same room as a web font, until the web font arrives.

     node tools/font-fallbacks.mjs            print the rules
     node tools/font-fallbacks.mjs --check    exit 1 if the stylesheet's rules
                                              are not the ones this would print,
                                              give or take 0.25 on a percentage

   Run it after changing a file in assets/fonts. Needs Node 22+, Chrome or
   Edge, and the fonts it measures installed: Arial, Consolas and Courier New,
   which in practice means Windows. Nothing to npm install.

   size-adjust      The web font's width over the fallback's, for the same
                    text at the same weight. The text is everything the
                    showcase pages set in that face, so a letter counts
                    about as often as it is read.
   ascent-override  The web font's own vertical metrics, so a line sits where
   descent-override it will sit. size-adjust scales these too, so each one is
   line-gap-override  divided by it.
   unicode-range    The characters the web font has. Without it the fallback
                    face would also take every character the web font lacks,
                    and draw it rescaled for good rather than for a moment.

   Arial stands in for Liberation Sans and Arimo too: they were drawn to its
   widths. Courier New, Menlo, Liberation Mono and DejaVu Sans Mono all set
   every character within 0.4% of the same width, so one rule serves them. */

import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { evaluate, launch, sleep } from '../tests/perf/harness/browser.mjs';
import { startServer } from '../tests/perf/harness/server.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/* How far, in percentage points, --check lets a number drift. */
const TOLERANCE = 0.25;

/* One @font-face each. "weight" is the range the rule answers for, and "at"
   the weight it is measured at.
   "measure" is the installed font the numbers are taken from; "src" is every
   name it, or a font with the same widths, goes by. */
const SANS = {
  regular: ['Arial', 'ArialMT', 'Liberation Sans', 'LiberationSans', 'Arimo', 'Arimo Regular', 'Arimo-Regular'],
  bold: ['Arial Bold', 'Arial-BoldMT', 'Liberation Sans Bold', 'LiberationSans-Bold', 'Arimo Bold', 'Arimo-Bold']
};

const textFaces = (family, web) => [
  { family, web, weight: [400, 450], at: 400, measure: 'Arial', src: SANS.regular },
  { family, web, weight: [451, 550], at: 500, measure: 'Arial', src: SANS.regular },
  { family, web, weight: [551, 650], at: 600, measure: 'Arial Bold', src: SANS.bold },
  { family, web, weight: [651, 700], at: 700, measure: 'Arial Bold', src: SANS.bold }
];

/* Where each web font is, to read which characters it has. Each family is
   one file per weight, all with the same characters, so the regular one is
   read. */
const FILES = {
  'Sora': 'assets/fonts/Sora-400.woff2',
  'Roboto': 'assets/fonts/Roboto-400.woff2',
  'Roboto Mono': 'assets/fonts/RobotoMono-400.woff2'
};

const FACES = [
  ...textFaces('Wavefront Sora Fallback', 'Sora'),
  ...textFaces('Wavefront Roboto Fallback', 'Roboto'),
  /* Two families for the monospaced face, because Consolas is much narrower
     than the others and size-adjust belongs to a rule, not to a source. */
  {
    family: 'Wavefront Mono Fallback A', web: 'Roboto Mono', weight: [400, 500], at: 400,
    measure: 'Consolas', src: ['Consolas']
  },
  {
    family: 'Wavefront Mono Fallback B', web: 'Roboto Mono', weight: [400, 500], at: 400,
    measure: 'Courier New',
    src: ['Menlo Regular', 'Menlo-Regular', 'Courier New', 'CourierNewPSMT', 'Liberation Mono', 'LiberationMono',
      'DejaVu Sans Mono', 'DejaVuSansMono']
  }
];

/* The text on a page, by the web font it is set in. */
const CORPUS = (webs) => `(() => {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const el = node.parentElement;
    if (!el || el.closest('script, style, svg')) continue;
    let text = node.data.replace(/\\s+/g, ' ');
    if (!text.trim()) continue;
    const style = getComputedStyle(el);
    const family = style.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (!${JSON.stringify(webs)}.includes(family)) continue;
    if (style.textTransform === 'uppercase') text = text.toUpperCase();
    out.push([family, text]);
  }
  return out;
})()`;

const MEASURE = (faces, corpus) => `(async () => {
  const faces = ${JSON.stringify(faces)};
  const corpus = ${JSON.stringify(corpus)};
  const ctx = document.createElement('canvas').getContext('2d');
  const out = [];
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    const probe = new FontFace('probe' + i, 'local("' + face.measure + '")', { weight: face.weight.join(' ') });
    try { await probe.load(); } catch (error) { out.push({ missing: face.measure }); continue; }
    document.fonts.add(probe);
    let web = 0, local = 0, characters = 0;
    for (const [family, string] of corpus) {
      if (family !== face.web) continue;
      await document.fonts.load(face.at + ' 100px "' + face.web + '"', string);
      ctx.font = face.at + ' 100px "' + face.web + '"';
      web += ctx.measureText(string).width;
      ctx.font = face.at + ' 100px "probe' + i + '"';
      local += ctx.measureText(string).width;
      characters += string.length;
    }
    /* At a size of 2048 the metrics come back in the font's own units, or
       finer. All three web fonts have no line gap. */
    ctx.font = '400 2048px "' + face.web + '"';
    const box = ctx.measureText('x');
    out.push({ ratio: web / local, characters, ascent: box.fontBoundingBoxAscent / 2048, descent: box.fontBoundingBoxDescent / 2048 });
  }
  return out;
})()`;

/* The characters a WOFF2 file has glyphs for. A WOFF2 file is a header, a list
   of the font's tables, and then all the tables in one Brotli stream in the
   order listed. The character map is stored as it is in any other font. */
function characterMap(buffer) {
  const count = buffer.readUInt16BE(12);
  const compressedSize = buffer.readUInt32BE(20);
  let at = 48;
  /* UIntBase128: seven bits a byte, the high bit set on all but the last. */
  const number = () => {
    let value = 0, byte;
    do { byte = buffer[at++]; value = value * 128 + (byte & 127); } while (byte & 128);
    return value;
  };
  const tables = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const flags = buffer[at++];
    const known = flags & 63;
    let tag = known;
    if (known === 63) { tag = buffer.toString('latin1', at, at + 4); at += 4; }
    let length = number();
    /* glyf and loca (10 and 11) are transformed unless the version says 3,
       any other table only if the version is not 0. A transformed table is
       listed with its length in the stream as well. */
    const version = flags >> 6;
    if (known === 10 || known === 11 ? version !== 3 : version !== 0) length = number();
    tables.push({ tag, offset, length });
    offset += length;
  }
  const data = brotliDecompressSync(buffer.subarray(at, at + compressedSize));
  /* "cmap" is first in WOFF2's list of known tags. */
  const found = tables.find((table) => table.tag === 0 || table.tag === 'cmap');
  const cmap = data.subarray(found.offset, found.offset + found.length);

  const codes = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const start = cmap.readUInt32BE(8 + i * 8);
    const format = cmap.readUInt16BE(start);
    if (format === 4) {
      const span = cmap.readUInt16BE(start + 6);
      const ends = start + 14, starts = ends + span + 2;
      const deltas = starts + span, offsets = deltas + span;
      for (let s = 0; s < span; s += 2) {
        const first = cmap.readUInt16BE(starts + s), last = cmap.readUInt16BE(ends + s);
        const delta = cmap.readUInt16BE(deltas + s), rangeOffset = cmap.readUInt16BE(offsets + s);
        for (let code = first; code <= last && code !== 0xFFFF; code++) {
          let glyph = rangeOffset ? cmap.readUInt16BE(offsets + s + rangeOffset + (code - first) * 2) : code;
          if (!rangeOffset || glyph) glyph = (glyph + delta) & 0xFFFF;
          if (glyph) codes.add(code);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < cmap.readUInt32BE(start + 12); g++) {
        const group = start + 16 + g * 12;
        for (let code = cmap.readUInt32BE(group); code <= cmap.readUInt32BE(group + 4); code++) codes.add(code);
      }
    }
  }
  /* Control codes draw nothing in any face. */
  return [...codes].filter((code) => code >= 0x20).sort((a, b) => a - b);
}

const percent = (value) => `${(value * 100).toFixed(2)}%`;

function rule(face, m, range) {
  const [from, to] = face.weight;
  const src = face.src.map((name) => `local('${name}')`);
  const lines = [];
  for (let i = 0; i < src.length; i += 3) lines.push(src.slice(i, i + 3).join(', '));
  return [
    '@font-face {',
    `  font-family: '${face.family}';`,
    `  font-weight: ${from} ${to};`,
    `  src: ${lines.join(',\n       ')};`,
    `  size-adjust: ${percent(m.ratio)};`,
    `  ascent-override: ${percent(m.ascent / m.ratio)};`,
    `  descent-override: ${percent(m.descent / m.ratio)};`,
    '  line-gap-override: 0%;',
    `  unicode-range: ${range};`,
    '}'
  ].join('\n');
}

async function measure() {
  const server = await startServer({ root: ROOT, maxAge: 0 });
  const browser = await launch();
  try {
    const { browserContextId } = await browser.client.send('Target.createBrowserContext');
    const { targetId } = await browser.client.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await browser.client.send('Target.attachToTarget', { targetId, flatten: true });
    const session = browser.client.session(sessionId);
    await session.send('Page.enable');
    const open = async (page) => {
      const loaded = session.waitFor('Page.loadEventFired', 60000);
      await session.send('Page.navigate', { url: `${server.origin}/${page}` });
      await loaded;
      await evaluate(session, 'document.fonts.ready.then(() => true)');
      await sleep(200);
    };

    const webs = [...new Set(FACES.map((face) => face.web))];
    const corpus = [];
    const pages = (await readdir(ROOT)).filter((name) => name.endsWith('.html')).sort();
    for (const page of pages) {
      await open(page);
      corpus.push(...await evaluate(session, CORPUS(webs)));
    }
    await open('index.html');
    return await evaluate(session, MEASURE(FACES, corpus));
  } finally {
    await browser.close();
    await server.close();
  }
}

function unicodeRange(codes) {
  const hex = (code) => code.toString(16).toUpperCase().padStart(4, '0');
  const ranges = [];
  let first = codes[0], last = codes[0];
  for (const code of [...codes.slice(1), null]) {
    if (code === last + 1) { last = code; continue; }
    ranges.push(first === last ? `U+${hex(first)}` : `U+${hex(first)}-${hex(last)}`);
    first = last = code;
  }
  const lines = [];
  for (let i = 0; i < ranges.length; i += 6) lines.push(ranges.slice(i, i + 6).join(', '));
  return lines.join(',\n       ');
}

const measured = await measure();
const absent = [...new Set(measured.filter((m) => m.missing).map((m) => m.missing))];
if (absent.length) {
  console.error(`Not installed on this machine, so not measured: ${absent.join(', ')}.`);
  process.exit(1);
}
const ranges = {};
for (const [web, file] of Object.entries(FILES)) ranges[web] = unicodeRange(characterMap(await readFile(join(ROOT, file))));
const rules = FACES.map((face, i) => rule(face, measured[i], ranges[face.web]));

if (process.argv.includes('--check')) {
  const css = (await readFile(join(ROOT, 'design_language.css'), 'utf8')).replace(/\r\n/g, '\n');
  /* Everything but the percentages has to be as printed. The percentages get
     some room, because size-adjust is measured on the showcase pages' own
     text, and rewording a sentence moves it in the second decimal place. */
  const percentages = /\d+\.\d+(?=%)/g;
  const shape = (text) => text.replace(percentages, '#');
  const numbers = (text) => (text.match(percentages) || []).map(Number);
  const written = css.match(/@font-face \{[^}]*size-adjust[^}]*\}/g) || [];
  const stale = FACES.filter((face, i) => !written.some((block) =>
    shape(block) === shape(rules[i]) &&
    numbers(block).every((value, n) => Math.abs(value - numbers(rules[i])[n]) <= TOLERANCE)));
  for (const face of stale) console.error(`design_language.css: the rule for '${face.family}' ${face.weight.join(' ')} is not what is measured here.`);
  if (stale.length) { console.error('Run "node tools/font-fallbacks.mjs" and paste its output in.'); process.exit(1); }
  console.log('The fallback faces in design_language.css match the fonts.');
} else {
  console.log(rules.join('\n'));
  console.error('\n' + FACES.map((face, i) =>
    `${face.family} ${face.weight.join('-')}: ${percent(measured[i].ratio)} of ${face.measure}, from ${measured[i].characters} characters`).join('\n'));
}
