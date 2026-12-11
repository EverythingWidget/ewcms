// ExplorerSplit: the list + detail explorer window (Sources, and the same pattern for Media).
// Below 640px one pane at a time, the detail sliding in from the right as an opaque card;
// at 640px and above the two panes sit side by side. Behaviour is compiled and mounted
// (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from './helpers/dom.mjs';
import {
  EXPLORER_SPLIT,
  explorerWindowWidth,
  isExplorerNarrow,
} from '../src/editor/svelte/dialogs/explorer-split.js';

let ExplorerSplit, mount, unmount, flushSync;
const observers = [];

before(async () => {
  // the component measures its own window: a fake ResizeObserver reports the width we give it
  globalThis.ResizeObserver = class {
    constructor(cb) {
      this.cb = cb;
    }
    observe(el) {
      observers.push({ cb: this.cb, el });
    }
    disconnect() {}
    unobserve() {}
  };
  ({ Component: ExplorerSplit, mount, unmount, flushSync } = await load('dialogs/ExplorerSplit.svelte'));
});

after(cleanup);

/** Mount without a `narrow` prop; `width` is the window's own width the observer reports. */
function setup({ open = false, width } = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ExplorerSplit, { target, props: { open } });
  flushSync();
  if (width !== undefined) resize(width);
  flushSync();
  const root = target.querySelector('[data-exsplit]');
  const list = target.querySelector('[data-exsplit-pane="list"]');
  const detail = target.querySelector('[data-exsplit-pane="detail"]');
  return { target, root, list, detail, done: () => (unmount(app), target.remove()) };
}

/** The window's own width changes (a 400px phone, a wide screen): the observer reports it. */
function resize(width) {
  for (const o of observers) o.cb([{ contentRect: { width } }], null);
  flushSync();
}

test('the breakpoint is 640: below it one pane, at it and above two', () => {
  assert.equal(EXPLORER_SPLIT, 640);
  assert.equal(isExplorerNarrow(639), true);
  assert.equal(isExplorerNarrow(640), false);
  assert.equal(isExplorerNarrow(1000), false);
  const inner = globalThis.window?.innerWidth;
  if (typeof inner === 'number') {
    assert.equal(explorerWindowWidth(1100), Math.min(1100, inner * 0.92));
  }
});

test('the narrow state follows the window\'s own width as it changes (no hand-set narrow)', () => {
  const s = setup({ open: true, width: 1040 });
  assert.ok(observers.length > 0, 'the split observes its own window');
  assert.ok(observers.every((o) => o.el === s.root), 'it measures the split itself');
  assert.ok(!s.root.className.includes('is-narrow'));
  resize(368); // a 400px phone: the dialog is 92vw = 368px
  assert.ok(s.root.className.includes('is-narrow'));
  assert.equal(!!s.list.inert, true);
  assert.equal(!!s.detail.inert, false);
  resize(639);
  assert.ok(s.root.className.includes('is-narrow'));
  resize(640);
  assert.ok(!s.root.className.includes('is-narrow'));
  s.done();
});

test('below 640 only one pane is shown: the list when closed, the detail when open', () => {
  const closed = setup({ width: 368, open: false });
  assert.ok(closed.root.className.includes('is-narrow'));
  assert.ok(!closed.root.className.includes('is-open'));
  assert.equal(closed.root.hasAttribute('data-narrow'), true);
  assert.equal(closed.root.hasAttribute('data-open'), false);
  assert.equal(!!closed.list.inert, false);
  assert.equal(!!closed.detail.inert, true);
  closed.done();

  const opened = setup({ width: 368, open: true });
  assert.ok(opened.root.className.includes('is-narrow'));
  assert.ok(opened.root.className.includes('is-open'));
  assert.equal(opened.root.hasAttribute('data-open'), true);
  assert.equal(!!opened.list.inert, true);
  assert.equal(!!opened.detail.inert, false);
  opened.done();
});

test('at 640 and above both panes are shown, whether open is set or not', () => {
  for (const open of [false, true]) {
    const s = setup({ width: 1040, open });
    assert.ok(!s.root.className.includes('is-narrow'));
    assert.ok(!s.root.className.includes('is-open'));
    assert.equal(!!s.list.inert, false);
    assert.equal(!!s.detail.inert, false);
    s.done();
  }
});

