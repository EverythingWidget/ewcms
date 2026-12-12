// #103: the Layout tab's Size is Rows | Aspect ratio; under Rows, Auto | Rows, and Rows shows a
// number that sets the widget's fixed rows. The Follows hint sits inside the Follows field, also
// when the widget is free. Shrink to fit is no longer offered in the Layout tab or the toolbar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget, setWidget } from '../src/editor/layout-ops.js';
import { cleanup, document, load, window } from './helpers/dom.mjs';
import { mountToolbar } from './helpers/toolbar-mount.mjs';

let mount, flushSync, WidgetLayout;
before(async () => {
  ({ Component: WidgetLayout, mount, flushSync } = await load('widgets/WidgetLayout.svelte'));
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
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
  const live = { store, get: (f, p) => store.get(f, p), changed: () => false };
  const props = { live, bridge: { doc: null }, file: F, at: 0, j: 0, id: widget().id };
  mount(WidgetLayout, { target, props: { ...props, widget: widget() } });
  return { target, widget };
}
const group = (t, label) => t.querySelector(`[role="radiogroup"][aria-label="${label}"]`);
const buttons = (g) => [...(g?.querySelectorAll('button') || [])];
const button = (t, label, text) => buttons(group(t, label)).find((b) => b.textContent.trim() === text);
const checked = (b) => b.getAttribute('aria-checked') === 'true';
const rowsInput = (t) => t.querySelector('input[aria-label="Rows"]');

test('Size: Rows | Aspect ratio; a new widget is Rows with Auto, and the rows number shows only for fixed rows', () => {
  const { target } = setup();
  assert.deepEqual(buttons(group(target, 'Size')).map((b) => b.textContent.trim()), ['Rows', 'Aspect ratio']);
  assert.ok(checked(button(target, 'Size', 'Rows')));
  assert.deepEqual(buttons(group(target, 'Rows')).map((b) => b.textContent.trim()), ['Auto', 'Rows']);
  assert.ok(checked(button(target, 'Rows', 'Auto')));
  assert.equal(rowsInput(target), null);
});

test('picking Rows stores fixed rows', () => {
  const { target, widget } = setup();
  button(target, 'Rows', 'Rows').click();
  flushSync();
  assert.equal(widget().size, 'rows');
  assert.ok(widget().layout.base.rows > 0, 'it takes the rows the widget shows');
});

test('a fixed-rows widget has its rows number, and typing a number stores it', () => {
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

test('Aspect ratio stores an aspect size; picking Rows leaves it for fixed rows', () => {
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

test('Follows is shown for a free widget, with "Free (not linked)" inside it', () => {
  const { target } = setup();
  const labels = [...target.querySelectorAll('.field__label, label')].map((l) => l.textContent.trim());
  assert.ok(labels.some((l) => l.startsWith('Follows')), 'Follows field');
  const follows = [...target.querySelectorAll('.field')].find((f) =>
    f.querySelector('.field__label, label')?.textContent.trim().startsWith('Follows'),
  );
  assert.match(follows.textContent, /Free \(not linked\)/);
});

test('the Layout tab offers no Shrink to fit', () => {
  const { target } = setup();
  assert.doesNotMatch(target.textContent, /Shrink to fit/);
  assert.equal(target.querySelector('[aria-label="Shrink to fit"]'), null);
});

// #103 (moved from size-toolbar-103.browser): the toolbar of a Text being edited
test('the text toolbar of a Text being edited offers these buttons: Full-width line and Auto height among them', async () => {
  const t = await mountToolbar({ path: '/about/', id: 'wdg-ab7l', rich: {} });
  const labels = [...t.target.querySelectorAll('.widget-toolbar__bar button')].map(
    (b) => b.getAttribute('aria-label') || b.textContent.trim(),
  );
  assert.deepEqual(labels, [
    'Style: Paragraph',
    'Full-width line',
    'Bulleted list',
    'Numbered list',
    'Bold',
    'Italic',
    'Link',
    'Property',
    'Auto height',
    'About Size',
    'About the grid',
  ]);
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
