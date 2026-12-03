/* A static file server for the benchmark.

   It does the three things a plain file server does not, and that decide
   what a load time means:

   - compresses the way a real host would (gzip or brotli), because nobody
     ships this kit uncompressed and the difference is a factor of four;
   - sends cache headers, so a second visit can be measured as one;
   - can misbehave on purpose, repeatably, to stand in for an unstable
     connection. Chromium's own throttling shapes speed and latency well but
     has no notion of a request that hangs for a while. */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json'
};

/* Already-compressed formats gain nothing from a second pass. */
const COMPRESSIBLE = /^(text\/|application\/json|image\/svg)/;

export function compress(buffer, encoding) {
  if (encoding === 'gzip') return gzipSync(buffer, { level: 6 });
  if (encoding === 'br') {
    return brotliCompressSync(buffer, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 11,
        [constants.BROTLI_PARAM_SIZE_HINT]: buffer.length
      }
    });
  }
  return buffer;
}

/* Small, fast and seedable: the same seed misbehaves the same way every run,
   so two candidates are compared against the same bad connection. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Wraps the kit's script so each behavior reports how long it took, without
   editing the file on disk. Throws if the source has moved on and the hook
   points are gone, rather than silently measuring nothing. */
export function instrument(source, mode) {
  const call = 'BEHAVIORS[name](root);';
  if (source.split(call).length !== 2) {
    throw new Error('instrument(): expected exactly one "BEHAVIORS[name](root);" in design_language.js');
  }
  /* The first behavior to read a layout property pays for the whole page's
     first style and layout pass, and every one after it pays for whatever the
     one before invalidated. "flush" settles layout before the clock starts,
     so a behavior is charged only for its own work, and records what was
     pending as a third figure. It changes the total, so the plain mode is
     still what the totals are read from. */
  const flush = mode === 'flush'
    ? 'var __f0 = performance.now(); void document.documentElement.offsetHeight; '
    : 'var __f0 = performance.now(); ';
  const timed = flush +
    'var __t0 = performance.now(); BEHAVIORS[name](root); ' +
    '(window.__behaviorTimes = window.__behaviorTimes || []).push([name, performance.now() - __t0, __t0 - __f0]);';
  /* The behaviors hand what they need measured to a queue, which is run once
     they have all finished (measured() in the script). It is timed the same
     way: what the behaviors left for layout to do, and then the queue's own
     reads, writes and the layouts between its stages. */
  const queue = 'flushMeasured();';
  if (source.split(queue).length !== 2) {
    throw new Error('instrument(): expected exactly one "flushMeasured();" in design_language.js');
  }
  const at = source.indexOf(queue);
  const timedQueue = flush +
    'var __m0 = performance.now(); flushMeasured(); ' +
    '(window.__measureTimes = window.__measureTimes || []).push([__m0, performance.now() - __m0, __m0 - __f0]);';
  source = source.slice(0, at) + timedQueue + source.slice(at + queue.length);
  /* The script reads the queue of its first init in a task of its own, and
     the browser may lay the page out and draw it in between. That is what
     ships and what the plain mode times. "flush" is there to charge each part
     for its own work, so it has the queue read on the spot instead: otherwise
     the layout of what the behaviors wrote is charged to nobody on the loads
     where the browser got to it first. */
  const hold = 'later(settleHeld);';
  if (source.split(hold).length !== 2) {
    throw new Error('instrument(): expected exactly one "later(settleHeld);" in design_language.js');
  }
  if (mode === 'flush') source = source.replace(hold, 'settleHeld();');
  return 'performance.mark("wf-script-start");\n' +
    source.replace(call, timed) +
    '\nperformance.mark("wf-script-end");\n';
}

/* Points a page at the kit's full files or at its minified ones, whichever
   it links on disk, without a second copy of the page. Asked for per request,
   with ?kit=source or ?kit=min, so one run can load the same page both ways. */
export function useKit(html, path, kit) {
  let count = 0;
  /* Only in the tags that load the kit. The showcase pages also quote those
     tags in their code samples, and a sample is content, not a reference. */
  const out = html.replace(/(<(?:link|script)\b[^>]*?)design_language(?:\.min)?\.(css|js)(?=["'])/g, (match, before, kind) => {
    count++;
    return `${before}design_language.${kit === 'min' ? 'min.' : ''}${kind}`;
  });
  if (!count) throw new Error(`${path}: asked for ?kit=${kit}, but the page links neither the kit's stylesheet nor its script`);
  return out;
}

/* Adds the preload tags README.md documents to a page's <head>, after its
   stylesheet, so a page can be timed with and without them without a second
   copy of it. Asked for per request, with ?preload=fonts. The fonts are found
   where the stylesheet's own link says the kit is. */
export function preloadFonts(html, path) {
  const link = /<link rel="stylesheet" href="([^"]*)design_language(?:\.min)?\.css">/.exec(html);
  if (!link) throw new Error(`${path}: asked for ?preload=fonts, but the page does not link the kit's stylesheet`);
  if (/<link rel="preload"[^>]*\bas="font"/.test(html.slice(0, html.indexOf('</head>')))) {
    throw new Error(`${path}: asked for ?preload=fonts, but the page preloads fonts already`);
  }
  const tags = ['Roboto-400', 'Sora-600', 'RobotoMono-400'].map((name) =>
    `<link rel="preload" href="${link[1]}assets/fonts/${name}.woff2" as="font" type="font/woff2" crossorigin>`);
  const at = link.index + link[0].length;
  return `${html.slice(0, at)}\n${tags.join('\n')}${html.slice(at)}`;
}

export async function startServer({ root, compression = 'gzip', maxAge = 3600, port: wanted = 0 } = {}) {
  const base = resolve(root);
  const cache = new Map();

  const state = {
    compression,
    instrument: false,
    /* An attribute to add to every page's <html>, to switch a kit feature
       off for an A/B run without editing the pages. */
    htmlAttribute: null,
    /* { seed, jitterMs, stallChance, stallMs } or null. */
    flaky: null,
    random: null,
    /* One entry per response, for byte accounting. */
    log: []
  };

  function setFlaky(options) {
    state.flaky = options || null;
    state.random = options ? mulberry32(options.seed || 1) : null;
  }

  async function load(path, encoding, instrumented, kit, dir, preload) {
    const info = await stat(path);
    if (!info.isFile()) throw Object.assign(new Error('Not a file'), { code: 'ENOENT' });
    const attribute = path.endsWith('.html') ? state.htmlAttribute : null;
    const key = `${path}|${encoding}|${instrumented}|${attribute}|${kit}|${dir}|${preload}|${info.mtimeMs}`;
    if (cache.has(key)) return cache.get(key);
    let raw = await readFile(path);
    if (instrumented) raw = Buffer.from(instrument(raw.toString('utf8'), instrumented));
    if (attribute) {
      const source = raw.toString('utf8');
      if (!source.includes('<html ')) throw new Error(`${path}: no <html …> tag to put ${attribute} on`);
      raw = Buffer.from(source.replace('<html ', `<html ${attribute} `));
    }
    if (kit) raw = Buffer.from(useKit(raw.toString('utf8'), path, kit));
    if (preload) raw = Buffer.from(preloadFonts(raw.toString('utf8'), path));
    /* ?dir=rtl: the page as a right-to-left reader would be served it. */
    if (dir) {
      const source = raw.toString('utf8');
      if (!source.includes('<html ')) throw new Error(`${path}: no <html …> tag to put dir on`);
      raw = Buffer.from(source.replace('<html ', `<html dir="${dir}" `));
    }
    const type = TYPES[extname(path).toLowerCase()] || 'application/octet-stream';
    const shrink = encoding !== 'none' && COMPRESSIBLE.test(type) && raw.length > 256;
    const entry = {
      type,
      rawBytes: raw.length,
      body: shrink ? compress(raw, encoding) : raw,
      encoding: shrink ? encoding : null
    };
    cache.set(key, entry);
    return entry;
  }

  const server = createServer(async (request, response) => {
    let pathname, kit = null, dir = null, preload = false;
    try {
      const url = new URL(request.url, 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith('.html') || pathname.endsWith('/')) {
        const wanted = url.searchParams.get('kit');
        if (wanted === 'min' || wanted === 'source') kit = wanted;
        if (url.searchParams.get('dir') === 'rtl') dir = 'rtl';
        preload = url.searchParams.get('preload') === 'fonts';
      }
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const path = normalize(join(base, pathname));
    if (path !== base && !path.startsWith(base + sep)) {
      response.writeHead(403).end();
      return;
    }

    const accepts = String(request.headers['accept-encoding'] || '');
    const encoding = state.compression !== 'none' && accepts.includes(state.compression)
      ? state.compression : 'none';
    /* false, true, or 'flush'. */
    const instrumented = pathname.endsWith('/design_language.js') ? state.instrument : false;

    let entry;
    try {
      entry = await load(path, encoding, instrumented, kit, dir, preload);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      state.log.push({ path: pathname, status: 404, bytes: 0 });
      return;
    }

    const headers = {
      'content-type': entry.type,
      'content-length': entry.body.length,
      'cache-control': maxAge > 0 ? `public, max-age=${maxAge}` : 'no-store',
      vary: 'accept-encoding'
    };
    if (entry.encoding) headers['content-encoding'] = entry.encoding;
    state.log.push({
      path: pathname, status: 200, bytes: entry.body.length,
      rawBytes: entry.rawBytes, encoding: entry.encoding
    });

    const send = () => {
      response.writeHead(200, headers);
      const flaky = state.flaky;
      if (flaky && state.random() < flaky.stallChance && entry.body.length > 2048) {
        /* Half the body, a pause, then the rest: a connection that went away
           mid-transfer and came back. */
        const half = entry.body.length >> 1;
        response.write(entry.body.subarray(0, half));
        setTimeout(() => response.end(entry.body.subarray(half)), flaky.stallMs);
      } else {
        response.end(entry.body);
      }
    };

    if (state.flaky && state.flaky.jitterMs) {
      setTimeout(send, Math.round(state.random() * state.flaky.jitterMs));
    } else {
      send();
    }
  });

  /* A port of the system's choosing, unless one was asked for. */
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(wanted, '127.0.0.1', done);
  });
  const { port } = server.address();

  return {
    origin: `http://127.0.0.1:${port}`,
    state,
    setFlaky,
    close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(done); })
  };
}
