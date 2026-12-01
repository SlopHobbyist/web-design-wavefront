#!/usr/bin/env node
/* Where a page's style and layout time goes, from a Chrome trace.

     node tests/perf/profile-style.mjs [--pages a,b] [--cpu 4] [--runs 3]
                                       [--selectors] [--kit source|min]
                                       [--attr 'data-x="y"'] [--json out.json]

   Loads each page at the desktop viewport with the CPU slowed down, records a
   trace, and reports main-thread time by kind (style recalculation, layout,
   script, paint) together with the largest single style and layout passes.

   --selectors also records Chrome's CSS selector statistics (the trace
   category behind DevTools' "Enable CSS selector stats") and ranks the
   stylesheet's selectors by the time spent matching them. Recording them
   slows style recalculation down several times over, so read that table for
   which selectors cost the most relative to each other, and the first table
   for how long things take.

   --attr adds an attribute to every page's <html>, for an A/B run such as
   --attr 'data-scrollbar="off"'. --root serves the pages from another
   directory, such as a copy of the repository with one change in it. */

import { launch, evaluate, sleep } from './harness/browser.mjs';
import { startServer } from './harness/server.mjs';
import { readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

const options = parseArgs(process.argv.slice(2));
const ROOT = options.root ? resolve(String(options.root)) : REPO;
const cpu = Number(options.cpu || 4);
const runs = Number(options.runs || 3);
const kit = options.kit || 'min';

async function pages() {
  if (options.pages) return String(options.pages).split(',').map((p) => p.endsWith('.html') ? p : `${p}.html`);
  return (await readdir(ROOT)).filter((f) => f.endsWith('.html')).sort();
}

const BASE_CATEGORIES = [
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'blink',
  'v8.execute'
];

async function trace(client, url, withSelectors) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
  const session = client.session(sessionId);
  await session.send('Page.enable');
  await session.send('Emulation.setDeviceMetricsOverride', { width: 1350, height: 940, deviceScaleFactor: 1, mobile: false });
  if (cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });

  const events = [];
  const stop = client.onEvent((message) => {
    if (message.method === 'Tracing.dataCollected') events.push(...message.params.value);
  });
  const categories = withSelectors ? [...BASE_CATEGORIES, 'disabled-by-default-blink.debug'] : BASE_CATEGORIES;
  await client.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: categories, recordMode: 'recordAsMuchAsPossible' }
  });

  const loaded = session.waitFor('Page.loadEventFired', 60000);
  await session.send('Page.navigate', { url });
  await loaded;
  /* The kit re-measures on load and when fonts land; let that finish. */
  await evaluate(session, 'document.fonts ? document.fonts.ready.then(() => true) : true');
  await sleep(1500);

  const done = client.waitFor('Tracing.tracingComplete', null, 60000);
  await client.send('Tracing.end');
  await done;
  stop();
  await client.send('Target.closeTarget', { targetId }).catch(() => {});
  await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  return events;
}

/* The renderer main thread of the page: the CrRendererMain thread that ran
   the most ParseHTML. */
function mainThread(events) {
  const names = new Map();
  for (const e of events) {
    if (e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain') names.set(`${e.pid}:${e.tid}`, true);
  }
  const counts = new Map();
  for (const e of events) {
    const key = `${e.pid}:${e.tid}`;
    if (names.has(key) && e.name === 'ParseHTML') counts.set(key, (counts.get(key) || 0) + 1);
  }
  let best = null, n = -1;
  for (const [key, c] of counts) if (c > n) { best = key; n = c; }
  return best;
}

const KINDS = {
  style: ['UpdateLayoutTree', 'RecalculateStyles', 'ScheduleStyleRecalculation'],
  layout: ['Layout'],
  prepaint: ['PrePaint'],
  paint: ['Paint', 'PaintImage', 'RasterTask', 'Layerize', 'UpdateLayer', 'UpdateLayerTree', 'Commit'],
  parseCSS: ['ParseAuthorStyleSheet'],
  parseHTML: ['ParseHTML'],
  script: ['EvaluateScript', 'v8.compile', 'v8.evaluateModule', 'FunctionCall', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'v8.run', 'RunMicrotasks']
};
const KIND_OF = new Map();
for (const [kind, names] of Object.entries(KINDS)) for (const name of names) KIND_OF.set(name, kind);

/* Self time per kind, from the complete ('X') and begin/end ('B'/'E') events
   of one thread. Nested events of a different kind are subtracted from their
   parent, so a style recalc forced from script counts as style. */
function selfTimes(events, thread) {
  const list = [];
  const open = [];
  for (const e of events) {
    if (`${e.pid}:${e.tid}` !== thread) continue;
    if (e.ph === 'X' && e.dur !== undefined) list.push({ name: e.name, ts: e.ts, end: e.ts + e.dur, args: e.args });
    else if (e.ph === 'B') open.push({ name: e.name, ts: e.ts, args: e.args });
    else if (e.ph === 'E') {
      for (let i = open.length - 1; i >= 0; i--) {
        if (open[i].name === e.name) {
          const b = open.splice(i, 1)[0];
          list.push({ name: b.name, ts: b.ts, end: e.ts, args: { ...b.args, ...(e.args || {}) } });
          break;
        }
      }
    }
  }
  list.sort((a, b) => a.ts - b.ts || b.end - a.end);
  const totals = {};
  const passes = { style: [], layout: [] };
  const stack = [];
  const credit = (node) => {
    const kind = KIND_OF.get(node.name);
    if (!kind) return;
    const self = (node.end - node.ts) - node.childKnown;
    totals[kind] = (totals[kind] || 0) + self / 1000;
  };
  for (const node of list) {
    node.childKnown = 0;
    while (stack.length && stack[stack.length - 1].end <= node.ts) credit(stack.pop());
    /* A child of a known kind takes its time away from a known parent;
       unknown wrappers (RunTask and the like) are transparent. */
    if (KIND_OF.has(node.name)) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (KIND_OF.has(stack[i].name)) { stack[i].childKnown += node.end - node.ts; break; }
      }
    }
    if (node.name === 'UpdateLayoutTree') passes.style.push({ ts: node.ts, ms: (node.end - node.ts) / 1000, elements: node.args?.elementCount ?? node.args?.data?.elementCount });
    if (node.name === 'Layout') passes.layout.push({ ts: node.ts, ms: (node.end - node.ts) / 1000, dirty: node.args?.beginData?.dirtyObjects, total: node.args?.beginData?.totalObjects });
    stack.push(node);
  }
  while (stack.length) credit(stack.pop());
  return { totals, passes };
}

function selectorStats(events, thread) {
  const by = new Map();
  for (const e of events) {
    if (`${e.pid}:${e.tid}` !== thread) continue;
    const timings = e.args?.selector_stats?.selector_timings;
    if (!timings) continue;
    for (const t of timings) {
      const row = by.get(t.selector) || { selector: t.selector, us: 0, attempts: 0, matches: 0, fastRejects: 0 };
      row.us += t['elapsed (us)'] ?? t.elapsed ?? 0;
      row.attempts += t.match_attempts || 0;
      row.matches += t.match_count || 0;
      row.fastRejects += t.fast_reject_count || 0;
      by.set(t.selector, row);
    }
  }
  return [...by.values()].sort((a, b) => b.us - a.us);
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const f = (x) => x === undefined || x === null ? '–' : x.toFixed(1);

const server = await startServer({ root: ROOT, compression: 'gzip' });
if (options.attr) server.state.htmlAttribute = String(options.attr);
const browser = await launch({ browser: options.browser, headless: !options.headed });
const out = { cpu, runs, kit, attr: options.attr || null, version: browser.version, pages: [] };

try {
  for (const page of await pages()) {
    const url = `${server.origin}/${page}?kit=${kit}`;
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const events = await trace(browser.client, url, false);
      const thread = mainThread(events);
      samples.push(selfTimes(events, thread));
    }
    const kinds = [...new Set(samples.flatMap((s) => Object.keys(s.totals)))];
    const totals = Object.fromEntries(kinds.map((k) => [k, median(samples.map((s) => s.totals[k] || 0))]));
    /* Passes from the run whose style total is the median. */
    const mid = [...samples].sort((a, b) => (a.totals.style || 0) - (b.totals.style || 0))[samples.length >> 1];
    const entry = { page, totals, passes: mid.passes };

    console.log(`\n## ${page}  (${cpu}x CPU, median of ${runs})`);
    console.log(Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f(v)}`).join(' · '));
    const top = (list, n) => [...list].sort((a, b) => b.ms - a.ms).slice(0, n);
    const t0 = Math.min(...mid.passes.style.map((p) => p.ts), ...mid.passes.layout.map((p) => p.ts));
    console.log('largest style passes: ' + top(mid.passes.style, 5).map((p) => `${f(p.ms)}ms/${p.elements ?? '?'}el @${f((p.ts - t0) / 1000)}`).join(', '));
    console.log('largest layouts:      ' + top(mid.passes.layout, 5).map((p) => `${f(p.ms)}ms/${p.dirty ?? '?'} of ${p.total ?? '?'} @${f((p.ts - t0) / 1000)}`).join(', '));
    console.log(`style passes ${mid.passes.style.length}, layouts ${mid.passes.layout.length}`);

    if (options.selectors) {
      const events = await trace(browser.client, url, true);
      const stats = selectorStats(events, mainThread(events));
      const all = stats.reduce((s, r) => s + r.us, 0);
      entry.selectors = stats.slice(0, 200);
      entry.selectorTotalUs = all;
      console.log(`selector matching (with stats on): ${f(all / 1000)} ms over ${stats.length} selectors`);
      console.log('  us      share  attempts  matches  fastrej  selector');
      for (const r of stats.slice(0, Number(options.top || 30))) {
        console.log(`  ${String(Math.round(r.us)).padStart(6)}  ${(100 * r.us / all).toFixed(1).padStart(5)}%  ${String(r.attempts).padStart(8)}  ${String(r.matches).padStart(7)}  ${String(r.fastRejects).padStart(7)}  ${r.selector.slice(0, 110)}`);
      }
    }
    out.pages.push(entry);
  }
} finally {
  await browser.close();
  await server.close();
}

if (options.json) await writeFile(String(options.json), JSON.stringify(out, null, 2));
