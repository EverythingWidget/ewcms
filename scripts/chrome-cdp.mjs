/**
 * Headless Chrome over the DevTools protocol, for the screenshot scripts (scripts/mock.mjs,
 * scripts/editor-shot.mjs): one launch, one page, send() / evaluate() / a PNG of the page.
 * Chrome: CHROME, else the usual install path (/usr/bin/google-chrome on Linux).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function defaultChrome() {
  const win = [
    process.env.PROGRAMFILES,
    process.env['PROGRAMFILES(X86)'],
    process.env.LOCALAPPDATA,
  ].map((d) => d && join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const list = process.platform === 'win32' ? win : process.platform === 'darwin' ? [mac] : [];
  return list.find((p) => p && existsSync(p)) || '/usr/bin/google-chrome';
}

/** Launch headless Chrome and connect to its page. `dpr` is the device scale: 1 (normal) by default, 2 for 2x shots. */
export async function launchChrome({ dpr = 1 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'mock-chrome-'));
  const chrome = spawn(
    process.env.CHROME || defaultChrome(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      `--force-device-scale-factor=${dpr}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let devtools = '';
  for (let i = 0; i < 100 && !devtools; i++) {
    await sleep(100);
    try {
      devtools = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    } catch {
      /* not yet */
    }
  }
  const close = () => {
    chrome.kill();
    setTimeout(() => rmSync(profile, { recursive: true, force: true }), 300);
  };
  const [target] = (await (await fetch(`http://127.0.0.1:${devtools}/json/list`)).json()).filter(
    (t) => t.type === 'page',
  );
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (waiting.has(m.id)) {
      const { ok, fail } = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) fail(new Error(m.error.message));
      else ok(m.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      waiting.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      .value;
  /** A PNG of the page (or of `clip`: { x, y, width, height }, in CSS px) into `out`. */
  const png = async (out, clip) => {
    const { data } = await send('Page.captureScreenshot', {
      format: 'png',
      ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
    });
    writeFileSync(out, Buffer.from(data, 'base64'));
  };
  return { send, evaluate, png, close, ws };
}
