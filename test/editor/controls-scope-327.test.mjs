import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CALLERS = [
  'src/editor/svelte/animations/AnimEditor.svelte',
  'src/editor/svelte/sections/DividerShapePicker.svelte',
  'src/editor/svelte/content/ScrollBackdrop.svelte',
  'src/editor/svelte/content/ContentPanel.svelte',
  'src/editor/svelte/site-settings/SiteSettingsPanel.svelte',
  'src/editor/svelte/shell/App.svelte',
  'src/editor/svelte/fields/Field.svelte',
];

function stubWindow() {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    matchMedia: () => ({ matches: true }),
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
}

function fresh() {
  const target = document.createElement('div');
  document.body.append(target);
  return target;
}

function fire(el, type, extra) {
  const ev = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), extra);
  Object.defineProperty(ev, 'currentTarget', { configurable: true, writable: true, value: null });
  el.dispatchEvent(ev);
  return ev;
}

test('SegmentedControl, Switch, and Hint render variant classes and attributes', async () => {
  const seg = await load('controls/SegmentedControl.svelte');
  const looks = [
    { variant: '', cls: 'segmented-control' },
    { variant: 'icon', cls: 'segmented-control--icon' },
    { variant: 'compact', cls: 'segmented-control--compact' },
    { variant: 'stacked', cls: 'segmented-control--stacked' },
    { variant: 'thumbs', cls: 'segmented-control--thumbs' },
    { variant: 'hset', cls: 'segmented-control__hset' },
  ];
  for (const look of looks) {
    const target = fresh();
    const options =
      look.variant === 'icon' || look.variant === 'hset'
        ? [
            { value: 'a', text: 'Alpha', icon: 'desktop' },
            { value: 'b', text: 'Beta', icon: 'mobile' },
          ]
        : [
            { value: 'a', text: 'Alpha' },
            { value: 'b', text: 'Beta' },
          ];
    seg.mount(seg.Component, {
      target,
      props: { options, value: 'a', label: 'Pick', variant: look.variant },
    });
    seg.flushSync();
    const group = target.firstElementChild;
    assert.ok(group.classList.contains(look.cls), look.variant || 'default');
    if (look.variant && look.variant !== 'hset')
      assert.ok(group.classList.contains(`segmented-control--${look.variant}`), look.variant);
    assert.equal(group.getAttribute('role'), 'radiogroup');
    fire(group.querySelectorAll('button')[1], 'click');
  }

  const sw = await load('controls/Switch.svelte');
  const swTarget = fresh();
  const calls = [];
  sw.mount(sw.Component, {
    target: swTarget,
    props: { label: 'Show it', checked: false, onchange: (v) => calls.push(v) },
  });
  sw.flushSync();
  const input = swTarget.querySelector('input.switch');
  assert.equal(input.getAttribute('role'), 'switch');
  assert.equal(input.getAttribute('aria-label'), 'Show it');
  input.checked = true;
  fire(input, 'change');
  assert.deepEqual(calls, [true]);

  const hint = await load('controls/Hint.svelte');
  for (const [tone, role, cls] of [
    ['default', null, null],
    ['warn', 'status', 'hint--warn'],
    ['error', 'alert', 'hint--error'],
  ]) {
    const target = fresh();
    const children = hint.createRawSnippet(() => ({
      render: () => '<button type="button">Open it</button>',
    }));
    hint.mount(hint.Component, {
      target,
      props: { tone: tone === 'default' ? undefined : tone, flush: true, children },
    });
    hint.flushSync();
    const root = target.firstElementChild;
    assert.ok(root.classList.contains('hint'));
    assert.ok(root.classList.contains('hint--flush'));
    if (cls) assert.ok(root.classList.contains(cls), tone);
    assert.equal(root.getAttribute('role'), role);
    let clicks = 0;
    const button = root.querySelector('button');
    button.addEventListener('click', () => clicks++);
    fire(button, 'click');
    assert.equal(clicks, 1, tone);
  }
});

test('updated callers drop :global overrides of SegmentedControl, Switch, and Hint looks', async () => {
  for (const rel of CALLERS) {
    const src = await readFile(resolve(repo, rel), 'utf8');
    assert.equal(src.includes(':global(.segmented-control'), false, rel);
    assert.equal(src.includes(':global(.switch'), false, rel);
    assert.equal(src.includes('segmented-control__btn'), false, rel);
    assert.equal(src.includes('pane__head .switch'), false, rel);
    assert.equal(src.includes('field__label > .switch'), false, rel);
  }

  const segmented = await readFile(
    resolve(repo, 'src/editor/svelte/controls/SegmentedControl.svelte'),
    'utf8',
  );
  const sw = await readFile(resolve(repo, 'src/editor/svelte/controls/Switch.svelte'), 'utf8');
  const hint = await readFile(resolve(repo, 'src/editor/svelte/controls/Hint.svelte'), 'utf8');
  assert.equal(segmented.includes(':global(.segmented-control'), false);
  assert.match(segmented, /--seg-cols/);
  assert.match(segmented, /--seg-color/);
  assert.equal(sw.includes(':global(.switch'), false);
  assert.match(sw, /--switch-margin-start/);
  assert.equal(hint.includes(':global(:where(.hint))'), false);
  assert.match(hint, /\.hint :global\(button\)/);

  const divider = await readFile(
    resolve(repo, 'src/editor/svelte/sections/DividerShapePicker.svelte'),
    'utf8',
  );
  assert.match(divider, /--seg-cols:\s*4/);
  const backdrop = await readFile(
    resolve(repo, 'src/editor/svelte/content/ScrollBackdrop.svelte'),
    'utf8',
  );
  assert.match(backdrop, /--switch-margin-start:\s*auto/);
  assert.match(backdrop, /--seg-color:\s*var\(--c-text-faint\)/);
  assert.match(backdrop, /--seg-active-color:\s*var\(--c-text-faint\)/);
  const field = await readFile(resolve(repo, 'src/editor/svelte/fields/Field.svelte'), 'utf8');
  assert.match(field, /--switch-margin-start:\s*auto/);
});

test('DividerShapePicker, Field Switch, ScrollBackdrop, and Hint callers still pick and toggle', async () => {
  stubWindow();

  const picks = [];
  const divider = await load('sections/DividerShapePicker.svelte');
  const dividerTarget = fresh();
  divider.mount(divider.Component, {
    target: dividerTarget,
    props: { value: 'wave', onpick: (v) => picks.push(v) },
  });
  divider.flushSync();
  const tiles = dividerTarget.querySelector('.segmented-control--thumbs');
  assert.ok(tiles);
  fire(tiles.querySelectorAll('button')[0], 'click');
  assert.equal(picks.length, 1);

  const field = await load('fields/Field.svelte');
  const fieldTarget = fresh();
  const values = [];
  field.mount(field.Component, {
    target: fieldTarget,
    props: {
      label: 'Show the CTA button',
      type: 'boolean',
      value: false,
      onvalue: (v) => values.push(v),
    },
  });
  field.flushSync();
  const sw = fieldTarget.querySelector('.field__label > input.switch');
  assert.ok(sw);
  sw.checked = true;
  fire(sw, 'change');
  assert.deepEqual(values, [true]);

  const file = 'pages/pag-bd.json';
  const store = createStore();
  store.load({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-bd',
      meta: { title: 'Backdrop', description: 'x' },
      backdrop: { enabled: true, images: ['media/a.jpg'], effect: 'scroll' },
      sections: [],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const backdrop = await load('content/ScrollBackdrop.svelte');
  const backdropTarget = fresh();
  backdrop.mount(backdrop.Component, { target: backdropTarget, props: { live, file } });
  backdrop.flushSync();
  const head = backdropTarget.querySelector('.scroll-backdrop__head');
  assert.ok(head);
  const toggle = head.querySelector('input.switch');
  assert.equal(toggle.checked, true);
  toggle.checked = false;
  fire(toggle, 'change');
  backdrop.flushSync();
  assert.equal(store.current[file].backdrop.enabled, false);
  assert.ok(backdropTarget.querySelector('.scroll-backdrop--off'));
  const effect = backdropTarget.querySelector('.segmented-control');
  assert.ok(effect);
  fire(effect.querySelectorAll('button')[1], 'click');
  backdrop.flushSync();
  assert.equal(store.current[file].backdrop.effect, 'fade');

  const hint = await load('controls/Hint.svelte');
  const panel = await load('content/ContentPanel.svelte');
  assert.ok(hint.Component);
  assert.ok(panel.Component);
  const settings = await readFile(
    resolve(repo, 'src/editor/svelte/site-settings/SiteSettingsPanel.svelte'),
    'utf8',
  );
  assert.match(settings, /ThumbChoice/);
});
