#!/usr/bin/env node
/* Performance benchmark for the kit. No dependencies; needs Node 22+ and a
   Chromium-based browser. See tests/perf/README.md.

     node tests/perf/bench.mjs load      [--pages a,b] [--profiles desktop,fast4g] [--runs 5]
     node tests/perf/bench.mjs runtime   [--pages a,b] [--cpu 4]
     node tests/perf/bench.mjs coverage  [--pages a,b]
     node tests/perf/bench.mjs breakdown [--pages a,b] [--cpu 4] [--runs 5]
     node tests/perf/bench.mjs compare   [--profiles desktop,fast4g,slow4g] [--runs 5]
     node tests/perf/bench.mjs sizes
     node tests/perf/bench.mjs serve     [--port 5510] [--compression gzip|br|none]

   Common options:
     --preload                      load only: serve each page with the three font
                                    preload tags README.md documents
     --kit source|min               which of the kit's files the pages are served
                                    against: the full ones or the minified ones.
                                    Default: whichever each page links on disk
     --browser chrome|edge|<path>   which Chromium to drive (default chrome)
     --compression gzip|br|none     how the server compresses (default gzip)
     --out <file>                   where to write the JSON (default results/<mode>.json)
     --headed                       show the browser window */

import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './harness/browser.mjs';
import { compress, startServer } from './harness/server.mjs';
import {
  PROFILES, measureCoverage, measureInteractions, measureLoad, measureScroll
} from './harness/measure.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

/* ------------------------------------------------------------------ options */
function parseArgs(argv) {
  const options = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { options._.push(arg); continue; }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) options[key] = true;
    else { options[key] = next; i++; }
  }
  return options;
}

async function kitPages() {
  return (await readdir(ROOT)).filter((name) => name.endsWith('.html')).sort();
}

/* "forms" and "forms.html" both mean the kit page; anything with a slash is a
   path from the repository root, which is how the comparison pages are named. */
async function resolvePages(value) {
  if (!value || value === true) return kitPages();
  return String(value).split(',').map((name) => {
    name = name.trim();
    if (name.includes('/')) return name.endsWith('/') ? name + 'index.html' : name;
    return name.endsWith('.html') ? name : name + '.html';
  });
}

function resolveProfiles(value, fallback) {
  const names = (value && value !== true ? String(value) : fallback).split(',').map((n) => n.trim());
  for (const name of names) {
    if (!PROFILES[name]) throw new Error(`Unknown profile "${name}". Known: ${Object.keys(PROFILES).join(', ')}`);
  }
  return names;
}

/* With --kit every page is asked for with ?kit=source or ?kit=min, which has
   the server point its two tags at the full files or the minified ones. */
function kitQuery(options) {
  const kit = options.kit === true ? undefined : options.kit;
  if (!kit) return '';
  if (kit !== 'source' && kit !== 'min') throw new Error(`--kit takes "source" or "min", not "${kit}".`);
  if (kit === 'min') {
    for (const file of ['design_language.min.css', 'design_language.min.js']) {
      if (!existsSync(join(ROOT, file))) throw new Error(`${file} is missing. Run "node tools/minify.mjs" first.`);
    }
  }
  return `?kit=${kit}`;
}

const kitName = (query) => (query ? (query.endsWith('min') ? 'minified' : 'source') : 'as each page links it');

/* -------------------------------------------------------------------- stats */
const median = (values) => {
  const sorted = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function summarise(runs) {
  const out = {};
  const sample = runs[0];
  for (const key of Object.keys(sample)) {
    if (typeof sample[key] !== 'number' && sample[key] !== null) continue;
    const values = runs.map((run) => run[key]).filter((v) => typeof v === 'number');
    if (!values.length) { out[key] = null; continue; }
    out[key] = { median: median(values), min: Math.min(...values), max: Math.max(...values) };
  }
  return out;
}

const ms = (value) => value === null || value === undefined ? '–' : String(Math.round(value));
const kb = (bytes) => bytes === null || bytes === undefined ? '–' : (bytes / 1024).toFixed(1);
const mid = (stat) => stat ? stat.median : null;

function table(headers, rows) {
  const lines = [
    '| ' + headers.join(' | ') + ' |',
    '| ' + headers.map((h, i) => (i === 0 ? '---' : '---:')).join(' | ') + ' |'
  ];
  for (const row of rows) lines.push('| ' + row.join(' | ') + ' |');
  return lines.join('\n');
}

async function save(options, mode, data) {
  const file = resolve(options.out && options.out !== true ? options.out : join(HERE, 'results', `${mode}.json`));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1));
  console.log(`\nWrote ${file}`);
}

async function environment(browser, options) {
  const os = await import('node:os');
  return {
    date: new Date().toISOString(),
    browser: browser ? browser.version : null,
    cpu: os.cpus()[0]?.model.trim(),
    cores: os.cpus().length,
    platform: `${os.platform()} ${os.release()}`,
    node: process.version,
    compression: options.compression || 'gzip'
  };
}

/* --------------------------------------------------------------------- load */
async function runLoad(options) {
  const pages = await resolvePages(options.pages);
  const profiles = resolveProfiles(options.profiles, 'desktop,fast4g');
  const runs = Number(options.runs || 5);
  const server = await startServer({ root: ROOT, compression: options.compression || 'gzip' });
  const browser = await launch({ browser: options.browser, headless: !options.headed });
  const kit = kitQuery(options);
  const query = options.preload ? `${kit ? `${kit}&` : '?'}preload=fonts` : kit;
  const results = {
    mode: 'load', env: await environment(browser, options), kit: kitName(kit), preload: Boolean(options.preload),
    runs, profiles: {}, entries: []
  };

  try {
    for (const name of profiles) {
      const profile = PROFILES[name];
      results.profiles[name] = profile.label;
      for (const page of pages) {
        const cold = [], warm = [];
        for (let i = 0; i < runs; i++) {
          server.setFlaky(profile.flaky ? { ...profile.flaky, seed: profile.flaky.seed + i } : null);
          const result = await measureLoad(browser.client, `${server.origin}/${page}${query}`, profile);
          cold.push(result.cold);
          if (result.warm) warm.push(result.warm);
          process.stdout.write('.');
        }
        const entry = {
          page, profile: name,
          cold: summarise(cold),
          warm: warm.length ? summarise(warm) : null,
          bytesByKind: cold[0].bytesByKind,
          lcpElement: cold[0].lcpElement,
          resources: cold[0].resources
        };
        results.entries.push(entry);
        console.log(` ${name} ${page}  FCP ${ms(mid(entry.cold.fcp))}  LCP ${ms(mid(entry.cold.lcp))}  ` +
          `TBT ${ms(mid(entry.cold.tbt))}  load ${ms(mid(entry.cold.load))}  ` +
          `${kb(mid(entry.cold.transferBytes))} KB`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }

  for (const name of profiles) {
    console.log(`\n### ${PROFILES[name].label} — cold cache, median of ${runs}\n`);
    console.log(table(
      ['Page', 'Requests', 'Transfer KB', 'FCP ms', 'LCP ms', 'Fonts in ms', 'Load ms', 'TBT ms', 'Longest task ms', 'Script ms', 'Style+layout ms', 'CLS', 'Heap MB'],
      results.entries.filter((e) => e.profile === name).map((e) => [
        e.page, mid(e.cold.requests), kb(mid(e.cold.transferBytes)), ms(mid(e.cold.fcp)), ms(mid(e.cold.lcp)),
        ms(mid(e.cold.fontsDone)), ms(mid(e.cold.load)), ms(mid(e.cold.tbt)), ms(mid(e.cold.longestTask)),
        ms(mid(e.cold.scriptMs)), ms(mid(e.cold.styleMs) + mid(e.cold.layoutMs)),
        (mid(e.cold.cls) ?? 0).toFixed(3), (mid(e.cold.heapBytes) / 1048576).toFixed(1)
      ])
    ));
    console.log(`\n### ${PROFILES[name].label} — warm cache, median of ${runs}\n`);
    console.log(table(
      ['Page', 'FCP ms', 'LCP ms', 'Load ms', 'TBT ms', 'Script ms', 'Style+layout ms'],
      results.entries.filter((e) => e.profile === name && e.warm).map((e) => [
        e.page, ms(mid(e.warm.fcp)), ms(mid(e.warm.lcp)), ms(mid(e.warm.load)), ms(mid(e.warm.tbt)),
        ms(mid(e.warm.scriptMs)), ms(mid(e.warm.styleMs) + mid(e.warm.layoutMs))
      ])
    ));
  }
  await save(options, 'load', results);
}

/* ------------------------------------------------------------------ runtime */
async function runRuntime(options) {
  const pages = await resolvePages(options.pages || 'index,forms,interactions,patterns');
  const cpu = Number(options.cpu || 4);
  const runs = Number(options.runs || 3);
  const profile = { ...PROFILES.desktop, cpu, label: `Desktop viewport, ${cpu}x CPU` };
  const steps = [
    { name: 'Toggle theme', selector: '[data-theme-toggle]' },
    { name: 'Toggle theme back', selector: '[data-theme-toggle]' },
    { name: 'Open drawer', selector: '[data-drawer-open]' }
  ];
  const server = await startServer({ root: ROOT, compression: options.compression || 'gzip' });
  const browser = await launch({ browser: options.browser, headless: !options.headed });
  const query = kitQuery(options);
  const results = {
    mode: 'runtime', env: await environment(browser, options), kit: kitName(query),
    profile: profile.label, runs, entries: []
  };

  try {
    for (const variant of ['kit', 'no-scrollbars']) {
      /* The second pass turns the kit's drawn scrollbars off with its own
         opt-out attribute, to show what share of the cost is theirs. */
      server.state.htmlAttribute = variant === 'no-scrollbars' ? 'data-scrollbar="off"' : null;
      for (const page of pages) {
        const url = `${server.origin}/${page}${query}`;
        const scrolls = [], clicks = [];
        for (let i = 0; i < runs; i++) {
          scrolls.push(await measureScroll(browser.client, url, profile));
          clicks.push(await measureInteractions(browser.client, url, profile, steps));
          process.stdout.write('.');
        }
        const interactions = steps.map((step, index) => {
          const samples = clicks.map((run) => run[index]).filter((s) => s && !s.missing);
          return samples.length ? { name: step.name, ...summarise(samples) } : { name: step.name, missing: true };
        });
        results.entries.push({ page, variant, scroll: summarise(scrolls), interactions });
        console.log(` ${variant} ${page}`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(`\n### Scrolling top to bottom — ${profile.label}, median of ${runs}\n`);
  console.log(table(
    ['Page', 'Variant', 'Scrollbars', 'Page height px', 'Frame median ms', 'Frame p95 ms', 'Frames > 25ms', 'Script ms/frame', 'Style ms/frame', 'Layout ms/frame'],
    results.entries.map((e) => [
      e.page, e.variant, mid(e.scroll.scrollbars), mid(e.scroll.pageHeight),
      mid(e.scroll.frameMedian).toFixed(1), mid(e.scroll.frameP95).toFixed(1), mid(e.scroll.slowFrames),
      mid(e.scroll.scriptPerFrame).toFixed(2), mid(e.scroll.stylePerFrame).toFixed(2), mid(e.scroll.layoutPerFrame).toFixed(2)
    ])
  ));
  console.log(`\n### Interactions — ${profile.label}, median of ${runs}\n`);
  const rows = [];
  for (const e of results.entries) {
    for (const step of e.interactions) {
      if (step.missing) continue;
      rows.push([e.page, e.variant, step.name, ms(mid(step.inp)), ms(mid(step.scriptMs)), ms(mid(step.styleMs)), ms(mid(step.layoutMs))]);
    }
  }
  console.log(table(['Page', 'Variant', 'Interaction', 'To next paint ms', 'Script ms', 'Style ms', 'Layout ms'], rows));
  await save(options, 'runtime', results);
}

/* ----------------------------------------------------------------- coverage */
async function runCoverage(options) {
  const pages = await resolvePages(options.pages);
  const server = await startServer({ root: ROOT, compression: 'none' });
  const browser = await launch({ browser: options.browser, headless: !options.headed });
  const query = kitQuery(options);
  const results = {
    mode: 'coverage', env: await environment(browser, options), kit: kitName(query), entries: []
  };
  /* Across every page measured: what no page needed in order to load. */
  const union = { js: new Map(), css: new Map() };
  const asset = (path) => /\.(m?js|css)$/.test(path);

  try {
    for (const page of pages) {
      const { js, css } = await measureCoverage(browser.client, `${server.origin}/${page}${query}`, PROFILES.desktop);
      const entry = { page, js: [], css: [] };
      for (const script of js) {
        const path = new URL(script.url).pathname;
        /* Inline scripts in the page itself are not the kit's. */
        if (!asset(path)) continue;
        const used = script.used.reduce((sum, bit) => sum + bit, 0);
        entry.js.push({ path, bytes: script.length, used });
        const seen = union.js.get(path);
        if (!seen) union.js.set(path, { length: script.length, used: Uint8Array.from(script.used) });
        else for (let i = 0; i < Math.min(seen.used.length, script.used.length); i++) seen.used[i] |= script.used[i];
      }
      for (const sheet of css) {
        const path = new URL(sheet.url).pathname;
        if (!asset(path)) continue;
        const used = sheet.rules.filter((rule) => rule.used);
        entry.css.push({
          path, bytes: sheet.length, totalRules: sheet.totalRules, usedRules: used.length,
          usedBytes: used.reduce((sum, rule) => sum + rule.end - rule.start, 0)
        });
        const seen = union.css.get(path) || { length: sheet.length, totalRules: sheet.totalRules, rules: new Map() };
        for (const rule of used) seen.rules.set(`${rule.start}-${rule.end}`, rule.end - rule.start);
        union.css.set(path, seen);
      }
      results.entries.push(entry);
      process.stdout.write('.');
    }
  } finally {
    await browser.close();
    await server.close();
  }

  results.union = {
    js: [...union.js].map(([path, seen]) => ({
      path, bytes: seen.length, used: seen.used.reduce((sum, bit) => sum + bit, 0)
    })),
    css: [...union.css].map(([path, seen]) => ({
      path, bytes: seen.length, totalRules: seen.totalRules, usedRules: seen.rules.size,
      usedBytes: [...seen.rules.values()].reduce((sum, bytes) => sum + bytes, 0)
    }))
  };

  const pct = (part, whole) => whole ? `${Math.round(100 * part / whole)}%` : '–';
  const sum = (list, key) => list.reduce((total, item) => total + (item[key] || 0), 0);
  console.log('\n\n### Used on load (nothing clicked)\n');
  console.log(table(
    ['Page', 'JS KB', 'JS run KB', 'JS run', 'CSS rules', 'CSS rules matched', 'Rules matched', 'CSS KB', 'Matched rules KB'],
    results.entries.map((e) => [
      e.page, kb(sum(e.js, 'bytes')), kb(sum(e.js, 'used')), pct(sum(e.js, 'used'), sum(e.js, 'bytes')),
      sum(e.css, 'totalRules'), sum(e.css, 'usedRules'), pct(sum(e.css, 'usedRules'), sum(e.css, 'totalRules')),
      kb(sum(e.css, 'bytes')), kb(sum(e.css, 'usedBytes'))
    ])
  ));
  console.log('\n### Used by at least one of the pages above\n');
  console.log(table(['File', 'Used'], [
    ...results.union.js.map((s) => [s.path, `${pct(s.used, s.bytes)} of ${kb(s.bytes)} KB run`]),
    ...results.union.css.map((s) => [s.path, `${s.usedRules} of ${s.totalRules} rules matched (${pct(s.usedRules, s.totalRules)})`])
  ]));
  await save(options, 'coverage', results);
}

/* ---------------------------------------------------------------- breakdown */
/* Where the script's start-up time goes, behavior by behavior.

   Two passes. The first times the script as it ships, for the totals: its
   run to its last line, plus the task after it in which it reads what the
   behaviors left to be measured. The second has that read on the spot, and
   settles layout before each behavior starts, so that the cost of the
   page's first layout — which otherwise lands on whichever behavior happens
   to read a layout property first — is reported on its own line and each
   behavior is charged only for what it does itself. */
async function runBreakdown(options) {
  /* The timing hooks are spliced into the source by name, and the minified
     script has no such names left. So this mode always serves the pages
     against the full files, whatever they link on disk. */
  if (options.kit === 'min') throw new Error('breakdown reads the full script and cannot be run with --kit min.');
  const pages = await resolvePages(options.pages);
  const cpu = Number(options.cpu || 4);
  const runs = Number(options.runs || 5);
  const profile = { ...PROFILES.desktop, cpu, label: `Desktop viewport, ${cpu}x CPU` };
  const server = await startServer({ root: ROOT, compression: options.compression || 'gzip' });
  const browser = await launch({ browser: options.browser, headless: !options.headed });
  const results = { mode: 'breakdown', env: await environment(browser, options), profile: profile.label, runs, entries: [] };

  async function sample(page, mode) {
    server.state.instrument = mode;
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const { cold } = await measureLoad(browser.client, `${server.origin}/${page}?kit=source`, profile, { warm: false });
      samples.push(cold);
      process.stdout.write('.');
    }
    return samples;
  }

  try {
    for (const page of pages) {
      const plain = await sample(page, true);
      const flushed = await sample(page, 'flush');
      const names = [...new Set(flushed.flatMap((s) => (s.behaviorTimes || []).map(([name]) => name)))];
      const total = (s, name, index) => (s.behaviorTimes || [])
        .filter(([n]) => n === name).reduce((sum, row) => sum + row[index], 0);
      const behaviors = names.map((name) => ({
        name,
        /* init() can run more than once on a page; sum within a run. */
        ms: median(flushed.map((s) => total(s, name, 1)))
      })).sort((a, b) => b.ms - a.ms);
      results.entries.push({
        page,
        domNodes: plain[0].domNodes,
        scrollbars: plain[0].scrollbars,
        /* As shipped: top of the script to its last line, plus the task in
           which the queue of its first init is read. */
        scriptRun: median(plain.map((s) => s.scriptRun)),
        /* Time the renderer attributes to JavaScript over the whole load. */
        scriptMs: median(plain.map((s) => s.scriptMs)),
        /* The page's first style and layout pass, forced before any behavior. */
        firstLayout: median(flushed.map((s) => (s.behaviorTimes && s.behaviorTimes[0] ? s.behaviorTimes[0][2] : 0))),
        /* Laying out what the behaviors wrote. Settled after each one here;
           as shipped it is one pass, when the queue below first reads. */
        relayout: median(flushed.map((s) => (s.behaviorTimes || []).slice(1).reduce((sum, row) => sum + row[2], 0) +
          (s.measureTimes || []).reduce((sum, row) => sum + row[2], 0))),
        /* The queue of measurements the behaviors left: its reads, its
           writes and a layout between its stages. The scrollbars' search for
           scrollers runs here, at the last stage. */
        measuring: median(flushed.map((s) => (s.measureTimes || []).reduce((sum, row) => sum + row[1], 0))),
        behaviorsTotal: median(flushed.map((s) => (s.behaviorTimes || []).reduce((sum, row) => sum + row[1], 0))),
        behaviors
      });
    }
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(`\n\n### Script start-up — ${profile.label}, median of ${runs}\n`);
  console.log(table(
    ['Page', 'DOM nodes', 'Script run ms', 'First layout ms', 'Layout of what behaviors wrote ms', 'Measuring ms', 'Behaviors ms', 'Slowest behaviors (ms)'],
    results.entries.map((e) => [
      e.page, e.domNodes, ms(e.scriptRun), ms(e.firstLayout), ms(e.relayout), ms(e.measuring), ms(e.behaviorsTotal),
      e.behaviors.slice(0, 5).map((b) => `${b.name} ${b.ms.toFixed(1)}`).join(', ')
    ])
  ));
  await save(options, 'breakdown', results);
}

/* ------------------------------------------------------------------ compare */
/* The same small application screen built with the kit and with other
   frameworks, each set up the way its own documentation says to. See
   tests/perf/README.md for what is on the page and how each one is built. */
const COMPARE = join(HERE, 'compare');
const CANDIDATES = [
  /* One page, served against the kit's full files and then its minified ones. */
  { key: 'wavefront', name: 'Wavefront', page: 'wavefront/index.html', query: '?kit=source' },
  { key: 'wavefront-min', name: 'Wavefront, minified', page: 'wavefront/index.html', query: '?kit=min' },
  { key: 'bootstrap', name: 'Bootstrap', page: 'bootstrap/index.html', packages: ['bootstrap'] },
  { key: 'materialize', name: 'Materialize', page: 'materialize/index.html', packages: ['@materializecss/materialize'] },
  { key: 'mui', name: 'MUI + React', page: 'mui/dist/index.html', packages: ['@mui/material', 'react'] },
  { key: 'vuetify', name: 'Vuetify + Vue', page: 'vuetify/dist/index.html', packages: ['vuetify', 'vue'] }
];

async function candidateLabel(candidate) {
  if (!candidate.packages) return candidate.name;
  const versions = [];
  for (const name of candidate.packages) {
    const manifest = JSON.parse(await readFile(join(COMPARE, 'node_modules', name, 'package.json'), 'utf8'));
    versions.push(manifest.version);
  }
  const parts = candidate.name.split(' + ');
  return parts.map((part, index) => `${part} ${versions[index]}`).join(' + ');
}

async function runCompare(options) {
  const wanted = options.candidates && options.candidates !== true ? String(options.candidates).split(',') : null;
  const candidates = CANDIDATES.filter((c) => !wanted || wanted.includes(c.key));
  for (const candidate of candidates) {
    if (!existsSync(join(COMPARE, candidate.page))) {
      throw new Error(`${candidate.page} is missing. Run "npm install" and "npm run build" in tests/perf/compare first.`);
    }
    if (candidate.query) kitQuery({ kit: 'min' });
    candidate.label = await candidateLabel(candidate);
  }
  const profiles = resolveProfiles(options.profiles, 'desktop,fast4g,slow4g');
  const runs = Number(options.runs || 5);
  const cpu = Number(options.cpu || 4);
  const steps = [
    { name: 'Open dialog', selector: '#open-dialog' },
    { name: 'Close dialog (Escape)', key: 'Escape' },
    { name: 'Open drawer', selector: '[aria-label="Open navigation"]' }
  ];
  const server = await startServer({ root: ROOT, compression: options.compression || 'gzip' });
  const browser = await launch({ browser: options.browser, headless: !options.headed });
  const results = {
    mode: 'compare', env: await environment(browser, options), runs,
    profiles: {}, entries: [], interactions: []
  };
  const url = (candidate) => `${server.origin}/tests/perf/compare/${candidate.page}${candidate.query || ''}`;

  try {
    for (const name of profiles) {
      const profile = PROFILES[name];
      results.profiles[name] = profile.label;
      /* Round-robin, so a slow minute on the machine is spread across every
         candidate rather than landing on one of them. */
      const cold = new Map(candidates.map((c) => [c.key, []]));
      const warm = new Map(candidates.map((c) => [c.key, []]));
      for (let i = 0; i < runs; i++) {
        for (const candidate of candidates) {
          server.setFlaky(profile.flaky ? { ...profile.flaky, seed: profile.flaky.seed + i } : null);
          const result = await measureLoad(browser.client, url(candidate), profile);
          cold.get(candidate.key).push(result.cold);
          warm.get(candidate.key).push(result.warm);
          process.stdout.write('.');
        }
      }
      for (const candidate of candidates) {
        const first = cold.get(candidate.key)[0];
        results.entries.push({
          candidate: candidate.key, label: candidate.label, profile: name,
          cold: summarise(cold.get(candidate.key)),
          warm: summarise(warm.get(candidate.key)),
          bytesByKind: first.bytesByKind, domNodes: first.domNodes, resources: first.resources
        });
      }
      console.log(` ${name}`);
    }

    const interactionProfile = { ...PROFILES.desktop, cpu, label: `Desktop viewport, ${cpu}x CPU` };
    results.interactionProfile = interactionProfile.label;
    const clicks = new Map(candidates.map((c) => [c.key, []]));
    for (let i = 0; i < runs; i++) {
      for (const candidate of candidates) {
        clicks.get(candidate.key).push(await measureInteractions(browser.client, url(candidate), interactionProfile, steps));
        process.stdout.write('.');
      }
    }
    for (const candidate of candidates) {
      results.interactions.push({
        candidate: candidate.key, label: candidate.label,
        steps: steps.map((step, index) => {
          const samples = clicks.get(candidate.key).map((run) => run[index]).filter((s) => s && !s.missing);
          return samples.length ? { name: step.name, ...summarise(samples) } : { name: step.name, missing: true };
        })
      });
    }
    console.log(' interactions');
  } finally {
    await browser.close();
    await server.close();
  }

  const first = results.entries.filter((e) => e.profile === profiles[0]);
  console.log(`\n### What each candidate sends — ${results.env.compression}, cold cache\n`);
  console.log(table(
    ['Candidate', 'Requests', 'Total KB', 'HTML KB', 'CSS KB', 'JS KB', 'Fonts KB', 'Other KB', 'Uncompressed KB', 'DOM nodes'],
    first.map((e) => [
      e.label, mid(e.cold.requests), kb(mid(e.cold.encodedBytes)), kb(e.bytesByKind.html), kb(e.bytesByKind.css),
      kb(e.bytesByKind.js), kb(e.bytesByKind.font), kb(e.bytesByKind.other), kb(mid(e.cold.decodedBytes)), e.domNodes
    ])
  ));
  for (const name of profiles) {
    console.log(`\n### ${PROFILES[name].label} — median of ${runs}\n`);
    console.log(table(
      ['Candidate', 'FCP ms', 'LCP ms', 'Fonts in ms', 'Load ms', 'TBT ms', 'Longest task ms', 'Script ms', 'Style+layout ms', 'CLS', 'Heap MB', 'Warm LCP ms', 'Warm script ms'],
      results.entries.filter((e) => e.profile === name).map((e) => [
        e.label, ms(mid(e.cold.fcp)), ms(mid(e.cold.lcp)), ms(mid(e.cold.fontsDone)), ms(mid(e.cold.load)),
        ms(mid(e.cold.tbt)), ms(mid(e.cold.longestTask)), ms(mid(e.cold.scriptMs)),
        ms(mid(e.cold.styleMs) + mid(e.cold.layoutMs)), (mid(e.cold.cls) ?? 0).toFixed(3),
        (mid(e.cold.heapBytes) / 1048576).toFixed(1), ms(mid(e.warm.lcp)), ms(mid(e.warm.scriptMs))
      ])
    ));
  }
  console.log(`\n### Interactions — ${results.interactionProfile}, median of ${runs}\n`);
  const rows = [];
  for (const entry of results.interactions) {
    for (const step of entry.steps) {
      if (step.missing) { rows.push([entry.label, step.name, 'not found', '–', '–', '–']); continue; }
      rows.push([entry.label, step.name, ms(mid(step.inp)), ms(mid(step.scriptMs)), ms(mid(step.styleMs)), ms(mid(step.layoutMs))]);
    }
  }
  console.log(table(['Candidate', 'Interaction', 'To next paint ms', 'Script ms', 'Style ms', 'Layout ms'], rows));
  await save(options, 'compare', results);
}

/* -------------------------------------------------------------------- sizes */
async function runSizes(options) {
  const files = [
    'design_language.css', 'design_language.min.css',
    'design_language.js', 'design_language.min.js',
    'assets/fonts/Roboto-400.woff2', 'assets/fonts/Roboto-500.woff2',
    'assets/fonts/Roboto-600.woff2', 'assets/fonts/Roboto-700.woff2',
    'assets/fonts/Sora-400.woff2', 'assets/fonts/Sora-500.woff2',
    'assets/fonts/Sora-600.woff2', 'assets/fonts/Sora-700.woff2',
    'assets/fonts/RobotoMono-400.woff2', 'assets/fonts/RobotoMono-500.woff2',
    'assets/icons.svg'
  ];
  const rows = [];
  const data = [];
  for (const file of files) {
    const raw = await readFile(join(ROOT, file));
    const font = file.endsWith('.woff2');
    const entry = {
      file, raw: raw.length,
      gzip: font ? raw.length : compress(raw, 'gzip').length,
      br: font ? raw.length : compress(raw, 'br').length
    };
    data.push(entry);
    rows.push([file, kb(entry.raw), font ? '–' : kb(entry.gzip), font ? '–' : kb(entry.br)]);
  }
  console.log(table(['File', 'Raw KB', 'gzip -6 KB', 'brotli -11 KB'], rows));
  await save(options, 'sizes', { mode: 'sizes', env: await environment(null, options), files: data });
}

/* -------------------------------------------------------------------- serve */
/* The benchmark's own server, left running, for a tool that brings its own
   browser: Lighthouse, WebPageTest's agent, a phone on the same network
   through a tunnel. It compresses what it sends, which a development server
   usually does not, and an audit run against one of those is mostly a
   measurement of that: it sees the stylesheet at 174 KB where a host that
   compresses sends 28. */
async function runServe(options) {
  const port = options.port === undefined || options.port === true ? 5510 : Number(options.port);
  const compression = options.compression || 'gzip';
  const server = await startServer({ root: ROOT, compression, port });
  /* The log is for the benchmark's byte counts. Nothing reads it here. */
  setInterval(() => { server.state.log.length = 0; }, 60000).unref();
  console.log(`Serving ${ROOT}`);
  console.log(`  ${server.origin}/              compression: ${compression}`);
  console.log(`  ${server.origin}/forms.html?kit=source   the same page against the full files`);
  console.log('Ctrl+C to stop.');
  await new Promise((stop) => process.once('SIGINT', stop));
  await server.close();
}

/* --------------------------------------------------------------------- main */
const options = parseArgs(process.argv.slice(2));
const mode = options._[0] || 'load';
const modes = {
  load: runLoad, runtime: runRuntime, coverage: runCoverage, breakdown: runBreakdown,
  compare: runCompare, sizes: runSizes, serve: runServe
};

if (!modes[mode]) {
  console.error(`Unknown mode "${mode}". Use one of: ${Object.keys(modes).join(', ')}`);
  process.exit(1);
}
modes[mode](options).catch((error) => {
  console.error(error);
  process.exit(1);
});
