import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { enginePath } from './engine.mjs';

/* global document, window, requestAnimationFrame */

export const PLAYWRIGHT_HELP =
  'Playwright is missing. Add Playwright to the site as a dev dependency (`bun add -d playwright`) and install Chromium (`bunx playwright install chromium`).';
export const BROWSER_HELP =
  "Playwright's browser is missing. Add Playwright to the site as a dev dependency (`bun add -d playwright`) and install Chromium (`bunx playwright install chromium`).";

export async function resolvePlaywright(root) {
  const anchors = [enginePath('package.json'), path.join(root, 'package.json')];
  for (const anchor of anchors) {
    if (!fs.existsSync(anchor)) continue;
    try {
      const file = createRequire(anchor).resolve('playwright');
      return await import(pathToFileURL(file).href);
    } catch {
      // try the site next
    }
  }
  return null;
}

export async function settleDocument() {
  const abort = { stop: false };
  window.__spacingCheckSettleAbort = abort;
  const start = Date.now();
  const limit = 15000;
  const timedOut = () => abort.stop || Date.now() - start >= limit;
  const frames = (n) =>
    new Promise((resolve) => {
      const step = (left) => {
        if (left <= 0 || abort.stop) resolve();
        else requestAnimationFrame(() => step(left - 1));
      };
      step(n);
    });
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pageHeight = () =>
    Math.max(
      document.body ? document.body.scrollHeight : 0,
      document.documentElement ? document.documentElement.scrollHeight : 0,
    );
  const scrollInstant = (y) => {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  };
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const sameLayout = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!near(a[i], b[i])) return false;
    return true;
  };
  const layoutSnapshot = () => {
    const nums = [pageHeight()];
    const pushBox = (el) => {
      const r = el.getBoundingClientRect();
      nums.push(r.top, r.left, r.right, r.bottom, r.width, r.height);
    };
    for (const section of document.querySelectorAll('section')) {
      pushBox(section);
      for (const widget of section.children) pushBox(widget);
    }
    return nums;
  };
  const waitLayoutQuiet = async (quietMs, capMs) => {
    const capAt = capMs == null ? Infinity : Date.now() + capMs;
    let last = layoutSnapshot();
    let lastChange = Date.now();
    while (!timedOut() && Date.now() < capAt) {
      await sleep(20);
      if (timedOut()) return;
      const next = layoutSnapshot();
      if (!sameLayout(last, next)) {
        last = next;
        lastChange = Date.now();
      } else if (Date.now() - lastChange >= quietMs) return;
    }
  };
  const finiteAnimations = () => {
    if (!document.getAnimations) return [];
    return document.getAnimations().filter((anim) => {
      if (anim.playState === 'paused' || anim.playState === 'finished' || anim.playState === 'idle')
        return false;
      const timing = anim.effect && anim.effect.getTiming ? anim.effect.getTiming() : {};
      if (timing.iterations === Infinity) return false;
      const timeline = anim.timeline;
      if (timeline && document.timeline && timeline !== document.timeline) return false;
      return anim.playState === 'running' || anim.playState === 'pending';
    });
  };
  const animationsReady = async () => {
    const pending = finiteAnimations();
    await Promise.all(
      pending.map((anim) =>
        anim.finished && typeof anim.finished.then === 'function'
          ? anim.finished.then(
              () => {},
              () => {},
            )
          : Promise.resolve(),
      ),
    );
  };
  let settledY = null;
  const hereY = () => window.scrollY || window.pageYOffset || 0;
  const markSettled = () => {
    settledY = hereY();
  };
  const afterScroll = async () => {
    await frames(2);
    if (timedOut()) return;
    await sleep(150);
    if (timedOut()) return;
    await waitLayoutQuiet(100, 500);
    if (!timedOut()) markSettled();
  };
  const afterScrollIfMoved = async () => {
    if (settledY != null && near(hereY(), settledY)) return;
    await afterScroll();
  };
  const imageSrc = (img) => img.currentSrc || img.getAttribute('src') || img.src;
  const imageRendered = (img) => {
    const rects = typeof img.getClientRects === 'function' ? Array.from(img.getClientRects()) : [];
    if (!rects.some((r) => r.width > 0 || r.height > 0)) return false;
    if (window.getComputedStyle(img).visibility === 'hidden') return false;
    for (let n = img; n && n.nodeType === 1; n = n.parentElement) {
      if (window.getComputedStyle(n).display === 'none') return false;
    }
    return true;
  };
  const pendingImageSrcs = () => {
    const srcs = [];
    for (const img of document.images) {
      if (!imageRendered(img)) continue;
      const src = imageSrc(img);
      if (!src || img.complete) continue;
      srcs.push(src);
    }
    return srcs;
  };
  const waitImages = async (imgs) => {
    await Promise.all(
      imgs.map(async (img) => {
        if (!imageSrc(img)) return;
        if (!img.complete) {
          await new Promise((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
        }
        try {
          if (img.decode) await img.decode();
        } catch {
          return;
        }
      }),
    );
  };
  const imagesReady = async () => {
    await waitImages([...document.images].filter(imageRendered));
  };
  const inFirstViewport = (el) => {
    const r = el.getBoundingClientRect();
    const view = window.innerHeight || 0;
    return r.bottom > 0 && r.top < view;
  };
  const viewportImagesReady = async () => {
    await waitImages(
      [...document.images].filter((img) => imageRendered(img) && inFirstViewport(img)),
    );
  };
  const boxNums = (el) => {
    const r = el.getBoundingClientRect();
    return [r.top, r.left, r.right, r.bottom, r.width, r.height];
  };
  const topBoxes = () => {
    const items = [];
    let s = 0;
    for (const section of document.querySelectorAll('section')) {
      items.push({ name: 'section ' + s, nums: boxNums(section) });
      let w = 0;
      for (const widget of section.children) {
        items.push({ name: 'section ' + s + ' child ' + w, nums: boxNums(widget) });
        w += 1;
      }
      s += 1;
    }
    return items;
  };
  const firstViewportBoxes = () =>
    topBoxes().filter((item) => {
      const top = item.nums[0];
      const bottom = item.nums[3];
      const view = window.innerHeight || 0;
      return bottom > 0 && top < view;
    });
  const sameBoxes = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i].nums.length !== b[i].nums.length) return false;
      for (let j = 0; j < a[i].nums.length; j++)
        if (!near(a[i].nums[j], b[i].nums[j])) return false;
    }
    return true;
  };
  const differingBoxNames = (a, b) => {
    if (!a || !b) return ['layout'];
    if (a.length !== b.length) return ['box count'];
    const names = [];
    for (let i = 0; i < a.length; i++) {
      let diff = a[i].nums.length !== b[i].nums.length;
      if (!diff) {
        for (let j = 0; j < a[i].nums.length; j++)
          if (!near(a[i].nums[j], b[i].nums[j])) diff = true;
      }
      if (diff) names.push(a[i].name);
    }
    return names;
  };
  const restoreMatches = (initial, current) => sameBoxes(initial, current);
  const quietAll = async () => {
    const quietMs = 300;
    let lastChange = Date.now();
    let lastLayout = layoutSnapshot();
    let lastAnims = document.getAnimations ? document.getAnimations().length : 0;
    while (!timedOut()) {
      if (finiteAnimations().length) await animationsReady();
      if (timedOut()) return;
      const layout = layoutSnapshot();
      const anims = document.getAnimations ? document.getAnimations().length : 0;
      if (!sameLayout(layout, lastLayout) || anims !== lastAnims) {
        lastLayout = layout;
        lastAnims = anims;
        lastChange = Date.now();
      }
      if (Date.now() - lastChange >= quietMs) return;
      await sleep(20);
    }
  };
  const settleBottom = async () => {
    await imagesReady();
    if (timedOut()) return;
    await animationsReady();
    if (timedOut()) return;
    await quietAll();
    if (!timedOut()) markSettled();
  };
  const scrollThrough = async (fromY) => {
    const view = Math.max(1, window.innerHeight || 1);
    let y = fromY;
    while (!timedOut()) {
      const height = pageHeight();
      const maxY = Math.max(0, height - view);
      if (y > maxY) y = maxY;
      if (timedOut()) return;
      scrollInstant(y);
      await afterScrollIfMoved();
      if (timedOut()) return;
      if (y >= maxY) {
        if (timedOut()) return;
        scrollInstant(maxY);
        await afterScrollIfMoved();
        if (timedOut()) return;
        await settleBottom();
        if (timedOut()) return;
        if (pageHeight() > height + 1) {
          y = maxY;
          continue;
        }
        break;
      }
      y += view;
    }
  };
  const waitTopRestore = async (initial) => {
    const quietMs = 300;
    let lastLayout = layoutSnapshot();
    let lastChange = Date.now();
    while (!timedOut()) {
      if (finiteAnimations().length) await animationsReady();
      if (timedOut()) return false;
      const layout = layoutSnapshot();
      if (!sameLayout(lastLayout, layout)) {
        lastLayout = layout;
        lastChange = Date.now();
      }
      if (restoreMatches(initial, firstViewportBoxes()) && Date.now() - lastChange >= quietMs)
        return true;
      await sleep(20);
    }
    return false;
  };
  const settleLoadedTop = async () => {
    await frames(2);
    if (timedOut()) return;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (timedOut()) return;
    await viewportImagesReady();
    if (timedOut()) return;
    await animationsReady();
    if (timedOut()) return;
    await quietAll();
    if (!timedOut()) markSettled();
  };
  let restoreWarning = null;
  let restoreStarted = false;
  let restored = false;
  let topSnap = [];
  const settleTop = async () => {
    if (timedOut()) return;
    scrollInstant(0);
    await afterScrollIfMoved();
    if (timedOut()) return;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (timedOut()) return;
    await imagesReady();
    if (timedOut()) return;
    await animationsReady();
    if (timedOut()) return;
    restoreStarted = true;
    restored = await waitTopRestore(topSnap);
    if (timedOut()) return;
    if (!restored) {
      const diffs = differingBoxNames(topSnap, firstViewportBoxes());
      restoreWarning = diffs.length
        ? 'top layout restore: ' + diffs.join(' ')
        : 'top layout restore';
      await quietAll();
    }
  };
  const work = (async () => {
    if (timedOut()) return;
    scrollInstant(0);
    await settleLoadedTop();
    if (timedOut()) return;
    topSnap = firstViewportBoxes();
    await scrollThrough(0);
    if (timedOut()) return;
    await settleTop();
  })();
  const timer = sleep(limit).then(() => {
    abort.stop = true;
    return 'timeout';
  });
  const result = await Promise.race([work.then(() => 'ok'), timer]);
  abort.stop = true;
  scrollInstant(0);
  const timedOutNow = result === 'timeout' || Date.now() - start >= limit;
  if (restoreStarted && !restored && !restoreWarning) {
    const diffs = differingBoxNames(topSnap, firstViewportBoxes());
    restoreWarning = diffs.length ? 'top layout restore: ' + diffs.join(' ') : 'top layout restore';
  }
  return {
    timedOut: timedOutNow,
    incompleteImages: timedOutNow ? pendingImageSrcs() : [],
    restoreWarning,
  };
}

export async function loadPage(page, url) {
  const res = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  if (!res || !res.ok())
    throw new Error(`page-load failure: ${url} (${res ? res.status() : 'no response'})`);
  return page.evaluate(settleDocument);
}
