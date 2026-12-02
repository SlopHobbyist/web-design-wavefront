/* What gets measured, and under which conditions. */

import { evaluate, sleep } from './browser.mjs';

/* Network numbers are Chrome DevTools' own presets, including the factors it
   applies to turn a link speed into request-level throttling, so a figure
   from here can be set beside one read off the DevTools Network panel.
   Throughput is in bytes per second, latency in milliseconds per request.

   CPU slowdown is relative to the machine running the benchmark. 4x on a
   current laptop lands around a mid-range phone; it is a stand-in, not a
   device. Compare rows with each other, not with a number from elsewhere. */
const MOBILE = { width: 412, height: 915, dpr: 2.625, mobile: true };
const DESKTOP = { width: 1350, height: 940, dpr: 1, mobile: false };
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

export const PROFILES = {
  desktop: {
    label: 'Desktop, unthrottled',
    viewport: DESKTOP, cpu: 1, network: null
  },
  fast4g: {
    label: 'Mobile, Fast 4G, 4x CPU',
    viewport: MOBILE, cpu: 4,
    network: { latency: 165, down: 1012500, up: 168750 }
  },
  slow4g: {
    label: 'Mobile, Slow 4G, 4x CPU',
    viewport: MOBILE, cpu: 4,
    network: { latency: 562.5, down: 180000, up: 84375 }
  },
  '3g': {
    label: 'Mobile, 3G, 6x CPU',
    viewport: MOBILE, cpu: 6,
    network: { latency: 2000, down: 50000, up: 50000 }
  },
  /* Slow 4G with a connection that also hesitates: every response is held
     back by up to 400ms, and one in four larger ones stalls for 2.5s halfway
     through. Seeded, so every candidate meets the same hesitations. */
  flaky: {
    label: 'Mobile, Slow 4G + stalls, 4x CPU',
    viewport: MOBILE, cpu: 4,
    network: { latency: 562.5, down: 180000, up: 84375 },
    flaky: { seed: 20261130, jitterMs: 400, stallChance: 0.25, stallMs: 2500 }
  }
};

/* Runs in the page before any of its own script. Buffered observers would
   catch most of this after the fact, but not long tasks, and not reliably. */
const OBSERVERS = `(() => {
  const m = window.__perf = {
    fcp: null, lcp: null, lcpElement: '', cls: 0, shifts: [], longTasks: [],
    fontsDone: null, fontLoads: 0, interactions: []
  };
  const watch = (type, each, extra) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(each))
        .observe(Object.assign({ type, buffered: true }, extra || {}));
    } catch (error) {}
  };
  watch('paint', (e) => { if (e.name === 'first-contentful-paint') m.fcp = e.startTime; });
  watch('largest-contentful-paint', (e) => {
    m.lcp = e.startTime;
    const el = e.element;
    m.lcpElement = el ? (el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ').join('.') : '')) : '';
  });
  watch('layout-shift', (e) => {
    if (e.hadRecentInput) return;
    m.cls += e.value;
    const name = (el) => !el ? '(removed)' : el.nodeType !== 1 ? '#text'
      : el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
        (el.className && el.className.split ? '.' + el.className.split(' ').join('.') : '');
    m.shifts.push({
      at: e.startTime, value: e.value,
      /* Which elements moved, and from where to where. */
      sources: (e.sources || []).slice(0, 4).map((s) => ({
        node: name(s.node),
        from: [s.previousRect.x, s.previousRect.y, s.previousRect.width, s.previousRect.height].map(Math.round),
        to: [s.currentRect.x, s.currentRect.y, s.currentRect.width, s.currentRect.height].map(Math.round)
      }))
    });
  });
  watch('longtask', (e) => m.longTasks.push({ start: e.startTime, duration: e.duration }));
  watch('event', (e) => {
    if (!e.interactionId) return;
    m.interactions.push({
      id: e.interactionId, name: e.name, duration: e.duration,
      delay: e.processingStart - e.startTime,
      processing: e.processingEnd - e.processingStart
    });
  }, { durationThreshold: 16 });
  /* Fires once per batch of faces; the last one is when text and icons
     stopped changing. */
  const hook = () => {
    if (!document.fonts) return;
    document.fonts.addEventListener('loadingdone', (event) => {
      m.fontsDone = performance.now();
      m.fontLoads += event.fontfaces ? event.fontfaces.length : 0;
    });
  };
  hook();
})();`;

const COLLECT = `(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const p = window.__perf || {};
  const marks = (name) => { const e = performance.getEntriesByName(name)[0]; return e ? e.startTime : null; };
  const start = marks('wf-script-start'), end = marks('wf-script-end');
  /* The queue of the script's first init is the first one read, whichever
     task it is read in. Popovers are placed again through a queue on load
     and when the fonts land; those come after it and are not start-up. */
  const queue = (window.__measureTimes || []).slice(0, 1);
  /* Read in a task of its own, after the script's last line, it is not in
     the span between the two marks and is added to it. */
  const queueAfter = queue.length && end !== null && queue[0][0] >= end ? queue[0][1] + queue[0][2] : 0;
  return {
    ttfb: nav.responseStart,
    domInteractive: nav.domInteractive,
    dcl: nav.domContentLoadedEventEnd,
    load: nav.loadEventEnd,
    html: { transfer: nav.transferSize, encoded: nav.encodedBodySize, decoded: nav.decodedBodySize },
    fcp: p.fcp, lcp: p.lcp, lcpElement: p.lcpElement, cls: p.cls,
    shifts: p.shifts || [],
    longTasks: p.longTasks || [],
    fontsDone: p.fontsDone, fontLoads: p.fontLoads,
    resources: performance.getEntriesByType('resource').map((r) => ({
      path: r.name.replace(location.origin, ''),
      initiator: r.initiatorType,
      transfer: r.transferSize, encoded: r.encodedBodySize, decoded: r.decodedBodySize,
      start: r.startTime, end: r.responseEnd
    })),
    domNodes: document.getElementsByTagName('*').length,
    scrollbars: document.querySelectorAll('.scrollbar').length,
    behaviorTimes: window.__behaviorTimes || null,
    measureTimes: queue,
    scriptRun: start !== null && end !== null ? end - start + queueAfter : null
  };
})()`;

async function openPage(client, contextId, profile) {
  const { targetId } = await client.send('Target.createTarget', {
    url: 'about:blank', browserContextId: contextId
  });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
  const session = client.session(sessionId);
  const view = profile.viewport;

  await session.send('Page.enable');
  await session.send('Network.enable');
  await session.send('Performance.enable');
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: view.width, height: view.height, deviceScaleFactor: view.dpr, mobile: view.mobile
  });
  if (view.mobile) {
    await session.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA });
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  }
  if (profile.network) {
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: profile.network.latency,
      downloadThroughput: profile.network.down,
      uploadThroughput: profile.network.up
    });
  }
  if (profile.cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
  await session.send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVERS });

  return {
    session,
    close: () => client.send('Target.closeTarget', { targetId }).catch(() => {})
  };
}

async function rendererMetrics(session) {
  const { metrics } = await session.send('Performance.getMetrics');
  const out = {};
  for (const { name, value } of metrics) out[name] = value;
  /* Performance.getMetrics reports the heap as of the last collection, which
     on a page that has only just loaded is before most of it existed. */
  try {
    const heap = await session.send('Runtime.getHeapUsage');
    out.JSHeapUsedSize = heap.usedSize;
  } catch { /* older browsers: keep the Performance figure */ }
  return out;
}

/* Loaded is not settled. The kit re-measures on window load and again when
   the last font lands, and a throttled CPU is still working through that
   after the load event. Wait until the fonts are in, no new request has
   appeared for a while, and the main thread has been quiet. */
async function settle(session, quietMs = 1200, timeout = 60000) {
  const started = Date.now();
  let last = '';
  let stableSince = Date.now();
  while (Date.now() - started < timeout) {
    const now = await evaluate(session, `(() => {
      const tasks = (window.__perf && window.__perf.longTasks) || [];
      return [
        document.fonts ? document.fonts.status : 'loaded',
        performance.getEntriesByType('resource').length,
        tasks.length
      ].join('|');
    })()`);
    if (now !== last) { last = now; stableSince = Date.now(); }
    if (now.startsWith('loaded') && Date.now() - stableSince >= quietMs) return;
    await sleep(150);
  }
}

function summariseLoad(page, renderer) {
  const fcp = page.fcp ?? 0;
  let tbt = 0, longTotal = 0, longest = 0;
  for (const task of page.longTasks) {
    longTotal += task.duration;
    if (task.duration > longest) longest = task.duration;
    /* Total Blocking Time counts only what blocks after first paint; a long
       task before it shows up as a later first paint instead. */
    if (task.start + task.duration > fcp) tbt += Math.max(0, task.duration - 50);
  }
  const bytes = { transfer: page.html.transfer, encoded: page.html.encoded, decoded: page.html.decoded };
  const byKind = { html: page.html.encoded, css: 0, js: 0, font: 0, other: 0 };
  for (const r of page.resources) {
    bytes.transfer += r.transfer;
    bytes.encoded += r.encoded;
    bytes.decoded += r.decoded;
    const kind = /\.css(\?|$)/.test(r.path) ? 'css'
      : /\.m?js(\?|$)/.test(r.path) ? 'js'
      : /\.(woff2?|ttf|otf)(\?|$)/.test(r.path) ? 'font' : 'other';
    byKind[kind] += r.encoded;
  }
  return {
    ttfb: page.ttfb,
    fcp: page.fcp,
    lcp: page.lcp,
    dcl: page.dcl,
    load: page.load,
    fontsDone: page.fontsDone,
    /* When the last thing that changes the picture has arrived. */
    visuallySettled: Math.max(page.lcp ?? 0, page.fontsDone ?? 0, page.fcp ?? 0),
    cls: page.cls,
    tbt,
    longTaskTotal: longTotal,
    longestTask: longest,
    requests: page.resources.length + 1,
    transferBytes: bytes.transfer,
    encodedBytes: bytes.encoded,
    decodedBytes: bytes.decoded,
    bytesByKind: byKind,
    scriptMs: renderer.ScriptDuration * 1000,
    styleMs: renderer.RecalcStyleDuration * 1000,
    layoutMs: renderer.LayoutDuration * 1000,
    taskMs: renderer.TaskDuration * 1000,
    heapBytes: renderer.JSHeapUsedSize,
    domNodes: page.domNodes,
    scrollbars: page.scrollbars,
    lcpElement: page.lcpElement,
    shifts: page.shifts,
    behaviorTimes: page.behaviorTimes,
    measureTimes: page.measureTimes,
    scriptRun: page.scriptRun,
    resources: page.resources
  };
}

async function loadOnce(client, contextId, url, profile) {
  const page = await openPage(client, contextId, profile);
  try {
    const loaded = page.session.waitFor('Page.loadEventFired', 240000);
    await page.session.send('Page.navigate', { url });
    await loaded;
    await settle(page.session);
    const data = await evaluate(page.session, COLLECT);
    const renderer = await rendererMetrics(page.session);
    return summariseLoad(data, renderer);
  } finally {
    await page.close();
  }
}

/* One cold load in a context that has never seen the site, then one warm
   load in the same context, which finds everything in the HTTP cache. */
export async function measureLoad(client, url, profile, { warm = true } = {}) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  try {
    const cold = await loadOnce(client, browserContextId, url, profile);
    const repeat = warm ? await loadOnce(client, browserContextId, url, profile) : null;
    return { cold, warm: repeat };
  } finally {
    await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}

/* ------------------------------------------------------------------ runtime */

const centreOf = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return null;
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  /* Present in the markup but not shown at this width. */
  if (!r.width || !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

async function click(session, selector) {
  const point = await evaluate(session, centreOf(selector));
  if (!point) return false;
  const base = { x: point.x, y: point.y, button: 'left', clickCount: 1 };
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
  await session.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
  await session.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
  return true;
}

const KEYS = { Escape: 27, Enter: 13, Tab: 9 };

async function press(session, key) {
  const base = { key, code: key, windowsVirtualKeyCode: KEYS[key], nativeVirtualKeyCode: KEYS[key] };
  await session.send('Input.dispatchKeyEvent', { ...base, type: 'rawKeyDown' });
  await session.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  return true;
}

function delta(before, after) {
  return {
    scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
    styleMs: (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000,
    layoutMs: (after.LayoutDuration - before.LayoutDuration) * 1000,
    taskMs: (after.TaskDuration - before.TaskDuration) * 1000
  };
}

/* Clicks each selector and reports how long the page took to paint a
   response — the same span Interaction to Next Paint measures — together
   with what the renderer spent on script, style and layout in doing so. */
export async function measureInteractions(client, url, profile, steps) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  /* Desktop pointer, so a click is a click rather than an emulated tap. */
  const page = await openPage(client, browserContextId, { ...profile, viewport: { ...profile.viewport, mobile: false } });
  const results = [];
  try {
    const loaded = page.session.waitFor('Page.loadEventFired', 240000);
    await page.session.send('Page.navigate', { url });
    await loaded;
    await settle(page.session);
    for (const step of steps) {
      await evaluate(page.session, 'window.__perf.interactions.length = 0');
      const before = await rendererMetrics(page.session);
      const found = step.key ? await press(page.session, step.key) : await click(page.session, step.selector);
      if (!found) { results.push({ name: step.name, missing: true }); continue; }
      /* Long enough for the transition the click started to finish. */
      await sleep(step.wait || 900);
      const after = await rendererMetrics(page.session);
      const entries = await evaluate(page.session, 'window.__perf.interactions');
      const inp = entries.reduce((max, e) => Math.max(max, e.duration), 0);
      const worst = entries.find((e) => e.duration === inp) || {};
      results.push({
        name: step.name,
        /* Event Timing rounds to 8ms and reports nothing under 16ms. */
        inp: inp || null,
        inputDelay: worst.delay ?? null,
        processing: worst.processing ?? null,
        ...delta(before, after)
      });
    }
  } finally {
    await page.close();
    await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
  return results;
}

/* Scrolls the page top to bottom one step per frame and reports what each
   frame cost. The kit draws its own scrollbars from a scroll listener, so
   this is the path where its script runs most often. */
export async function measureScroll(client, url, profile, frames = 180) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const page = await openPage(client, browserContextId, profile);
  try {
    const loaded = page.session.waitFor('Page.loadEventFired', 240000);
    await page.session.send('Page.navigate', { url });
    await loaded;
    await settle(page.session);
    const before = await rendererMetrics(page.session);
    const intervals = await evaluate(page.session, `new Promise((resolve) => {
      const el = document.scrollingElement;
      const max = el.scrollHeight - window.innerHeight;
      const out = [];
      let last = performance.now();
      let i = 0;
      function step(now) {
        out.push(now - last);
        last = now;
        i++;
        el.scrollTo({ top: max * i / ${frames}, behavior: 'instant' });
        if (i < ${frames}) requestAnimationFrame(step); else requestAnimationFrame(() => resolve(out));
      }
      requestAnimationFrame(step);
    })`);
    const after = await rendererMetrics(page.session);
    const info = await evaluate(page.session, `({
      height: document.scrollingElement.scrollHeight,
      scrollbars: document.querySelectorAll('.scrollbar').length
    })`);
    const sorted = intervals.slice(1).sort((a, b) => a - b);
    const spent = delta(before, after);
    return {
      frames,
      pageHeight: info.height,
      scrollbars: info.scrollbars,
      frameMedian: sorted[Math.floor(sorted.length / 2)],
      frameP95: sorted[Math.floor(sorted.length * 0.95)],
      frameMax: sorted[sorted.length - 1],
      /* A frame that took more than one and a half 60Hz intervals. */
      slowFrames: sorted.filter((ms) => ms > 25).length,
      scriptPerFrame: spent.scriptMs / frames,
      stylePerFrame: spent.styleMs / frames,
      layoutPerFrame: spent.layoutMs / frames,
      taskPerFrame: spent.taskMs / frames
    };
  } finally {
    await page.close();
    await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}

/* ----------------------------------------------------------------- coverage */

/* How much of the stylesheet and the script a page actually used by the time
   it had loaded and settled. Nothing is clicked, so behavior that only runs
   on interaction counts as unused; read it as "needed to show the page". */
export async function measureCoverage(client, url, profile) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const page = await openPage(client, browserContextId, profile);
  const session = page.session;
  const sheets = new Map();
  const stop = session.onEvent((message) => {
    if (message.method === 'CSS.styleSheetAdded') {
      const header = message.params.header;
      sheets.set(header.styleSheetId, { url: header.sourceURL, length: header.length });
    }
  });
  try {
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    await session.send('Profiler.enable');
    await session.send('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
    await session.send('CSS.startRuleUsageTracking');

    const loaded = session.waitFor('Page.loadEventFired', 240000);
    await session.send('Page.navigate', { url });
    await loaded;
    await settle(session);

    const { result: scripts } = await session.send('Profiler.takePreciseCoverage');
    const { ruleUsage } = await session.send('CSS.stopRuleUsageTracking');
    /* Rule usage lists the rules that matched something and says nothing of
       the rest, so the denominator has to be counted separately. */
    const ruleTotals = await evaluate(session, `(() => {
      const count = (rules) => {
        let n = 0;
        for (const rule of rules) {
          if (rule.selectorText !== undefined && rule.style) n++;
          if (rule.cssRules && rule.cssRules.length) n += count(rule.cssRules);
        }
        return n;
      };
      const out = {};
      for (const sheet of document.styleSheets) {
        try { out[sheet.href || location.href] = count(sheet.cssRules); } catch (error) {}
      }
      return out;
    })()`);

    const js = [];
    for (const script of scripts) {
      if (!script.url || !script.url.startsWith('http')) continue;
      const ranges = [];
      for (const fn of script.functions) for (const range of fn.ranges) ranges.push(range);
      /* Outer ranges first, so an uncalled block inside a called function
         overwrites its parent's "used" rather than the other way round. */
      ranges.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
      const length = ranges.reduce((max, r) => Math.max(max, r.endOffset), 0);
      const used = new Uint8Array(length);
      for (const r of ranges) used.fill(r.count > 0 ? 1 : 0, r.startOffset, r.endOffset);
      js.push({ url: script.url, length, used });
    }

    const css = [];
    for (const [id, sheet] of sheets) {
      if (!sheet.url || !sheet.url.startsWith('http')) continue;
      const rules = ruleUsage.filter((rule) => rule.styleSheetId === id);
      css.push({
        url: sheet.url,
        length: sheet.length,
        totalRules: ruleTotals[sheet.url] ?? null,
        rules: rules.map((rule) => ({ start: rule.startOffset, end: rule.endOffset, used: rule.used }))
      });
    }
    return { js, css };
  } finally {
    stop();
    await page.close();
    await client.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}
