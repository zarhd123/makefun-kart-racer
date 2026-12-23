// cdp.mjs — headless Chromium driver for playtest + screenshots (CDP, no deps).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = join(homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

export async function launchGame(query = '') {
  const root = join(here, 'game');
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const chrome = spawn(CHROME, [
    '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--window-size=1280,800', '--remote-debugging-port=0',
    '--user-data-dir=/tmp/kart-racer-chrome', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    chrome.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    chrome.on('exit', () => reject(new Error('chrome exited: ' + buf.slice(-400))));
    setTimeout(() => reject(new Error('chrome start timeout')), 15000);
  });
  const browser = await connect(wsUrl);
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const page = {
    send: (method, params) => browser.send(method, params, sessionId),
    async eval(expression) {
      const r = await page.send('Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 600));
      return r.result.value;
    },
    async keyDown(key) {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key.length === 1 ? key : '' });
    },
    async keyUp(key) {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
    },
    async key(key) { await page.keyDown(key); await sleep(120); await page.keyUp(key); },
    async summary() { return page.eval('window.__game.summary()'); },
    async screenshot(format = 'png', quality = 88) {
      const params = { format, captureBeyondViewport: false };
      if (format === 'jpeg') params.quality = quality;
      const r = await page.send('Page.captureScreenshot', params);
      return Buffer.from(r.data, 'base64');
    },
    async close() { chrome.kill(); server.close(); },
  };
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride',
    { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${query}` });
  await sleep(900);
  return page;
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve: ok, reject: bad } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) bad(new Error(JSON.stringify(msg.error)));
        else ok(msg.result);
      }
    };
    ws.onerror = reject;
    ws.onopen = () => resolve({
      send(method, params = {}, sessionId) {
        return new Promise((ok, bad) => {
          const msgId = ++id;
          pending.set(msgId, { resolve: ok, reject: bad });
          ws.send(JSON.stringify({ id: msgId, method, params, sessionId }));
        });
      },
    });
  });
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
