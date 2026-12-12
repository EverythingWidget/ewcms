// The overlay's one draw loop idles (step A of the preview performance work): on a stand-in page
// (linkedom) an idle preview runs no frame once it has settled; a pointer move, a scroll, a
// content change or a running animation wakes it; the editor's own writes (the preview's boxes,
// the overlay's layer) never do, and without arrange clicks neither does a script's motion on an
// element no box is on (an endless drift).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { parseHTML } = await import('linkedom');
globalThis.window ??= globalThis; // the bridge's hook for the site (window.__siteEditor)
globalThis.CSS ??= { escape: (s) => String(s) }; // (widgetEl's selectors)
const { createOverlay } = await import('../src/editor/overlay.js');
const { createBridge } = await import('../src/editor/preview-runtime.js');

const FRAME = 16; // ms a frame takes on the stand-in clock
const tick = () => new Promise((r) => queueMicrotask(r)); // mutation records delivered (in a microtask, by linkedom)

/**
 * A stand-in preview: a page (one section, two widgets), the editor's bridge connected to it
 * (its style and two boxes, drawn by drawBoxes in the overlay's frame, as main.js wires them),
 * the window's frames queued and run by `run`, a clock that only moves with them. An element's
 * box: 100 x 20 at y 40, moved by its own and its parents' `translate` (the motion a script
 * writes). `p.picked` / `p.hovered`: what the boxes are on.
 */
async function preview({ mode = 'arrange' } = {}) {
  const w = parseHTML(
    `<html><head></head><body>
      <section class="sec" data-sec="s1"><div class="wgt" data-widget="a"><p>Hello</p></div>
      <div class="wgt" data-widget="b"><span class="drift">~</span></div></section>
    </body></html>`,
  );
  const doc = w.document;
  const win = w.window;
  const shift = (el) => {
    let y = 0;
    for (let n = el; n?.style; n = n.parentElement)
      y += parseFloat(n.style.translate?.split(' ')[1]) || 0;
    return y;
  };
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    const top = 40 + shift(this);
    return { left: 10, top, width: 100, height: 20, right: 110, bottom: top + 20, x: 10, y: top };
  };
  let clock = 1000;
  let queued = [];
  let id = 0;
  Object.assign(win, {
    innerWidth: 1200,
    innerHeight: 800,
    scrollX: 0,
    scrollY: 0,
    requestAnimationFrame: (f) => (queued.push(f), ++id),
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({
      overflow: 'visible',
      animationIterationCount: '1',
      gridTemplateColumns: '',
      gridTemplateRows: '',
      getPropertyValue: () => '',
    }),
    ResizeObserver: class {
      observe() {}
    },
  });
  const ui = {
    widget: null,
    multi: [],
    peek: null,
    hot: null,
    section: null,
    selSection: null,
    mod: false,
    link: null,
  };
  const p = { win, doc, ui, picked: null, hovered: null };
  const realNow = performance.now;
  const ownNow = () => clock;
  performance.now = ownNow;
  let overlay = null;
  const bridge = createBridge({
    store: { current: {} },
    labelFor: () => '',
    picked: () => p.picked && { el: p.picked, kind: 'anim' },
    hovered: () => p.hovered,
    clicks: () => mode,
    wake: () => overlay?.wake(),
  });
  globalThis.window.__siteEditor.connect(
    {
      setAnimations() {},
      freeze() {},
      hooks: { beforeMount: new Set(), afterMount: new Set() },
      resolve: () => null,
    },
    win,
  );
  overlay = createOverlay({
    ui,
    clicks: () => mode,
    widgetOf: () => null,
    draw: () => bridge.drawBoxes(),
    boxed: (node) => bridge.boxed(node),
    afterFrame: () => bridge.framed(),
  });
  overlay.attach(win);
  // linkedom: a shadow root's nodes never connected; the overlay's frame runs while its host is
  const layer = doc.getElementById('__ed-layout').shadowRoot.querySelector('.layer');
  Object.defineProperty(layer, 'isConnected', { get: () => true });
  overlay.kick(); // the first frame (attach asked for it before the stand-in could run it)
  /** The frames the page asks for, run as the browser would, for `ms` of clock: how many ran. */
  p.run = async (ms) => {
    let n = 0;
    for (const end = clock + ms; clock < end;) {
      await tick();
      clock += FRAME;
      const fs = queued;
      queued = [];
      for (const f of fs) (n++, f(clock));
    }
    await tick();
    return n;
  };
  // only if it is still this test's own clock (a late test must not undo another test's)
  p.restore = () => {
    if (performance.now === ownNow) performance.now = realNow;
  };
  p.queued = () => queued.length;
  p.overlay = overlay;
  p.bridge = bridge;
  p.box = () => doc.querySelector('.__ed-box--sel').style.transform;
  return p;
}

test('an idle preview runs no frame once it has settled (Edit and browse, a box shown)', async () => {
  for (const mode of ['arrange', 'visitor']) {
    const p = await preview({ mode });
    try {
      p.picked = p.doc.querySelector('.drift');
      p.hovered = p.doc.querySelector('p');
      const settling = await p.run(1000);
      assert.ok(settling > 0 && settling < 60, `${mode}: it settles (${settling} frames)`);
      assert.equal(p.queued(), 0, `${mode}: no frame asked for`);
      assert.equal(await p.run(2000), 0, `${mode}: 0 frames in 2s idle`);
    } finally {
      p.restore();
    }
  }
});

test('a widget selected: the overlay and the widget toolbar (bridge.onFrame) idle together', async () => {
  const p = await preview();
  try {
    p.ui.widget = 'a';
    p.overlay.refresh();
    let ticks = 0;
    const off = p.bridge.onFrame(() => ticks++); // as WidgetToolbar.svelte follows its widget
    const settling = await p.run(1000);
    assert.ok(settling > 0 && settling < 60, `it settles (${settling} frames)`);
    assert.ok(ticks > 0, 'the toolbar placed in its frames');
    assert.equal(
      p.doc.getElementById('__ed-layout').shadowRoot.querySelector('.sel').hidden,
      false,
    );
    ticks = 0;
    assert.equal(await p.run(2000), 0, '0 frames in 2s idle, a widget selected');
    assert.equal(ticks, 0, 'the toolbar idles too');
    p.win.dispatchEvent(new p.win.Event('scroll'));
    assert.ok((await p.run(1000)) > 1 && ticks > 1, 'a scroll moves both');
    ticks = 0;
    assert.equal(await p.run(1000), 0);
    off();
    p.overlay.kick();
    await p.run(1000);
    assert.equal(ticks, 0, 'unsubscribed: no more calls');
  } finally {
    p.restore();
  }
});

test('a pointer move, a scroll, a resize, a key, a content change and an animation wake it', async () => {
  const p = await preview();
  try {
    await p.run(1000);
    const wakes = {
      pointerdown: () => p.doc.dispatchEvent(new p.win.Event('pointerdown')),
      pointerup: () => p.doc.dispatchEvent(new p.win.Event('pointerup')),
      pointermove: () => p.doc.dispatchEvent(new p.win.Event('pointermove')),
      scroll: () => p.win.dispatchEvent(new p.win.Event('scroll')),
      resize: () => p.win.dispatchEvent(new p.win.Event('resize')),
      keydown: () =>
        p.doc.dispatchEvent(Object.assign(new p.win.Event('keydown'), { key: 'Shift' })),
      text: () => (p.doc.querySelector('p').textContent = 'Hello there'),
      child: () => p.doc.querySelector('.sec').append(p.doc.createElement('div')),
      style: () => (p.doc.querySelector('[data-widget="a"]').style.translate = '0 8px'),
      'the panel (kick)': () => p.overlay.kick(),
    };
    for (const [what, wake] of Object.entries(wakes)) {
      wake();
      const n = await p.run(1000);
      assert.ok(n > 1, `${what} wakes it (${n} frames)`);
      assert.equal(await p.run(1000), 0, `then it idles again (${what})`);
    }
    // a running transition: the loop runs until it ends, however long, then idles
    const a = p.doc.querySelector('[data-widget="a"]');
    a.dispatchEvent(new p.win.Event('transitionrun', { bubbles: true }));
    assert.equal(await p.run(1500), Math.round(1500 / FRAME), 'every frame while it runs');
    a.dispatchEvent(new p.win.Event('transitionend', { bubbles: true }));
    await p.run(1000);
    assert.equal(await p.run(1000), 0, 'it ended: idle');
  } finally {
    p.restore();
  }
});

test("the editor's own writes never wake it: the preview's boxes, its style, the overlay's layer", async () => {
  const p = await preview({ mode: 'visitor' });
  try {
    await p.run(1000);
    const own = {
      'a box moved': () => (p.doc.querySelector('.__ed-box--hover').style.width = '50px'),
      'a box shown': () => p.doc.querySelector('.__ed-box--hover').classList.add('is-on'),
      "a box's label": () => (p.doc.querySelector('.__ed-box--hover span').textContent = 'text'),
      'a box added': () => {
        const b = p.doc.createElement('div');
        b.className = '__ed-box';
        p.doc.documentElement.append(b);
      },
      'its style': () => p.doc.getElementById('__ed-style').append('.x{}'),
      "the layer's host": () => p.doc.getElementById('__ed-layout').setAttribute('data-x', '1'),
      "a box's fade": () =>
        p.doc
          .querySelector('.__ed-box--sel')
          .dispatchEvent(new p.win.Event('transitionrun', { bubbles: true })),
    };
    for (const [what, write] of Object.entries(own)) {
      write();
      assert.equal(await p.run(500), 0, `${what}: no frame`);
    }
  } finally {
    p.restore();
  }
});

test('browse: a drift on an element no box is on is not followed; a content change is', async () => {
  const p = await preview({ mode: 'visitor' });
  try {
    await p.run(1000);
    const drift = p.doc.querySelector('.drift');
    // a script's endless motion elsewhere: a style written every frame, never followed
    let n = 0;
    for (let i = 0; i < 60; i++) {
      drift.style.translate = `0 ${i}px`;
      n += await p.run(FRAME);
    }
    assert.equal(n, 0, 'an unrelated drift runs no frame');
    // a content change is followed whatever it is on
    drift.textContent = '≈';
    assert.ok((await p.run(1000)) >= 1, 'a content change wakes it');
  } finally {
    p.restore();
  }
});

// #124: typing in a Text re-measures the selection but doesn't redraw links, unless the typing
// changes the section's size (an Auto Text growing moves what is below).
test('typing in a Text leaves the links alone; a grown section, a scroll or a pointer move redraws them', async () => {
  const p = await preview();
  try {
    const sec = p.doc.querySelector('.sec');
    const a = p.doc.querySelector('[data-widget="a"]');
    const b = p.doc.querySelector('[data-widget="b"]');
    b.dataset.link = 'a 10';
    const text = a.querySelector('p');
    text.setAttribute('contenteditable', 'plaintext-only');
    p.ui.widget = 'a';
    p.overlay.refresh();
    await p.run(1000);
    const links = () => p.doc.getElementById('__ed-layout').shadowRoot.querySelector('.links');
    const lines = () => links().querySelectorAll('path').length;
    assert.equal(lines(), 2, 'the link line and its hit area are drawn');
    const line = () => links().querySelector('path').getAttribute('d');
    // b moves with no event of its own: only a redraw of the links would show it
    const typed = async (s) => {
      text.textContent = s;
      text.dispatchEvent(new p.win.Event('input', { bubbles: true }));
      await tick();
      await p.run(1000);
    };
    b.style.translate = '0 30px';
    await tick();
    await p.run(1000);
    const was = line();
    await typed('Hello!');
    assert.equal(line(), was, 'typing: the link is not redrawn');
    b.style.translate = '0 60px';
    await tick();
    await p.run(1000);
    p.win.dispatchEvent(new p.win.Event('scroll'));
    await p.run(1000);
    assert.notEqual(line(), was, 'a scroll redraws the links');
    // the section grows while typing (an Auto Text): links follow
    const drawn = line();
    const rect = sec.getBoundingClientRect;
    sec.getBoundingClientRect = function () {
      return { ...rect.call(this), height: 20 + this.textContent.length };
    };
    b.style.translate = '0 90px';
    await typed('Hello! more');
    assert.notEqual(line(), drawn, 'a section grown by typing redraws');
  } finally {
    p.restore();
  }
});

test('a Text with Auto height that grows while typing: the selection box grows with it', async () => {
  const p = await preview();
  try {
    const a = p.doc.querySelector('[data-widget="a"]');
    const text = a.querySelector('p');
    text.setAttribute('contenteditable', 'plaintext-only');
    const rect = a.getBoundingClientRect;
    a.getBoundingClientRect = function () {
      const r = rect.call(this);
      const h = 20 + 10 * this.textContent.length;
      return { ...r, height: h, bottom: r.top + h };
    };
    p.ui.widget = 'a';
    p.overlay.refresh();
    await p.run(1000);
    const sel = () => p.doc.getElementById('__ed-layout').shadowRoot.querySelector('.sel');
    const before = sel().style.height;
    text.textContent = 'Hello there, a longer text';
    text.dispatchEvent(new p.win.Event('input', { bubbles: true }));
    await tick();
    await p.run(1000);
    assert.notEqual(sel().style.height, before, 'the selection box followed the grown Text');
    assert.equal(parseFloat(sel().style.height) > parseFloat(before), true);
  } finally {
    p.restore();
  }
});
