#!/usr/bin/env node
/* Does a change to the kit leave every page laid out as it was?

     node tests/perf/compare-layout.mjs --before <dir> [--after <dir>]
       [--pages a,b] [--widths 1350,412] [--rtl] [--kit source|min]
       [--settle 2500] [--show 4] [--unstable]

   --before is a copy of the repository without the change, and --after one
   with it (the working tree, unless given). A copy of the last commit:

     mkdir ../before && git archive HEAD | tar -x -C ../before

   Each page is loaded from both and left to settle, and every element is
   compared: its class, inline style, box, scroll position, value and state
   (aria-pressed, aria-expanded, aria-selected, data-open, hidden). Then each
   popover is opened and closed in turn through its trigger, and compared
   while open: placement, size, what has focus, how many scrollbars are
   drawn, and the same for everything inside it. Then the whole page is
   compared again.

   The first comparison leaves out what is inside a closed popover, because
   a picker's panel is not built until its popover is first opened. The last
   one leaves nothing out.

   The "before" copy is loaded twice. A node that differs between those two
   loads differs for reasons of its own (an animation caught mid-turn, a
   scrollbar caught mid-fade), and is counted apart as unstable, not as a
   difference. --unstable prints those as well.

   Exits 1 if anything differs. What it cannot see: anything that is only
   paint (a color, a shadow), and any state reached other than by opening a
   popover. tests/minify/verify.mjs drives far more states, but compares the
   full files with the minified ones, not one version with another. */

import { readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, launch, sleep } from './harness/browser.mjs';
import { startServer } from './harness/server.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (!arg.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[arg.slice(2)] = true;
  else { args[arg.slice(2)] = next; i++; }
}
if (!args.before || args.before === true) {
  console.error('Give --before <dir>: a copy of the repository without the change. See the top of this file.');
  process.exit(2);
}

const kit = args.kit || 'source';
const widths = String(args.widths || '1350,412').split(',').map(Number);
const settle = Number(args.settle || 2500);
const show = Number(args.show || 4);
const query = `?kit=${kit}${args.rtl ? '&dir=rtl' : ''}`;
const afterRoot = resolve(args.after && args.after !== true ? args.after : REPO);

/* Every element under <body>, one line each. */
const SNAPSHOT = (skipClosedPopovers) => `(() => {
  const skip = ${skipClosedPopovers};
  const round = (n) => Math.round(n * 10) / 10;
  const out = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (skip && el.closest('.popover:not([data-open="true"])')) continue;
    const r = el.getBoundingClientRect();
    out.push([el.tagName, el.getAttribute('class') || '', el.getAttribute('style') || '',
      round(r.left), round(r.top + scrollY), round(r.width), round(r.height),
      el.scrollTop, el.scrollLeft, el.getAttribute('aria-pressed'), el.getAttribute('aria-expanded'),
      el.getAttribute('aria-selected'), el.getAttribute('data-open'), el.hidden,
      el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'OUTPUT' ? el.value : ''].join('|'));
  }
  out.push('DOCUMENT|' + document.documentElement.scrollWidth + '|' + document.documentElement.scrollHeight + '|' + scrollY);
  return out;
})()`;

/* Opens and closes each popover through its trigger. Offsets and not
   bounding boxes, which the opening transition is still scaling. A timer and
   not requestAnimationFrame, which does not fire in a tab that is not in
   front. */
const POPOVERS = `(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const out = [];
  for (const trigger of document.querySelectorAll('[data-popover]')) {
    const pop = document.getElementById(trigger.getAttribute('data-popover'));
    if (!pop) continue;
    trigger.click();
    await wait(150);
    const focus = document.activeElement;
    out.push([pop.id, pop.className, pop.getAttribute('style') || '', pop.offsetWidth, pop.offsetHeight,
      pop.offsetLeft, pop.offsetTop, pop.dataset.open,
      document.querySelectorAll('.scrollbar:not([hidden])').length,
      /* Without the id: generated ids are numbered in the order things happen to be built. */
      focus ? focus.tagName + '.' + focus.className : '',
      ...[...pop.querySelectorAll('*')].map((el) => [el.tagName, el.scrollTop, el.getAttribute('class') || '',
        el.getAttribute('aria-pressed') || '', el.getAttribute('aria-selected') || '',
        el.getAttribute('style') || '', el.offsetWidth + 'x' + el.offsetHeight].join(':'))].join('|'));
    trigger.click();
    await wait(60);
    out.push([pop.id, 'closed', pop.className, pop.getAttribute('style') || '', pop.dataset.open].join('|'));
  }
  return out;
})()`;

async function look(browser, origin, page, width) {
  const client = browser.client;
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
  const session = client.session(sessionId);
  const errors = [];
  const stop = session.onEvent((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails;
      errors.push(detail.exception?.description || detail.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((arg) => arg.value || arg.description).join(' '));
    }
  });
  try {
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    const mobile = width < 600;
    await session.send('Emulation.setDeviceMetricsOverride', { width, height: mobile ? 915 : 940, deviceScaleFactor: 1, mobile });
    const loaded = session.waitFor('Page.loadEventFired', 60000);
    await session.send('Page.navigate', { url: `${origin}/${page}${query}` });
    await loaded;
    await evaluate(session, 'document.fonts ? document.fonts.ready.then(() => true) : true');
    await sleep(settle);
    const settled = await evaluate(session, SNAPSHOT(true));
    const popovers = await evaluate(session, POPOVERS);
    /* Long enough for the last popover's exit and the bars' rest. */
    await sleep(1500);
    const afterwards = await evaluate(session, SNAPSHOT(false));
    return { settled, popovers, afterwards, errors };
  } finally {
    stop();
    await client.send('Target.closeTarget', { targetId }).catch(() => {});
    await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}

function compare(label, before, again, after) {
  if (before.length !== after.length) {
    console.log(`   ${label}: ${before.length} lines before and ${after.length} after, so they cannot be set side by side`);
    return 1;
  }
  let differ = 0, unstable = 0;
  for (let i = 0; i < after.length; i++) {
    if (before[i] === after[i]) continue;
    if (again[i] !== before[i]) {
      unstable++;
      if (args.unstable) console.log(`   ${label} #${i}, unstable\n      before: ${before[i].slice(0, 400)}\n      again:  ${again[i].slice(0, 400)}\n      after:  ${after[i].slice(0, 400)}`);
      continue;
    }
    differ++;
    if (differ <= show) console.log(`   ${label} #${i}\n      before: ${before[i].slice(0, 400)}\n      after:  ${after[i].slice(0, 400)}`);
  }
  if (differ || unstable) console.log(`   ${label}: ${differ} differ, ${unstable} unstable`);
  return differ;
}

const pages = args.pages && args.pages !== true
  ? String(args.pages).split(',').map((p) => p.endsWith('.html') ? p : `${p}.html`)
  : (await readdir(afterRoot)).filter((f) => f.endsWith('.html')).sort();

const beforeServer = await startServer({ root: resolve(args.before) });
const afterServer = await startServer({ root: afterRoot });
const browser = await launch({ browser: args.browser && args.browser !== true ? args.browser : undefined, headless: !args.headed });
let differences = 0;
try {
  for (const page of pages) {
    for (const width of widths) {
      const before = await look(browser, beforeServer.origin, page, width);
      const after = await look(browser, afterServer.origin, page, width);
      const again = await look(browser, beforeServer.origin, page, width);
      console.log(`${page} at ${width}px${args.rtl ? ', right-to-left' : ''}: ${after.settled.length - 1} elements, ${after.popovers.length / 2} popovers`);
      differences += compare('settled', before.settled, again.settled, after.settled);
      differences += compare('popover', before.popovers, again.popovers, after.popovers);
      differences += compare('afterwards', before.afterwards, again.afterwards, after.afterwards);
      for (const error of after.errors) { differences++; console.log(`   error after: ${error}`); }
      if (before.errors.length) console.log(`   ${before.errors.length} error(s) before as well`);
    }
  }
} finally {
  await browser.close();
  await beforeServer.close();
  await afterServer.close();
}
console.log(differences ? `\n${differences} difference(s).` : '\nNo differences.');
process.exit(differences ? 1 : 0);
