/**
 * Screenshot the real editor (?edit) with headless Chrome, waiting for a ready signal instead
 * of a fixed wait (sandbox/MOCKUP-PROTOCOL.md §3):
 *
 *   npm run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1]
 *                         [--click "<css selector>"]... [--js "<expression>"]...
 *
 * Ready = the editor's panel and preview frame are drawn, the preview's document is loaded with
 * its sections, and the fonts are in. --click / --js run in order after that (a click waits for
 * ready again). Exits non-zero, with no PNG, when the editor didn't get ready in 30 s or shows
 * "Could not load content" / "Failed to fetch". DPR 1 unless --dpr.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './chrome-cdp.mjs';

const FONT_READY = fileURLToPath(
  new URL('../src/editor/lib/font-ready.js', import.meta.url),
).replace(/\\/g, '/');

const args = process.argv.slice(2);
const opt = { out: 'editor.png', width: 1440, height: 900, dpr: 1 };
const steps = [];
let url = '';
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') opt.out = args[++i];
  else if (a === '--width') opt.width = Number(args[++i]);
  else if (a === '--height') opt.height = Number(args[++i]);
  else if (a === '--dpr') opt.dpr = Number(args[++i]);
  else if (a === '--click') steps.push({ click: args[++i] });
  else if (a === '--js') steps.push({ js: args[++i] });
  else url = a;
}
if (!url) {
  console.error(
    'usage: npm run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1] [--click "<selector>"]... [--js "<expression>"]...',
  );
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the editor panel and the preview are there, the preview page is loaded with content, fonts in
const READY = `(() => {
  const boot = document.querySelector('.ed-boot');
  if (boot && boot.textContent.includes('Could not load')) return 'error: ' + boot.textContent.trim();
  if (!document.querySelector('.ed-panel') || !document.querySelector('main.ed-stage')) return '';
  const frame = document.querySelector('iframe.ed-frame');
  const doc = frame && frame.contentDocument;
  if (!doc || doc.readyState !== 'complete' || !doc.body || !doc.body.querySelector('[data-sec], section, header')) return '';
  if (document.fonts.status !== 'loaded') return '';
  const text = document.body.innerText + ' ' + doc.body.innerText;
  if (text.includes('Failed to fetch')) return 'error: Failed to fetch';
  return 'ok';
})()`;

const { send, evaluate, png, close } = await launchChrome({ dpr: opt.dpr });
let code = 0;
try {
  await send('Emulation.setDeviceMetricsOverride', {
    width: opt.width,
    height: opt.height,
    deviceScaleFactor: opt.dpr,
    mobile: false,
  });
  const ready = async () => {
    for (let i = 0; i < 300; i++) {
      const state = await evaluate(READY).catch(() => '');
      if (state === 'ok') return;
      if (state.startsWith('error')) throw new Error(state);
      await sleep(100);
    }
    throw new Error('The editor was not ready in 30 s');
  };
  await send('Page.navigate', { url });
  await ready();
  for (const step of steps) {
    if (step.click)
      await evaluate(
        `(() => { const el = document.querySelector(${JSON.stringify(step.click)}); if (!el) throw new Error('No element ' + ${JSON.stringify(step.click)}); el.click(); })()`,
      );
    else await evaluate(step.js);
    await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await ready();
  }
  // fonts: wait for them, also in the preview frame, and load again any face whose request
  // headless Chrome cancelled (src/editor/lib/font-ready.js)
  const fonts = await evaluate(`(async () => {
    const { fontsReady } = await import('/@fs/' + ${JSON.stringify(FONT_READY)});
    const report = await fontsReady(document);
    for (const frame of document.querySelectorAll('iframe')) {
      try {
        if (frame.contentDocument) await fontsReady(frame.contentDocument);
      } catch {}
    }
    return report;
  })()`);
  if (fonts?.recovered?.length)
    console.error(
      `editor-shot: loaded again after a cancelled request: ${fonts.recovered.join(', ')}`,
    );
  const out = resolve(opt.out);
  mkdirSync(dirname(out), { recursive: true });
  await png(out);
  console.log(out);
} catch (err) {
  console.error(`editor-shot: ${err.message}; no PNG saved`);
  code = 1;
} finally {
  close();
}
process.exit(code);
