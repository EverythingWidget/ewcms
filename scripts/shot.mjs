/**
 * Screenshots with the Playwright library on the installed Chrome (#30): the one launch, wait
 * and capture that scripts/mock.mjs (sandbox mocks) and scripts/editor-shot.mjs (the real
 * editor) share.
 *
 * Both pages set a ready flag, `data-ready` on their root (src/editor/lib/page-ready.js): "ok"
 * once drawn with the fonts in, "failed" when they can't be shot. waitReady() waits for it, with
 * no time limit: a cold dev server that compiles for a minute is simply waited for.
 * Chrome: CHROME, else Playwright's "chrome" channel (the installed Google Chrome).
 */
import { chromium } from 'playwright-core';

export const READY = '[data-ready]';

/** Open a headless Chrome page of `width`×`height` CSS px at `dpr` (1: normal resolution). */
export async function openShot({ width, height, dpr = 1 }) {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
  });
  const page = await context.newPage();
  return {
    page,
    /** Resize the viewport (CSS px). */
    viewport: (w, h) => page.setViewportSize({ width: w, height: h }),
    /** A PNG of the viewport, or of `clip` ({ x, y, width, height }, CSS px), into `out`. */
    png: (out, clip) => page.screenshot({ path: out, ...(clip ? { clip } : {}) }),
    close: () => browser.close(),
  };
}

/**
 * Resolves when the page's ready flag is set: 'ok', or 'failed' with its reason. `failed` is
 * also a page that drew but shows "Failed to fetch" (a part of it didn't load). No time limit.
 */
export async function waitReady(page) {
  for (;;) {
    try {
      const flag = await page.waitForSelector(READY, { state: 'attached', timeout: 0 });
      const state = await flag.getAttribute('data-ready');
      // taken away again meanwhile (the preview loads a page): wait for it to come back
      if (!state) continue;
      if (state === 'failed')
        return { state, error: (await flag.getAttribute('data-ready-error')) || 'failed' };
      const text = await page.evaluate(() => {
        let text = globalThis.document.body?.innerText || '';
        for (const frame of globalThis.document.querySelectorAll('iframe')) {
          try {
            text += ' ' + (frame.contentDocument?.body?.innerText || '');
          } catch {
            /* another origin */
          }
        }
        return text;
      });
      if (text.includes('Failed to fetch')) return { state: 'failed', error: 'Failed to fetch' };
      return { state: 'ok' };
    } catch (err) {
      // the page navigated while waiting (Vite reloading a cold page): wait in the new one
      if (!/navigation|context was destroyed|detached/i.test(String(err?.message))) throw err;
    }
  }
}

/**
 * After a click step: have the page check its ready flag again (fonts, running animations),
 * then wait for it.
 */
export async function recheckReady(page) {
  await page.evaluate(() => globalThis.window.__ewcmsReady?.check()).catch(() => {}); // navigated meanwhile: the new page sets its own flag
  return waitReady(page);
}

/**
 * A positive number from a flag (`--width 1440`). Throws a clear message when the value is
 * missing, another flag, or not a positive number.
 */
export function numberArg(flag, value) {
  const n = Number(value);
  if (value === undefined || String(value).startsWith('--') || !Number.isFinite(n) || n <= 0)
    throw new Error(
      `${flag} needs a positive number${value === undefined ? '' : `, got "${value}"`}`,
    );
  return n;
}

/** The value after a flag that takes text (`--out file.png`, `--click "<selector>"`). */
export function textArg(flag, value) {
  if (value === undefined) throw new Error(`${flag} needs a value`);
  return value;
}
