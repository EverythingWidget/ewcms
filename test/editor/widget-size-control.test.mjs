import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { addSection, addWidget, setWidget } from '../../src/editor/overlay/layout-ops.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { mountToolbar } from '../helpers/toolbar-mount.mjs';
import { contentGroups } from '../../src/editor/svelte/fields/content-groups.js';

let mount, flushSync, WidgetInspector, createLive, ui;
before(async () => {
  ({ Component: WidgetInspector, mount, flushSync } = await load('widgets/WidgetInspector.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
  window.Element.prototype.getBoundingClientRect = () => ({
    left: 0,
    right: 100,
    top: 0,
    bottom: 20,
    width: 100,
    height: 20,
  });
});
after(cleanup);

const F = 'pages/pag-home.json';
function setup(patch) {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t010', sections: [] } });
  addSection(store, F);
  addWidget(store, F, 0, 'text');
  if (patch) setWidget(store, F, 0, 0, patch);
  const target = document.createElement('div');
  document.body.append(target);
  const widget = () => store.current[F].sections[0].widgets[0];
  const live = createLive(store);
  const id = widget().id;
  ui.form = id + '/layout';
  ui.widget = id;
  const g = contentGroups(store, { editFields: () => [] }, { kind: 'page', file: F }).find(
    (x) => x.id === id,
  );
  mount(WidgetInspector, {
    target,
    props: {
      bare: true,
      g,
      live,
      bridge: { doc: null, focusEdit() {} },
      sourceIds: [],
      onsource: () => {},
      onback: () => {},
    },
  });
  flushSync();
  return { target, widget };
}
const group = (t, label) => t.querySelector(`[role="radiogroup"][aria-label="${label}"]`);
const buttons = (g) => [...(g?.querySelectorAll('button') || [])];
const button = (t, label, text) => buttons(group(t, label)).find((b) => b.textContent.trim() === text);
const checked = (b) => b.getAttribute('aria-checked') === 'true';
const rowsInput = (t) => t.querySelector('input[aria-label="Rows"]');

test('Size: Rows | Aspect ratio; a new widget is Rows with Auto, and the rows number shows only for fixed rows', async () => {
  const { target } = setup();
  assert.deepEqual(buttons(group(target, 'Size')).map((b) => b.textContent.trim()), ['Rows', 'Aspect ratio']);
  assert.ok(checked(button(target, 'Size', 'Rows')));
  assert.deepEqual(buttons(group(target, 'Rows')).map((b) => b.textContent.trim()), ['Auto', 'Rows']);
  assert.ok(checked(button(target, 'Rows', 'Auto')));
  assert.equal(rowsInput(target), null);
});

test('picking Rows stores fixed rows', async () => {
  const { target, widget } = setup();
  button(target, 'Rows', 'Rows').click();
  flushSync();
  assert.equal(widget().size, 'rows');
  assert.ok(widget().layout.base.rows > 0, 'it takes the rows the widget shows');
});

test('a fixed-rows widget has its rows number, and typing a number stores it', async () => {
  const { target, widget } = setup({ size: 'rows', rows: 6 });
  assert.ok(checked(button(target, 'Rows', 'Rows')));
  const input = rowsInput(target);
  assert.ok(input, 'the rows number shows');
  input.value = '9';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.equal(widget().layout.base.rows, 9);
});

test('Aspect ratio stores an aspect size; picking Rows leaves it for fixed rows', async () => {
  const a = setup();
  button(a.target, 'Size', 'Aspect ratio').click();
  flushSync();
  assert.equal(a.widget().size, 'aspect');
  assert.ok(a.widget().aspect);
  const r = setup({ size: 'aspect', aspect: '4:5' });
  button(r.target, 'Size', 'Rows').click();
  flushSync();
  assert.equal(r.widget().size, 'rows');
});

test('Follows is shown for a free widget, with "Free (not linked)" inside it', async () => {
  const { target } = setup();
  const labels = [...target.querySelectorAll('.field__label, label')].map((l) => l.textContent.trim());
  assert.ok(labels.some((l) => l.startsWith('Follows')), 'Follows field');
  const follows = [...target.querySelectorAll('.field')].find((f) =>
    f.querySelector('.field__label, label')?.textContent.trim().startsWith('Follows'),
  );
  assert.match(follows.textContent, /Free \(not linked\)/);
});

function setupList(config = {}, viewport = 'desktop') {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t010', sections: [] } });
  addSection(store, F);
  addWidget(store, F, 0, 'list');
  const widget = () => store.current[F].sections[0].widgets[0];
  if (config) setWidget(store, F, 0, 0, { config: { ...widget().config, ...config } });
  const target = document.createElement('div');
  document.body.append(target);
  const live = createLive(store);
  const id = widget().id;
  ui.form = id + '/layout';
  ui.widget = id;
  ui.viewport = viewport;
  const g = contentGroups(store, { editFields: () => [] }, { kind: 'page', file: F }).find(
    (x) => x.id === id,
  );
  mount(WidgetInspector, {
    target,
    props: {
      bare: true,
      g,
      live,
      bridge: { doc: null, focusEdit() {} },
      sourceIds: [],
      onsource: () => {},
      onback: () => {},
    },
  });
  flushSync();
  return { target, widget, store };
}

const fieldByLabel = (t, label) =>
  [...t.querySelectorAll('.field')].find((f) =>
    f.querySelector('.field__label')?.textContent.trim().startsWith(label),
  );

test('List editor Phone view shows and writes phoneColumns and phoneGap, resets the phone gap, and Desktop view shows and writes columns and gap', () => {
  const desktop = setupList({ columns: '3', gap: 2, phoneColumns: '2', phoneGap: 5 });
  try {
    assert.ok(fieldByLabel(desktop.target, 'Columns'));
    assert.ok(fieldByLabel(desktop.target, 'Space between items'));
    assert.equal(fieldByLabel(desktop.target, 'Phone columns'), undefined);
    assert.equal(fieldByLabel(desktop.target, 'Phone space between items'), undefined);
    const gapInput = fieldByLabel(desktop.target, 'Space between items').querySelector(
      'input[type="number"]',
    );
    gapInput.value = '4';
    gapInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(desktop.widget().config.gap, 4);
    const cols = fieldByLabel(desktop.target, 'Columns').querySelector('[role="combobox"]');
    cols.click();
    flushSync();
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent.trim() === '5',
    );
    option.click();
    flushSync();
    assert.equal(desktop.widget().config.columns, '5');
  } finally {
    desktop.target.remove();
    ui.viewport = 'desktop';
  }

  const phone = setupList({ columns: '3', gap: 2 }, 'phone');
  try {
    assert.ok(fieldByLabel(phone.target, 'Phone columns'));
    const gapField = fieldByLabel(phone.target, 'Phone space between items');
    assert.ok(gapField);
    const gapInput = gapField.querySelector('input[type="number"]');
    assert.equal(gapInput.value, '2');
    gapInput.value = '0';
    gapInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(phone.widget().config.phoneGap, 0);
    const reset = phone.target.querySelector('button[aria-label="Reset phone space between items"]');
    assert.ok(reset);
    reset.click();
    flushSync();
    assert.equal(phone.widget().config.phoneGap, undefined);

    const cols = fieldByLabel(phone.target, 'Phone columns').querySelector('[role="combobox"]');
    assert.ok(cols);
    cols.click();
    flushSync();
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent.trim() === '4',
    );
    assert.ok(option);
    option.click();
    flushSync();
    assert.equal(phone.widget().config.phoneColumns, '4');
  } finally {
    phone.target.remove();
    ui.viewport = 'desktop';
  }
});

test('Full-width line turns the caret’s line into a line that fills the width, and back', async () => {
  const t = await mountToolbar({ path: '/about/', id: 'wdg-ab7l', rich: {} });
  const fit = () => t.q('[aria-label="Full-width line"]');
  assert.equal(fit().getAttribute('aria-pressed'), 'false');
  t.click(fit());
  assert.equal(t.bodyOf()[0].fit, true, 'the line is a full-width line');
  assert.equal(fit().getAttribute('aria-pressed'), 'true');
  t.click(fit());
  assert.notEqual(t.bodyOf()[0].fit, true, 'and the next click puts it back');
  assert.equal(fit().getAttribute('aria-pressed'), 'false');
});
