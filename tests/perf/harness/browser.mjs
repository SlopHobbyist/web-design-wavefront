/* A Chromium launcher and a minimal Chrome DevTools Protocol client.

   No dependencies: Node's built-in WebSocket (Node 22+) speaks to the
   browser's debugging port directly. That keeps the harness in step with the
   kit it measures, which has no dependencies either. */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = {
  chrome: [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ],
  edge: [
    process.env.EDGE_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/microsoft-edge'
  ]
};

export function findBrowser(name) {
  if (name && existsSync(name)) return name;
  const list = CANDIDATES[name || 'chrome'];
  if (!list) throw new Error(`Unknown browser "${name}". Use chrome, edge, or a path to a Chromium binary.`);
  const found = list.find((path) => path && existsSync(path));
  if (!found) throw new Error(`No ${name || 'chrome'} binary found. Set CHROME_PATH or pass --browser <path>.`);
  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ browser = 'chrome', headless = true, tmp } = {}) {
  const binary = findBrowser(browser);
  const profile = await mkdtemp(join(tmp || process.env.PERF_TMP || tmpdir(), 'wavefront-perf-'));
  const args = [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-component-update',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-features=Translate,OptimizationHints,MediaRouter',
    /* Timers and rendering in a window nobody is looking at are throttled by
       default, which would show up as noise in every number here. */
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--window-size=1350,940',
    'about:blank'
  ];
  if (headless) args.unshift('--headless=new');

  const child = spawn(binary, args, { stdio: 'ignore' });
  let exited = false;
  child.on('exit', () => { exited = true; });

  /* The browser writes the port it chose, and the path of its browser-level
     socket, to this file once it is listening. */
  const portFile = join(profile, 'DevToolsActivePort');
  let endpoint = null;
  for (let i = 0; i < 200 && !endpoint; i++) {
    if (exited) throw new Error(`${binary} exited before opening a debugging port.`);
    try {
      const [port, path] = (await readFile(portFile, 'utf8')).trim().split('\n');
      if (port && path) endpoint = `ws://127.0.0.1:${port}${path}`;
    } catch { /* not written yet */ }
    if (!endpoint) await sleep(50);
  }
  if (!endpoint) { child.kill(); throw new Error('Timed out waiting for the debugging port.'); }

  const client = await connect(endpoint);
  const version = await client.send('Browser.getVersion');

  return {
    client,
    binary,
    version: version.product,
    userAgent: version.userAgent,
    async close() {
      try { await client.send('Browser.close'); } catch { /* already gone */ }
      for (let i = 0; i < 60 && !exited; i++) await sleep(50);
      if (!exited) child.kill();
      /* The profile is still being released by the OS for a moment after the
         process ends, most noticeably on Windows. */
      for (let i = 0; i < 10; i++) {
        try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(200); }
      }
    }
  };
}

function connect(endpoint) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Set();

    socket.addEventListener('error', () => reject(new Error(`Could not connect to ${endpoint}`)));
    socket.addEventListener('close', () => {
      for (const { reject: fail, method } of pending.values()) fail(new Error(`Connection closed during ${method}`));
      pending.clear();
    });
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const waiting = pending.get(message.id);
        if (!waiting) return;
        pending.delete(message.id);
        if (message.error) waiting.reject(new Error(`${waiting.method}: ${message.error.message}`));
        else waiting.resolve(message.result);
        return;
      }
      for (const listener of listeners) listener(message);
    });
    socket.addEventListener('open', () => {
      const client = {
        send(method, params = {}, sessionId) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { resolve: res, reject: rej, method });
            socket.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
          });
        },
        /* Calls back for every event, on every session. Returns the function
           that stops it. */
        onEvent(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        /* Resolves with the params of the first matching event. */
        waitFor(method, sessionId, timeout = 120000) {
          return new Promise((res, rej) => {
            const timer = setTimeout(() => { stop(); rej(new Error(`Timed out waiting for ${method}`)); }, timeout);
            const stop = client.onEvent((message) => {
              if (message.method !== method) return;
              if (sessionId && message.sessionId !== sessionId) return;
              clearTimeout(timer);
              stop();
              res(message.params);
            });
          });
        },
        /* A session bound to one target, so callers do not thread the id. */
        session(sessionId) {
          return {
            id: sessionId,
            send: (method, params) => client.send(method, params, sessionId),
            waitFor: (method, timeout) => client.waitFor(method, sessionId, timeout),
            onEvent: (listener) => client.onEvent((message) => {
              if (message.sessionId === sessionId) listener(message);
            })
          };
        }
      };
      resolve(client);
    });
  });
}

/* Evaluates an expression in the page and hands back its JSON value. */
export async function evaluate(session, expression) {
  const result = await session.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true
  });
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails;
    throw new Error(`Page threw: ${detail.exception?.description || detail.text}`);
  }
  return result.result.value;
}

export { sleep };
