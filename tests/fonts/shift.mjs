#!/usr/bin/env node
/* How much each showcase page moves when its web fonts arrive late, at a
   range of screen widths.

     node tests/fonts/shift.mjs                    every page, every width
     node tests/fonts/shift.mjs --pages forms,data
     node tests/fonts/shift.mjs --root <folder>    another copy of the kit, such
                                                   as an older commit's

   The fonts are held back until the page has been drawn in its fallback
   faces, then let through, and the figure is Chrome's own layout shift score
   for what happens (the CLS of tests/perf, where over 0.1 is too much). No
   network or CPU is slowed down, so nothing depends on timing: this is what a
   visitor sees whenever the fonts lose the race with first paint.

   Run it after changing a font, a fallback face or a --font-* token. It needs
   Node 22+ and Chrome or Edge. The fallback faces are fonts installed on the
   machine, so the figures are for the platform it runs on. */

import { readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, launch, sleep } from '../perf/harness/browser.mjs';
import { startServer } from '../perf/harness/server.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIZES = [[360, 800], [375, 812], [390, 844], [412, 915], [430, 932], [768, 1024], [1350, 940]];

const option = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? null : process.argv[at + 1];
};
const root = resolve(option('root') || REPO);
const pages = option('pages')
  ? option('pages').split(',').map((name) => name.replace(/\.html$/, ''))
  : (await readdir(root)).filter((name) => name.endsWith('.html')).map((name) => name.slice(0, -5)).sort();

const OBSERVE = `
  window.__shifts = [];
  new PerformanceObserver((list) => list.getEntries().forEach((entry) => {
    if (!entry.hadRecentInput) window.__shifts.push({ at: entry.startTime, value: entry.value });
  })).observe({ type: 'layout-shift', buffered: true });`;

const server = await startServer({ root, maxAge: 0 });
const browser = await launch();

/* A fresh tab in a fresh context each time, so the fonts are never cached. */
async function measure(page, [width, height]) {
  const { browserContextId } = await browser.client.send('Target.createBrowserContext');
  const { targetId } = await browser.client.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await browser.client.send('Target.attachToTarget', { targetId, flatten: true });
  const session = browser.client.session(sessionId);
  const held = [];
  let holding = true;
  const release = (requestId) => session.send('Fetch.continueRequest', { requestId });
  const stop = session.onEvent((message) => {
    if (message.method !== 'Fetch.requestPaused') return;
    if (holding) held.push(message.params.requestId);
    else release(message.params.requestId);
  });
  try {
    await session.send('Page.enable');
    await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await session.send('Fetch.enable', { patterns: [{ urlPattern: '*.woff2' }] });
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVE });
    await session.send('Page.navigate', { url: `${server.origin}/${page}.html` });
    /* Long enough for the page to be drawn and its script to have finished. */
    await sleep(1200);
    const releasedAt = await evaluate(session, 'performance.now()');
    holding = false;
    await Promise.all(held.map(release));
    await sleep(100);
    await evaluate(session, 'document.fonts.ready.then(() => true)');
    await sleep(500);
    const shifts = await evaluate(session, 'window.__shifts');
    return shifts.filter((s) => s.at >= releasedAt).reduce((sum, s) => sum + s.value, 0);
  } finally {
    stop();
    await browser.client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}

const rows = [];
try {
  for (const page of pages) {
    const row = [];
    for (const size of SIZES) row.push(await measure(page, size));
    rows.push([page, row]);
    console.log(`${page.padEnd(16)}${row.map((v) => v.toFixed(3).padStart(7)).join('')}`);
  }
} finally {
  await browser.close();
  await server.close();
}

const all = rows.flatMap(([, row]) => row);
console.log(`${'width'.padEnd(16)}${SIZES.map(([w]) => String(w).padStart(7)).join('')}`);
console.log(`\n${all.length} page-and-width pairs: ${all.filter((v) => v >= 0.001).length} move (0.001 or more), ` +
  `${all.filter((v) => v > 0.1).length} over 0.1, worst ${Math.max(...all).toFixed(3)}, sum ${all.reduce((a, b) => a + b, 0).toFixed(3)}`);
