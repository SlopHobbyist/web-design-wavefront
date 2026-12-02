#!/usr/bin/env node
/* Start-up runs in two tasks: the behaviors in the first, and what they left
   to be measured in the next (startUp() in design_language.js). This checks
   what a page can see in between, and that anything which measures in
   between has the queue read first.

     node tests/startup/settle.mjs [--browser chrome|edge|<path>] [--headed]

   It serves copies of forms.html with the kit's script moved to the end of
   <body> and a few lines after it that run in the gap: a listener for
   DOMContentLoaded added after the kit's own, which the browser calls in the
   same task. Each copy does one thing there:

     idle      nothing
     click     presses a picker's trigger
     init      calls UI.init(document)
     refresh   calls UI.refreshScrollbars()
     type      types into the auto-growing textarea

   In the gap, every behavior must have run and nothing must have been
   measured. Straight after the one thing, everything must have been. Each
   copy is loaded against the full script and the minified one. The copies
   are written beside forms.html and removed again. Exits 1 on a failure. */

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, launch, sleep } from '../perf/harness/browser.mjs';
import { startServer } from '../perf/harness/server.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args[at + 1]; };

/* What measuring leaves behind: scrollers claimed, bars drawn, the textarea
   given a height in pixels. And what the behaviors leave: triggers bound. */
const LOOK = `function look() {
  return {
    scrollers: document.querySelectorAll('[data-bound-scrollbar]').length,
    bars: document.querySelectorAll('.scrollbar').length,
    triggers: document.querySelectorAll('[data-popover][data-bound-popover]').length,
    textarea: document.getElementById('f-auto').style.height,
    open: document.querySelectorAll('.popover[data-open="true"]').length
  };
}`;

const IN_THE_GAP = {
  idle: '',
  click: `document.querySelector('[data-popover][data-bound-popover]').click();`,
  init: `UI.init(document);`,
  refresh: `UI.refreshScrollbars();`,
  type: `var area = document.getElementById('f-auto');
    area.value = ['one', 'two', 'three', 'four', 'five', 'six'].join(String.fromCharCode(10));
    area.dispatchEvent(new Event('input', { bubbles: true }));`
};

const TAG = '<script src="design_language.min.js" defer></script>';
const source = readFileSync(join(REPO, 'forms.html'), 'utf8');
if (!source.includes(TAG) || !source.includes('id="f-auto"')) {
  console.error('forms.html no longer has the script tag or the textarea this check is built on.');
  process.exit(2);
}

const copies = [];
for (const [name, body] of Object.entries(IN_THE_GAP)) {
  for (const kit of ['design_language.js', 'design_language.min.js']) {
    const file = `__startup-${name}-${kit.includes('.min.') ? 'min' : 'full'}.html`;
    const tail = `<script src="${kit}"></script><script>${LOOK}
document.addEventListener('DOMContentLoaded', function () {
  window.__startup = { during: look() };
  ${body}
  window.__startup.after = look();
});</script></body>`;
    writeFileSync(join(REPO, file), source.replace(TAG, '').replace('</body>', () => tail));
    copies.push({ file, name, acts: Boolean(body) });
  }
}

const server = await startServer({ root: REPO });
const browser = await launch({ browser: option('browser'), headless: !args.includes('--headed') });
let failed = 0;
try {
  for (const copy of copies) {
    const { targetId } = await browser.client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.client.send('Target.attachToTarget', { targetId, flatten: true });
    const session = browser.client.session(sessionId);
    await session.send('Page.enable');
    await session.send('Runtime.enable');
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
    const loaded = session.waitFor('Page.loadEventFired', 30000);
    await session.send('Page.navigate', { url: `${server.origin}/${copy.file}` });
    await loaded;
    await evaluate(session, 'document.fonts.ready.then(() => true)');
    await sleep(600);
    const seen = await evaluate(session, `(() => { ${LOOK} const s = window.__startup || {}; s.settled = look(); return s; })()`);
    stop();
    await browser.client.send('Target.closeTarget', { targetId }).catch(() => {});

    const problems = [];
    const expect = (what, holds) => { if (!holds) problems.push(what); };
    const { during, after, settled } = seen;
    expect('the lines in the gap ran', Boolean(during && after));
    if (during && after) {
      expect('in the gap, every behavior has run', during.triggers > 0 && during.triggers === settled.triggers);
      expect('in the gap, nothing has been measured', during.scrollers === 0 && during.textarea === 'auto');
      if (copy.acts) {
        expect('measuring was done before the gap ended', after.scrollers === settled.scrollers && /px$/.test(after.textarea));
      } else {
        expect('left alone, nothing is measured until the next task', after.scrollers === 0);
      }
      if (copy.name === 'click') expect('the popover opened', after.open === 1);
    }
    expect('once settled, scrollers are claimed and a bar is drawn', settled.scrollers > 0 && settled.bars > 0);
    expect('once settled, the textarea has its height', /px$/.test(settled.textarea));
    expect(`no errors (${errors.slice(0, 2).join(' | ')})`, errors.length === 0);

    failed += problems.length;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${copy.file}`);
    for (const problem of problems) console.log(`       not true: ${problem}`);
    if (problems.length) console.log(`       ${JSON.stringify(seen)}`);
  }
} finally {
  await browser.close();
  await server.close();
  for (const copy of copies) rmSync(join(REPO, copy.file), { force: true });
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nStart-up settles as it should.');
process.exit(failed ? 1 : 0);
