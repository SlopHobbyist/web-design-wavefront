#!/usr/bin/env node
/* Checks that design_language.min.css and design_language.min.js are drop-in
   replacements for the full files, in a real browser.

     node tests/minify/verify.mjs
       [--quick]                       desktop only, load and three interactions
       [--pages index,forms]           default: every showcase page
       [--settings desktop,narrow,rtl] default: all three
       [--coverage]                    also say how much of the script the steps ran
       [--browser chrome|edge|<path>] [--headed]

   No dependencies; needs Node 22+ and a Chromium-based browser, like the
   benchmark it borrows its browser driver and server from. The full run takes
   about ten minutes; --quick takes under two.

   Five checks:

   1. Fresh. Each minified file and each source map was built from the source
      as it is now.
   2. Stylesheet. The browser parses both stylesheets and the two rule lists
      are compared, rule by rule, as the browser writes them back out. Equal
      lists mean the minified sheet is the same rules in the same order.
      A value holding var() is kept by the browser as it was typed, so for
      those the comparison ignores what the minifier is entitled to change:
      white space next to a comma or just inside a bracket, and which kind
      of quote a string uses.
   3. Public surface. window.UI has the same members, of the same kinds, with
      the same number of parameters.
   4. Source maps. Places in each minified file are looked up in its map, and
      must land on the same text in the full file.
   5. Pages. Every showcase page is loaded with the full files and with the
      minified files and taken through the steps in STEPS: the theme, the
      drawer, the keyboard, scrolling, dialogs, sheets, menus, popovers, the
      pickers, the form widgets, dragging, a resize. After each step the two
      are compared: every element, attribute and text node, the computed
      style of every element and of its ::before and ::after, and the state
      of every form control. That is done three times over: at a desktop
      width, at a phone's width, and with the page served right-to-left.
      Each page is also loaded a second time with the full files, and
      anything that differs between those two loads is set aside so it is
      not blamed on the minifier. A page that still does not come out clean
      is looked at up to twice more, and only a difference that is there
      every time counts: see comparePageSteadily.

   The pages on disk are not edited. The server rewrites the two tags that
   load the kit as it serves each page (?kit=source, ?kit=min).

   What this does not cover: script paths none of the steps reach (--coverage
   says how much they do reach), touch input, and any browser that is not
   Chromium. */

import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { SourceMap } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, launch, sleep } from '../perf/harness/browser.mjs';
import { startServer } from '../perf/harness/server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

const SETTINGS = {
  desktop: { label: 'desktop', viewport: { width: 1350, height: 940, mobile: false }, query: '' },
  narrow: { label: 'narrow', viewport: { width: 390, height: 844, mobile: true }, query: '' },
  rtl: { label: 'right-to-left', viewport: { width: 1350, height: 940, mobile: false }, query: '&dir=rtl' }
};

/* What is done to each page, in order. A step whose first target is not on
   the page is skipped; "after" skips a step unless the named one ran. Each
   step is followed by a comparison.

     click / hover  a selector, and optionally which match (nth, from 0)
     drag           a selector, and how far in pixels
     key            a key name, and optionally how many times
     type           text, into whatever has focus
     scroll         'bottom' or 'top'
     width          a viewport width, or null for the setting's own */
const QUICK = [
  { name: 'loaded', do: [] },
  { name: 'theme switched', do: [{ click: '[data-theme-toggle]' }] },
  { name: 'drawer open', do: [{ click: '[data-drawer-open]' }] },
  { name: 'drawer closed with Escape', after: 'drawer open', do: [{ key: 'Escape' }] }
];

const STEPS = [
  ...QUICK,
  { name: 'focus moved with Tab', do: [{ key: 'Tab', times: 3 }] },
  { name: 'scrolled to the bottom', do: [{ scroll: 'bottom' }] },
  { name: 'scrolled back to the top', do: [{ scroll: 'top' }] },

  /* Things that open over the page. */
  { name: 'dialog open', do: [{ click: '[data-dialog-open]' }] },
  { name: 'dialog: Tab inside it', after: 'dialog open', do: [{ key: 'Tab', times: 2 }] },
  { name: 'dialog closed with Escape', after: 'dialog open', do: [{ key: 'Escape' }] },
  { name: 'second dialog open and closed', do: [{ click: '[data-dialog-open]', nth: 1 }, { key: 'Escape' }] },
  { name: 'sheet open', do: [{ click: '[data-sheet-open]' }] },
  { name: 'sheet closed with Escape', after: 'sheet open', do: [{ key: 'Escape' }] },
  { name: 'menu open', do: [{ click: '[data-menu]' }] },
  { name: 'menu: arrow keys', after: 'menu open', do: [{ key: 'ArrowDown', times: 2 }, { key: 'ArrowUp' }] },
  { name: 'menu: item chosen with Enter', after: 'menu open', do: [{ key: 'Enter' }] },
  { name: 'second menu open and closed', do: [{ click: '[data-menu]', nth: 1 }, { key: 'End' }, { key: 'Escape' }] },
  { name: 'popover open', do: [{ click: '[data-popover]' }] },
  { name: 'popover closed with Escape', after: 'popover open', do: [{ key: 'Escape' }] },
  { name: 'speed dial open', do: [{ click: '[data-speed-dial] > .button, [data-speed-dial] .speed-dial-trigger' }] },
  { name: 'speed dial closed', after: 'speed dial open', do: [{ key: 'Escape' }] },
  { name: 'lightbox open', do: [{ click: '[data-lightbox-item]' }] },
  { name: 'lightbox: next image', after: 'lightbox open', do: [{ key: 'ArrowRight' }] },
  { name: 'lightbox closed', after: 'lightbox open', do: [{ key: 'Escape' }] },
  { name: 'command palette open', do: [{ click: '[data-palette-open]' }] },
  { name: 'command palette: typed and arrowed', after: 'command palette open', do: [{ type: 'se' }, { key: 'ArrowDown' }] },
  { name: 'command palette closed', after: 'command palette open', do: [{ key: 'Escape' }] },

  /* Pickers. */
  { name: 'date picker open', do: [{ click: '[data-datepicker] input' }] },
  { name: 'date picker: arrow keys', after: 'date picker open', do: [{ key: 'ArrowDown' }, { key: 'ArrowRight', times: 2 }, { key: 'ArrowDown' }] },
  { name: 'date picker: day chosen', after: 'date picker open', do: [{ key: 'Enter' }, { key: 'Escape' }] },
  { name: 'time picker open', do: [{ click: '[data-timepicker] input' }] },
  { name: 'time picker: arrow keys then closed', after: 'time picker open', do: [{ key: 'ArrowDown', times: 2 }, { key: 'Enter' }, { key: 'Escape' }] },
  { name: 'month picker open and closed', do: [{ click: '[data-monthpicker] input' }, { key: 'ArrowDown' }, { key: 'Enter' }, { key: 'Escape' }] },
  { name: 'week picker open and closed', do: [{ click: '[data-weekpicker] input' }, { key: 'ArrowDown' }, { key: 'Enter' }, { key: 'Escape' }] },
  { name: 'date and time picker open and closed', do: [{ click: '[data-datetimepicker] input' }, { key: 'ArrowDown' }, { key: 'Escape' }] },
  { name: 'colour picker open', do: [{ click: '[data-colorpicker] input, [data-colorpicker] button' }] },
  { name: 'colour picker: swatch chosen', after: 'colour picker open', do: [{ click: '.color-swatch', nth: 3 }, { key: 'Escape' }] },
  { name: 'generated picker open', do: [{ click: '.picker input:not([type="hidden"]), .picker button' }] },
  { name: 'generated picker closed', after: 'generated picker open', do: [{ key: 'ArrowDown' }, { key: 'Escape' }] },
  { name: 'combobox: typed', do: [{ click: '[data-combobox] input' }, { type: 'a' }] },
  { name: 'combobox: option chosen', after: 'combobox: typed', do: [{ key: 'ArrowDown', times: 2 }, { key: 'Enter' }] },
  { name: 'combobox: toggle button', do: [{ click: '[data-combobox] .combobox-toggle' }, { key: 'Escape' }] },

  /* Form widgets and other controls. */
  { name: 'text typed into a counted field', do: [{ click: '[data-counter]' }, { type: 'Twelve letters' }] },
  { name: 'textarea grown by typing', do: [{ click: '.textarea-auto' }, { type: 'one\ntwo\nthree\nfour\nfive\nsix' }] },
  { name: 'masked field typed into', do: [{ click: '[data-mask]' }, { type: '4155550123' }] },
  { name: 'password strength typed', do: [{ click: '[data-strength] input, input[data-strength]' }, { type: 'Abc123!x' }] },
  { name: 'slider: arrow keys', do: [{ click: 'input[type="range"].slider' }, { key: 'ArrowRight', times: 3 }] },
  { name: 'number stepper pressed', do: [{ click: '[data-number] button' }, { click: '[data-number] button', nth: 1 }, { click: '[data-number] button', nth: 1 }] },
  { name: 'rating chosen', do: [{ click: '.rating-star', nth: 3 }] },
  { name: 'one-time code typed', do: [{ click: '[data-otp] input, .otp-slot' }, { type: '1234' }] },
  { name: 'tag added', do: [{ click: '[data-tag-input] input' }, { type: 'kiwi' }, { key: 'Enter' }, { type: 'plum' }, { key: 'Enter' }, { key: 'Backspace', times: 2 }] },
  { name: 'inline edit', do: [{ click: '[data-inline-edit]' }, { type: ' edited' }, { key: 'Enter' }] },
  { name: 'segmented control', do: [{ click: '.segmented .button', nth: 1 }] },
  { name: 'toggle button pressed', do: [{ click: '[data-toggle-pressed]' }] },
  { name: 'tab chosen', do: [{ click: '.tab', nth: 1 }] },
  { name: 'tabs: arrow keys', after: 'tab chosen', do: [{ key: 'ArrowRight' }, { key: 'Home' }] },
  { name: 'stepper moved on', do: [{ click: '[data-step-next]' }] },
  { name: 'carousel moved', do: [{ click: '.carousel-dot', nth: 2 }] },
  { name: 'table sorted', do: [{ click: '[data-sortable] thead th', nth: 1 }] },
  { name: 'table sorted the other way', after: 'table sorted', do: [{ click: '[data-sortable] thead th', nth: 1 }] },
  { name: 'all rows selected', do: [{ click: '[data-select-all]' }] },
  { name: 'more rows loaded', do: [{ click: '[data-load-more]' }] },
  { name: 'editor command', do: [{ click: '[data-editor] [contenteditable], [data-editor] .editor-content' }, { type: 'words' }, { click: '[data-editor] [data-command]' }] },
  { name: 'banner dismissed', do: [{ click: '[data-dismiss]' }] },
  { name: 'consent accepted', do: [{ click: '[data-consent-accept]' }] },
  { name: 'hovered a button', do: [{ hover: 'main .button' }] },

  /* Dragging. */
  { name: 'slider dragged', do: [{ drag: 'input[type="range"].slider', by: [70, 0] }] },
  { name: 'list item dragged down', do: [{ drag: '.sortable-item', by: [0, 100] }] },
  { name: 'list item dragged by its handle', do: [{ drag: '.sortable-item [data-reorder], .sortable-item .drag-handle, .sortable-handle', nth: 1, by: [0, -70] }] },
  { name: 'list item moved with the keyboard', do: [{ click: '.sortable-item [data-reorder], .sortable-item .drag-handle, .sortable-handle' }, { key: ' ' }, { key: 'ArrowDown' }, { key: ' ' }] },
  { name: 'board card dragged to another column', do: [{ drag: '.board-card', by: [330, 30] }] },
  { name: 'drawn scrollbar dragged', do: [{ scroll: 'top' }, { drag: '.scrollbar-thumb', by: [0, 140] }] },

  /* The window changing under the page. */
  { name: 'window narrowed', do: [{ scroll: 'top' }, { width: 700 }] },
  { name: 'window widened again', after: 'window narrowed', do: [{ width: null }] },

  /* Last, because a toast takes itself away again some seconds later, and
     the steps after it would be racing that. */
  { name: 'toast shown', do: [{ click: '[data-toast]' }] }
];

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) options[argv[i].slice(2)] = true;
    else { options[argv[i].slice(2)] = next; i++; }
  }
  return options;
}

/* Two spellings of one value: "a, b" and "a,b", "f( x )" and "f(x)", 'Sora'
   and "Sora". None of these can change what CSS makes of the value, and they
   are the only liberties the minifier takes with a value the browser stores
   as typed. The inside of a string is never touched. Also sent to the page,
   as source, so it must not reach for anything outside itself. */
function loose(text) {
  return text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\s*,\s*|\(\s+|\s+\)|\s+/g, function (match) {
    if (match[0] === '"') return match;
    if (match[0] === "'") return match.indexOf('"') < 0 ? '"' + match.slice(1, -1) + '"' : match;
    if (match.indexOf(',') >= 0) return ',';
    if (match[0] === '(') return '(';
    if (match[match.length - 1] === ')') return ')';
    return ' ';
  });
}

/* ------------------------------------------------------------- in the page */
/* Both stylesheets, as the browser understood them. A grouping rule is
   written as its opening line, its children and a closing brace, so that a
   difference is reported as one small rule and not as a whole @media block. */
const READ_SHEETS = `(async () => {
  const flatten = (rules, out) => {
    for (const rule of rules) {
      const group = rule.cssRules && rule.cssRules.length &&
        !(rule instanceof CSSStyleRule) && !(rule instanceof CSSKeyframesRule);
      if (!group) { out.push(rule.cssText); continue; }
      out.push(rule.cssText.slice(0, rule.cssText.indexOf('{')).trim() + ' {');
      flatten(rule.cssRules, out);
      out.push('}');
    }
    return out;
  };
  const read = async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(url + ' answered ' + response.status);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(await response.text());
    return flatten(sheet.cssRules, []);
  };
  return { source: await read('/design_language.css'), minified: await read('/design_language.min.css') };
})()`;

const SURFACE = `(() => {
  const describe = (object, depth) => Object.keys(object).sort().map((key) => {
    const value = object[key];
    let text = key + ': ' + (Array.isArray(value) ? 'array' : typeof value);
    if (typeof value === 'function') text += '(' + value.length + ')';
    if (depth && value && (typeof value === 'function' || (typeof value === 'object' && !Array.isArray(value)))) {
      const inner = describe(value, depth - 1);
      if (inner.length) text += ' { ' + inner.join(', ') + ' }';
    }
    return text;
  });
  return window.UI ? describe(window.UI, 1) : null;
})()`;

/* window.__snap() describes the page as it stands: one entry per node, in
   document order, as [what it is, a hash of how it is drawn]. */
const INSTALL = `(() => {
  const SKIP = { HEAD: 1, SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1 };
  let props = null;
  let custom = null;
  const loose = ${loose.toString()};

  const customProperties = () => {
    const names = new Set();
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules);
        if (!rule.style) continue;
        for (let i = 0; i < rule.style.length; i++) {
          if (rule.style[i].startsWith('--')) names.add(rule.style[i]);
        }
      }
    };
    for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch (error) {} }
    return [...names].sort();
  };

  const values = (el, pseudo) => {
    const computed = getComputedStyle(el, pseudo);
    const names = el === document.documentElement && !pseudo ? props.concat(custom) : props;
    /* A custom property comes back as it was typed, so it gets the same
       allowance the stylesheet check makes. Everything else comes back
       resolved, and is compared exactly. */
    return names.map((name) => {
      const value = computed.getPropertyValue(name);
      return [name, name.startsWith('--') ? loose(value) : value];
    });
  };

  const hash = (pairs) => {
    let h = 2166136261;
    for (const pair of pairs) {
      const value = pair[1];
      for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
      h = Math.imul(h ^ 59, 16777619);
    }
    return h >>> 0;
  };

  const drawn = (el) => {
    const out = { self: values(el, null) };
    for (const pseudo of ['::before', '::after']) {
      if (getComputedStyle(el, pseudo).content !== 'none') out[pseudo] = values(el, pseudo);
    }
    return out;
  };

  const describe = (el) => {
    const attributes = Array.from(el.attributes, (a) =>
      a.name + '="' + a.value.replace(/design_language\\.min\\./g, 'design_language.') + '"').sort();
    let text = '<' + el.localName + (attributes.length ? ' ' + attributes.join(' ') : '') + '>';
    /* What a control holds is not in its attributes. */
    if ('value' in el && typeof el.value === 'string' && el.localName !== 'li') text += ' value=' + JSON.stringify(el.value);
    if ('checked' in el) text += ' checked=' + el.checked + ' indeterminate=' + el.indeterminate;
    if (el.localName === 'dialog' || el.localName === 'details') text += ' open=' + el.open;
    if (el.scrollTop || el.scrollLeft) text += ' scroll=' + Math.round(el.scrollLeft) + ',' + Math.round(el.scrollTop);
    if (el === document.activeElement) text += ' :focus';
    return text;
  };

  window.__snap = () => {
    /* A looping animation never reaches a state two loads agree on, and one
       still running is caught at a different frame each time. Park the first
       at its start and take the second to its end. */
    for (const animation of document.getAnimations()) {
      try {
        const timing = animation.effect && animation.effect.getComputedTiming();
        if (timing && timing.iterations === Infinity) { animation.pause(); animation.currentTime = 0; }
        else animation.finish();
      } catch (error) {}
    }
    if (!props) {
      props = Array.from(getComputedStyle(document.documentElement)).filter((name) => !name.startsWith('--')).sort();
      custom = customProperties();
    }
    const nodes = [];
    const elements = [];
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = document.documentElement; node; node = walker.nextNode()) {
      if (node.nodeType === 3) {
        if (node.data.trim()) { nodes.push(['#text ' + JSON.stringify(node.data), 0]); elements.push(null); }
        continue;
      }
      let style = 0;
      if (!SKIP[node.tagName]) {
        const look = drawn(node);
        style = hash(look.self);
        if (look['::before']) style = (style ^ Math.imul(hash(look['::before']), 31)) >>> 0;
        if (look['::after']) style = (style ^ Math.imul(hash(look['::after']), 131)) >>> 0;
      }
      nodes.push([describe(node), style]);
      elements.push(node);
    }
    window.__elements = elements;
    return nodes;
  };

  /* The long form of one entry of the last snapshot, for reporting. */
  window.__detail = (index) => {
    const el = window.__elements && window.__elements[index];
    if (!el) return null;
    const look = drawn(el);
    const out = {};
    for (const part of Object.keys(look)) {
      for (const pair of look[part]) out[(part === 'self' ? '' : part + ' ') + pair[0]] = pair[1];
    }
    return out;
  };

  /* The nth match that is drawn at all, brought to the middle of the window,
     as the point to click. Null when there is no such match. */
  window.__target = (selector, nth) => {
    const drawnOnes = Array.from(document.querySelectorAll(selector)).filter((el) => {
      if (!el.getClientRects().length) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && style.pointerEvents !== 'none';
    });
    const el = drawnOnes[nth || 0];
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const x = Math.min(Math.max(box.left + box.width / 2, 1), innerWidth - 2);
    const y = Math.min(Math.max(box.top + box.height / 2, 1), innerHeight - 2);
    return { x: Math.round(x), y: Math.round(y) };
  };

  /* Resolves once the document has gone a little while without being
     changed, or after "cap" milliseconds whatever it is doing. */
  window.__quiet = (idle, cap) => new Promise((done) => {
    let timer = 0;
    const finish = () => { observer.disconnect(); clearTimeout(timer); clearTimeout(limit); done(true); };
    const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(finish, idle); });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const limit = setTimeout(finish, cap);
    requestAnimationFrame(() => requestAnimationFrame(() => { timer = setTimeout(finish, idle); }));
  });
  return true;
})()`;

/* ------------------------------------------------------------ driving pages */
async function openPage(client, url, viewport, { coverage = false } = {}) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
  const session = client.session(sessionId);
  const errors = [];

  session.onEvent((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails;
      errors.push(detail.exception?.description || detail.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push('console.error: ' + message.params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      errors.push(`${message.params.entry.text} ${message.params.entry.url || ''}`.trim());
    }
  });

  const metrics = (width) => session.send('Emulation.setDeviceMetricsOverride', {
    width: width || viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.mobile
  });

  await session.send('Page.enable');
  await session.send('Runtime.enable');
  await session.send('Log.enable');
  await metrics();
  /* Three pages are open at once and each must behave as the one in front. */
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (coverage) {
    await session.send('Profiler.enable');
    await session.send('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
  }

  const loaded = session.waitFor('Page.loadEventFired');
  await session.send('Page.navigate', { url });
  await loaded;
  await settle(session);
  await evaluate(session, INSTALL);

  return {
    session, errors, metrics,
    /* Which bytes of the kit's script ran, as one flag per byte. */
    async coverage() {
      const { result } = await session.send('Profiler.takePreciseCoverage');
      const script = result.find((entry) => /\/design_language\.js$/.test(new URL(entry.url || 'x:/').pathname));
      if (!script) return null;
      let length = 0;
      for (const fn of script.functions) for (const range of fn.ranges) length = Math.max(length, range.endOffset);
      const used = new Uint8Array(length);
      /* Outer ranges come before the ones nested in them, so a later range
         corrects the part of an earlier one it covers. */
      for (const fn of script.functions) {
        for (const range of fn.ranges) used.fill(range.count > 0 ? 1 : 0, range.startOffset, range.endOffset);
      }
      return used;
    },
    close: () => client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {})
  };
}

/* Fonts in, and nothing new requested for a while. */
async function settle(session, quietMs = 800, timeout = 30000) {
  const started = Date.now();
  let last = '', stableSince = Date.now();
  while (Date.now() - started < timeout) {
    const now = await evaluate(session,
      `document.fonts.status + '|' + performance.getEntriesByType('resource').length + '|' + document.getElementsByTagName('*').length`);
    if (now !== last) { last = now; stableSince = Date.now(); }
    if (now.startsWith('loaded') && Date.now() - stableSince >= quietMs) return;
    await sleep(100);
  }
  throw new Error('The page did not settle.');
}

const KEYS = {
  Escape: 27, Enter: 13, Tab: 9, Backspace: 8, ' ': 32, Home: 36, End: 35,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40
};

const target = (session, selector, nth) =>
  evaluate(session, `window.__target(${JSON.stringify(selector)}, ${nth || 0})`);

/* Carries out one step on one page. Hands back a short account of what it
   found to act on, which must come out the same on all three pages. */
async function perform(page, step) {
  const { session } = page;
  const mouse = (type, point, extra) => session.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, ...extra });
  const account = [];

  for (const action of step.do) {
    if (action.click || action.hover || action.drag) {
      const point = await target(session, action.click || action.hover || action.drag, action.nth);
      account.push(point ? 'found' : 'missing');
      if (!point) continue;
      await mouse('mouseMoved', point);
      if (action.click) {
        await mouse('mousePressed', point, { button: 'left', buttons: 1, clickCount: 1 });
        await mouse('mouseReleased', point, { button: 'left', clickCount: 1 });
      } else if (action.drag) {
        await mouse('mousePressed', point, { button: 'left', buttons: 1, clickCount: 1 });
        const moves = 10;
        let at = point;
        for (let i = 1; i <= moves; i++) {
          at = { x: Math.round(point.x + action.by[0] * i / moves), y: Math.round(point.y + action.by[1] * i / moves) };
          await mouse('mouseMoved', at, { button: 'left', buttons: 1 });
          /* A frame or two between moves, as a hand would leave. */
          await sleep(30);
        }
        await sleep(120);
        await mouse('mouseReleased', at, { button: 'left', clickCount: 1 });
      }
    } else if (action.key) {
      const code = KEYS[action.key];
      const base = {
        key: action.key, code: action.key === ' ' ? 'Space' : action.key,
        windowsVirtualKeyCode: code, nativeVirtualKeyCode: code
      };
      /* Enter and the space bar also type a character, which is what makes a
         focused button act on them. */
      const text = action.key === 'Enter' ? '\r' : action.key === ' ' ? ' ' : undefined;
      for (let i = 0; i < (action.times || 1); i++) {
        await session.send('Input.dispatchKeyEvent', { ...base, type: text ? 'keyDown' : 'rawKeyDown', text });
        await session.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
        await sleep(40);
      }
    } else if (action.type) {
      for (const character of action.type) {
        if (character === '\n') {
          await session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' });
          await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
        } else {
          await session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: character, text: character });
          await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: character });
        }
      }
    } else if (action.scroll) {
      await evaluate(session, action.scroll === 'bottom'
        ? `window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })`
        : `window.scrollTo({ top: 0, behavior: 'instant' })`);
    } else if ('width' in action) {
      await page.metrics(action.width);
    }
    await sleep(60);
  }
  /* Park the pointer where nothing reacts to it, so a tooltip or a hover
     style is not left to chance. */
  if (!step.do.some((action) => action.hover)) await mouse('mouseMoved', { x: 1, y: 1 });
  /* Until the page stops changing: transitions, debounced re-scans, a list
     settling after a drop. */
  await evaluate(session, 'window.__quiet(300, 2500)');
  return account.join(' ');
}

/* Indexes where two snapshots disagree, or null when they are not even the
   same length and cannot be lined up. */
function differing(a, b) {
  if (a.length !== b.length) return null;
  const out = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) out.push(i);
  }
  return out;
}

async function explain(index, source, minified, first, second) {
  if (first[0] !== second[0]) return `  node ${index}\n    full:     ${first[0].slice(0, 400)}\n    minified: ${second[0].slice(0, 400)}`;
  const [a, b] = await Promise.all([
    evaluate(source.session, `window.__detail(${index})`),
    evaluate(minified.session, `window.__detail(${index})`)
  ]);
  const lines = [`  node ${index} ${first[0].slice(0, 120)}`];
  for (const name of Object.keys({ ...a, ...b })) {
    if ((a || {})[name] !== (b || {})[name]) lines.push(`    ${name}: ${(a || {})[name]}  ->  ${(b || {})[name]}`);
  }
  return lines.slice(0, 12).join('\n');
}

/* One look at a page: three loads, taken through the steps together. For
   each state reached, which nodes differ between the two loads of the full
   files ("noise") and which differ between the full and the minified files
   and are not noise ("real"). A state that cannot be lined up at all is
   "broken", with the reason. */
async function comparePage(client, origin, page, setting, steps, wantCoverage) {
  const pages = await Promise.all([
    openPage(client, `${origin}/${page}?kit=source${setting.query}`, setting.viewport, { coverage: wantCoverage }),
    openPage(client, `${origin}/${page}?kit=source${setting.query}`, setting.viewport),
    openPage(client, `${origin}/${page}?kit=min${setting.query}`, setting.viewport)
  ]);
  const [source, , minified] = pages;
  const result = { nodes: 0, states: {}, errors: {}, coverage: null };
  const ran = new Set();

  try {
    for (const step of steps) {
      if (step.after && !ran.has(step.after)) continue;
      const first = step.do.find((action) => action.click || action.hover || action.drag);
      if (first && !(await target(source.session, first.click || first.hover || first.drag, first.nth))) continue;
      ran.add(step.name);

      const accounts = await Promise.all(pages.map((p) => perform(p, step)));
      if (accounts[0] !== accounts[2] || accounts[0] !== accounts[1]) {
        result.states[step.name] = {
          broken: `the step did not find the same things to act on (full: "${accounts[0]}", full again: "${accounts[1]}", minified: "${accounts[2]}").`,
          unsteady: accounts[0] !== accounts[1]
        };
        continue;
      }
      const [a, a2, b] = await Promise.all(pages.map((p) => evaluate(p.session, 'window.__snap()')));
      result.nodes = Math.max(result.nodes, a.length);

      const noise = differing(a, a2);
      if (!noise) {
        result.states[step.name] = {
          broken: `two loads of the full files have different numbers of nodes (${a.length} and ${a2.length}), so there is nothing steady to compare against.`,
          unsteady: true
        };
        continue;
      }
      const all = differing(a, b);
      if (!all) {
        const at = a.findIndex((node, i) => !b[i] || node[0] !== b[i][0]);
        result.states[step.name] = {
          broken: `${a.length} nodes with the full files, ${b.length} with the minified files. First difference at node ${at}:\n` +
            `    full:     ${a[at] ? a[at][0].slice(0, 300) : '(none)'}\n    minified: ${b[at] ? b[at][0].slice(0, 300) : '(none)'}`
        };
        continue;
      }
      const real = all.filter((index) => !noise.includes(index));
      const shown = {};
      for (const index of real.slice(0, 8)) shown[index] = await explain(index, source, minified, a[index], b[index]);
      result.states[step.name] = { noise, real, shown };
    }
    if (source.errors.length) result.errors['the full files'] = [...new Set(source.errors)];
    if (minified.errors.length) result.errors['the minified files'] = [...new Set(minified.errors)];
    if (wantCoverage) result.coverage = await source.coverage();
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
  return result;
}

/* Some pages are not the same twice running: a width measured before or
   after a font arrived, a margin that depends on which of two things finished
   first, a drag that crossed a row boundary a frame sooner. One extra load of
   the full files catches most of that, and not all of it, because the two
   loads of the full files can happen to agree with each other and not with
   the third. So a page that does not come out clean is looked at again, and
   a difference is only held against the minified files if it is there on
   every look and never between two loads of the full files. A minifier fault
   is the same every time; a race is not. */
async function comparePageSteadily(client, origin, page, setting, steps, wantCoverage, looks = 3) {
  const seen = [];
  const clean = (look) => !Object.keys(look.errors).length &&
    Object.values(look.states).every((state) => !state.broken && !state.real.length);
  while (seen.length < looks) {
    seen.push(await comparePage(client, origin, page, setting, steps, wantCoverage));
    if (clean(seen[seen.length - 1])) break;
  }
  const last = seen[seen.length - 1];
  const problems = [];
  const unsteadyStates = [];
  let unsteady = 0;

  for (const name of new Set(seen.flatMap((look) => Object.keys(look.states)))) {
    const states = seen.map((look) => look.states[name]).filter(Boolean);
    const lined = states.filter((state) => !state.broken);
    if (!lined.length) {
      /* Never once comparable. If that is because the full files disagree
         with themselves every time, the step says nothing about the
         minifier; say so, and do not count it as a pass or a failure. */
      if (states.every((state) => state.unsteady)) unsteadyStates.push(name);
      else problems.push(`${name}: ${states[states.length - 1].broken}`);
      continue;
    }
    const noise = new Set(lined.flatMap((state) => state.noise));
    const every = lined[0].real.filter((index) => !noise.has(index) && lined.every((state) => state.real.includes(index)));
    const sometimes = new Set(lined.flatMap((state) => state.real).filter((index) => !every.includes(index)));
    unsteady = Math.max(unsteady, new Set([...noise, ...sometimes]).size);
    if (!every.length) continue;
    const latest = lined[lined.length - 1];
    const shown = every.filter((index) => latest.shown[index]).slice(0, 5).map((index) => latest.shown[index]);
    problems.push(`${name}: ${every.length} node(s) differ` +
      `${seen.length > 1 ? ` on each of ${seen.length} looks` : ''}.\n${shown.join('\n')}`);
  }
  for (const which of ['the full files', 'the minified files']) {
    if (seen.every((look) => look.errors[which])) problems.push(`errors with ${which}:\n    ${last.errors[which].join('\n    ')}`);
  }
  return {
    nodes: last.nodes, states: Object.keys(last.states).length, looks: seen.length,
    unsteady, unsteadyStates, problems, coverage: seen.map((look) => look.coverage).filter(Boolean)
  };
}

/* ------------------------------------------------------------- source maps */
/* Picks places in the minified file whose text can be found exactly once in
   both files, asks the map where each came from, and reads the full file
   there. */
async function checkMap(kind) {
  const minName = `design_language.min.${kind}`, fullName = `design_language.${kind}`;
  const norm = (text) => text.replace(/\r\n/g, '\n');
  const min = norm(await readFile(join(ROOT, minName), 'utf8'));
  const full = norm(await readFile(join(ROOT, fullName), 'utf8'));
  const map = new SourceMap(JSON.parse(await readFile(join(ROOT, `${minName}.map`), 'utf8')));
  const count = (text, piece) => text.split(piece).length - 1;

  /* The script: string literals, which the minifier leaves alone but for the
     quotes. The stylesheet: class selectors that open a rule. */
  const pattern = kind === 'js' ? /"([a-z][a-z0-9-]{7,})"/g : /\}(\.[a-z][a-z0-9-]{5,})\{/g;
  /* The script writes its own strings in single quotes, so a word found in
     double quotes there is inside a piece of markup, not a string of its own. */
  const spelt = (word) => (kind === 'js' ? [`'${word}'`] : [word]);
  const lineStarts = [0];
  for (let i = 0; i < full.length; i++) if (full[i] === '\n') lineStarts.push(i + 1);
  const minLineStarts = [0];
  for (let i = 0; i < min.length; i++) if (min[i] === '\n') minLineStarts.push(i + 1);

  let probes = 0;
  const wrong = [];
  const seen = new Set();
  for (const match of min.matchAll(pattern)) {
    const word = match[1];
    if (seen.has(word)) continue;
    seen.add(word);
    const inMin = kind === 'js' ? `"${word}"` : `}${word}{`;
    if (count(min, inMin) !== 1) continue;
    /* In the script the word must appear once in each file and nowhere
       else, quoted or not. The minifier joins neighbouring strings, and a
       word inside a longer string rightly maps to where that string starts,
       which is not where the word is. */
    if (kind === 'js' && (count(min, word) !== 1 || count(full, word) !== 1)) continue;
    const places = spelt(word).filter((text) => count(full, text) === 1);
    if (places.length !== 1 || spelt(word).some((text) => count(full, text) > 1)) continue;
    /* One in three is plenty, and keeps this quick. */
    if (seen.size % 3) continue;

    const offset = match.index + (kind === 'js' ? 0 : 1);
    let line = minLineStarts.length - 1;
    while (minLineStarts[line] > offset) line--;
    const entry = map.findEntry(line, offset - minLineStarts[line]);
    probes++;
    const landed = entry && entry.originalLine !== undefined
      ? full.slice(lineStarts[entry.originalLine] + entry.originalColumn).slice(0, places[0].length)
      : null;
    if (landed !== places[0]) {
      wrong.push(`  ${inMin} in ${minName} maps to ${entry && entry.originalLine !== undefined
        ? `${fullName}:${entry.originalLine + 1}:${entry.originalColumn + 1}, which reads ${JSON.stringify(landed)}` : 'nothing'}`);
    }
  }
  return { minName, probes, wrong };
}

/* --------------------------------------------------------------------- main */
const options = parseArgs(process.argv.slice(2));
let failed = 0;
const report = (ok, title, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${title}${detail ? `\n${detail}` : ''}`);
};

/* 1. Fresh. */
try {
  execFileSync(process.execPath, [join(ROOT, 'tools', 'minify.mjs'), '--check'], { stdio: 'pipe' });
  report(true, 'The minified files and their source maps were built from the current sources.');
} catch (error) {
  report(false, 'The minified files are not up to date.', String(error.stderr || error.message).trimEnd());
  console.log('\nNothing else was checked.');
  process.exit(1);
}

const all = (await readdir(ROOT)).filter((name) => name.endsWith('.html')).sort();
const pages = options.pages && options.pages !== true
  ? String(options.pages).split(',').map((name) => (name.trim().endsWith('.html') ? name.trim() : name.trim() + '.html'))
  : all;
const settingNames = options.quick ? ['desktop']
  : options.settings && options.settings !== true ? String(options.settings).split(',').map((name) => name.trim())
    : Object.keys(SETTINGS);
for (const name of settingNames) {
  if (!SETTINGS[name]) { console.error(`Unknown setting "${name}". Known: ${Object.keys(SETTINGS).join(', ')}`); process.exit(1); }
}
const steps = options.quick ? QUICK : STEPS;

const server = await startServer({ root: ROOT, compression: 'none', maxAge: 0 });
const browser = await launch({ browser: options.browser, headless: !options.headed });
const desktop = SETTINGS.desktop.viewport;
let covered = null;
const stepsRun = new Set();

try {
  /* 2. Stylesheet. */
  const probe = await openPage(browser.client, `${server.origin}/index.html?kit=source`, desktop);
  const sheets = await evaluate(probe.session, READ_SHEETS);
  const mismatched = [];
  let respelled = 0;
  for (let i = 0; i < Math.max(sheets.source.length, sheets.minified.length); i++) {
    const a = sheets.source[i], b = sheets.minified[i];
    if (a === b) continue;
    if (a !== undefined && b !== undefined && loose(a) === loose(b)) respelled++;
    else mismatched.push(i);
  }
  report(!mismatched.length,
    `Stylesheet: ${sheets.source.length} rules and group boundaries in the full file, ${sheets.minified.length} in the minified file` +
      (mismatched.length ? `, ${mismatched.length} differ.`
        : `, all the same (${respelled} of them once comma and bracket spacing and quote style in var() values are set aside).`),
    mismatched.slice(0, 5).map((i) =>
      `  entry ${i}\n    full:     ${String(sheets.source[i]).slice(0, 300)}\n    minified: ${String(sheets.minified[i]).slice(0, 300)}`).join('\n'));

  /* 3. Public surface. */
  const small = await openPage(browser.client, `${server.origin}/index.html?kit=min`, desktop);
  const [surface, surfaceMin] = [await evaluate(probe.session, SURFACE), await evaluate(small.session, SURFACE)];
  const same = surface && surfaceMin && surface.join('\n') === surfaceMin.join('\n');
  report(Boolean(same), `window.UI: ${surface ? surface.length : 0} members in the full file, ${surfaceMin ? surfaceMin.length : 0} in the minified file` +
      (same ? ', same names, kinds and parameter counts.' : '.'),
    same ? '' : `  full:     ${(surface || []).join(', ')}\n  minified: ${(surfaceMin || []).join(', ')}`);
  await probe.close();
  await small.close();

  /* 4. Source maps. */
  for (const kind of ['css', 'js']) {
    const result = await checkMap(kind);
    report(result.probes > 0 && !result.wrong.length,
      `${result.minName}.map: ${result.probes} places looked up, ${result.probes - result.wrong.length} land on the same text in the full file.`,
      result.wrong.slice(0, 5).join('\n'));
  }

  /* 5. Pages. */
  for (const name of settingNames) {
    const setting = SETTINGS[name];
    for (const page of pages) {
      const result = await comparePageSteadily(browser.client, server.origin, page, setting, steps, Boolean(options.coverage));
      for (const used of result.coverage) {
        if (!covered) covered = new Uint8Array(used.length);
        for (let i = 0; i < Math.min(covered.length, used.length); i++) covered[i] |= used[i];
      }
      const notes = [];
      if (result.unsteady) notes.push(`${result.unsteady} node(s) set aside as not the same from one load to the next`);
      if (result.unsteadyStates.length) notes.push(`not comparable, the full files disagree with themselves there: ${result.unsteadyStates.join('; ')}`);
      if (result.looks > 1) notes.push(`${result.looks} looks`);
      report(!result.problems.length,
        `${setting.label}, ${page}: ${result.nodes} nodes, ${result.states} states${notes.length ? ` (${notes.join('; ')})` : ''}`,
        result.problems.map((problem) => `  ${problem}`).join('\n'));
    }
  }
} finally {
  await browser.close();
  await server.close();
}

if (covered) {
  const used = covered.reduce((sum, bit) => sum + bit, 0);
  console.log(`\nThe steps ran ${Math.round(100 * used / covered.length)}% of design_language.js, counted by bytes (comments count as run).`);
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nThe minified files behave as the full files do.');
process.exit(failed ? 1 : 0);
