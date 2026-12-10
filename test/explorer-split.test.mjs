// ExplorerSplit: the list + detail explorer window (Sources, and the same pattern for Media).
// Below 640px one pane at a time, the detail sliding in from the right as an opaque card;
// at 640px and above the two panes sit side by side. Behaviour is compiled and mounted
// (linkedom). A guard stops a hand-written copy of the overlay / translateX / left-edge shadow.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, document, load } from './helpers/dom.mjs';
import {
  EXPLORER_SPLIT,
  explorerWindowWidth,
  isExplorerNarrow,
} from '../src/editor/lib/explorer-split.js';

const read = (f) => readFileSync(f, 'utf8');
const SRC = 'src/editor/svelte/';
const splitSrc = read(SRC + 'ExplorerSplit.svelte');
const sourcesSrc = read(SRC + 'SourcesModal.svelte');
const style = splitSrc.slice(splitSrc.indexOf('<style'));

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
  ({ Component: ExplorerSplit, mount, unmount, flushSync } = await load('ExplorerSplit.svelte'));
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

test('Media uses ExplorerSplit, like Sources (its images | the selected image)', () => {
  const media = read(SRC + 'MediaModal.svelte');
  assert.match(media, /import ExplorerSplit from '\.\/ExplorerSplit\.svelte'/);
  assert.match(media, /<ExplorerSplit[\s\S]*bind:narrow[\s\S]*open=\{detailOpen\}/);
  assert.match(media, /\{#snippet listPane\(\)\}[\s\S]*<nav class="media-modal__list"/);
  assert.match(media, /\{#snippet detailPane\(\)\}[\s\S]*<section class="media-modal__detail"/);
  // the dialog itself is one column: the two columns live in ExplorerSplit only
  const dialog = media.slice(media.indexOf('dialog.media-modal {'));
  assert.doesNotMatch(dialog.slice(0, dialog.indexOf('}')), /grid-template-columns/);
  assert.doesNotMatch(media, /border-right/);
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

test('Sources: back goes list ← detail ← files; a narrow row has a chevron', () => {
  assert.match(sourcesSrc, /import ExplorerSplit from '\.\/ExplorerSplit\.svelte'/);
  assert.match(sourcesSrc, /<ExplorerSplit bind:narrow open=\{detailOpen\}>/);
  assert.match(sourcesSrc, /back="Back to Sources"/);
  assert.match(sourcesSrc, /onback=\{\(\) => goTo\(''\)\}/);
  assert.match(sourcesSrc, /back="Back to Sources"/);
  assert.match(sourcesSrc, /onback=\{closeDetail\}/);
  assert.match(sourcesSrc, /go=\{narrow\}/);
  assert.match(sourcesSrc, /onclick=\{\(\) => openItem\(i\)\}/);
  // entering a file shows the list; a tap (or Add, or opening on a field) opens the detail
  assert.match(sourcesSrc, /detailOpen = false/);
  assert.match(sourcesSrc, /function closeDetail/);
  assert.match(sourcesSrc, /function openItem/);
  assert.match(sourcesSrc, /takeSourcesReveal/);
  // crumbs: no root "sources" crumb (the title says it); inside, the source's editor name → list
  assert.doesNotMatch(sourcesSrc, /label: 'sources'/);
  assert.match(sourcesSrc, /label: editorName\(file\), onclick: closeDetail/);
  // the files view is still the full window, not the split
  assert.match(sourcesSrc, /\{#if !file\}[\s\S]*sources-modal__files-wrap[\s\S]*<ExplorerSplit/);
});

test('the slide uses tokens, no fade, and respects prefers-reduced-motion', () => {
  assert.match(style, /transform: translateX\(100%\)/);
  assert.match(style, /\.is-open \.explorer-split__detail \{\s*transform: translateX\(0\)/);
  assert.match(style, /transition: transform var\(--dur-base\) var\(--ease-out\)/);
  assert.match(style, /box-shadow: -12px 0 32px var\(--c-scrim\)/);
  assert.match(style, /background: var\(--c-card\)/);
  assert.match(style, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*transition: none/);
  assert.doesNotMatch(style, /\bopacity\s*:/);
  assert.doesNotMatch(style, /#[0-9a-fA-F]{3,8}\b/);
});

test('no other file hand-writes the one-pane slide, or a copy of .explorer-split', () => {
  const pattern =
    /translateX\([^)]+\)[\s\S]{0,500}box-shadow:\s*-12px 0 32px var\(--c-scrim\)|box-shadow:\s*-12px 0 32px var\(--c-scrim\)[\s\S]{0,500}translateX\(/;
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(join(dir, e.name))
        : /\.(svelte|js|scss)$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
    );
  const copies = [];
  for (const f of walk('src')) {
    if (f.endsWith('ExplorerSplit.svelte') || f.endsWith('explorer-split.js')) continue;
    const s = read(f);
    if (pattern.test(s) || /(?:^|\n)\s*\.explorer-split/.test(s)) copies.push(f);
  }
  assert.deepEqual(copies, [], `hand-written copy of ExplorerSplit: ${copies.join(', ')}`);
  assert.doesNotMatch(sourcesSrc, /translateX/);
  assert.doesNotMatch(sourcesSrc, /c-scrim/);
});
