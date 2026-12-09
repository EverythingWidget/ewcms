/**
 * The ready flag screenshots wait for (#30): `data-ready` on the page's root (#editor in the
 * editor, #sandbox in the sandbox).
 *
 *   data-ready="ok"      the page is drawn (the editor: its preview has rendered) and the fonts
 *                        are in (fontsReady, which also loads again a face whose request
 *                        headless Chrome cancelled)
 *   data-ready="failed"  the page can't be shot; why is in `data-ready-error`
 *
 * scripts/shot.mjs waits for the attribute. A page that redraws (the preview loads another page)
 * takes it away and sets it again once it is drawn again, so a click step waits for the redraw.
 */
import { gsap } from 'gsap';
import { fontsReady } from './font-ready.js';
import { within } from './settle.js';

const nextFrame = () =>
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** The finite animations running in `doc` and its same-origin frames (an opening dialog's fade). */
function animations(doc) {
  const own = doc
    .getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
  for (const frame of doc.querySelectorAll('iframe')) {
    try {
      if (frame.contentDocument) own.push(...animations(frame.contentDocument));
    } catch {
      /* another origin */
    }
  }
  return own;
}

/**
 * The ready flag of `root`.
 * - drawn(): the page is drawn: after fonts (and running animations) it is "ok".
 * - reset(): it is drawing again (the preview loads a page): the flag goes until drawn().
 * - failed(why): it can't be shot.
 */
export function readyFlag(root) {
  let drawn = false;
  let failure = '';
  let run = 0;

  const clear = () => {
    root.removeAttribute('data-ready');
    root.removeAttribute('data-ready-error');
  };
  const fail = (why) => {
    root.setAttribute('data-ready-error', why);
    root.setAttribute('data-ready', 'failed');
  };

  async function fonts() {
    const report = await fontsReady(document);
    for (const frame of document.querySelectorAll('iframe')) {
      try {
        if (frame.contentDocument) await fontsReady(frame.contentDocument);
      } catch {
        /* another origin */
      }
    }
    if (report.recovered.length)
      console.warn(`fonts loaded again after a cancelled request: ${report.recovered.join(', ')}`);
  }

  /** Fonts in, animations done, then "ok" (unless a newer run or a reset came meanwhile). */
  async function settle(mine) {
    await fonts();
    await nextFrame();
    // (a paused animation never finishes: at most 2 s)
    await within(Promise.allSettled(animations(document).map((a) => a.finished)), 2000);
    // the editor's GSAP motion (the pages list's slide, a collapsible opening) runs on its own
    // ticker, not as a CSS animation; endless tweens (repeat -1) don't count, and 2 s at most
    const began = performance.now();
    const moving = () =>
      gsap.globalTimeline
        .getChildren(false, true, true)
        .some((t) => t.isActive() && t.repeat() !== -1);
    while (moving()) {
      if (performance.now() - began > 2000) break;
      await nextFrame();
    }
    if (mine !== run || !drawn || failure) return;
    root.setAttribute('data-ready', 'ok');
  }

  const flag = {
    drawn() {
      drawn = true;
      if (!failure) void settle(++run);
    },
    reset() {
      drawn = false;
      run++;
      if (!failure) clear();
    },
    failed(why) {
      failure = String(why || 'failed');
      run++;
      fail(failure);
    },
    /**
     * Check again before a shot (after a click step): once drawn, fonts (a popup may use a font
     * not drawn before) and animations. Resolves with the flag's value ('' while not drawn).
     */
    async check() {
      if (failure || !drawn) return root.getAttribute('data-ready') || '';
      const mine = ++run;
      clear();
      await settle(mine);
      return root.getAttribute('data-ready') || '';
    },
  };
  window.__ewcmsReady = flag;
  return flag;
}
