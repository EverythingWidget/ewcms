// The widget toolbar: its buttons and order, collapsing by the preview width, its menus, drags.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { widgetBox } from '../src/editor/toolbar-place.svelte.js';
import { previewDoc } from './helpers/toolbar-preview.mjs';

test('the toolbar stays mounted while a widget is dragged', () => {
  // shown hides it with a class (is-hidden), it is not removed
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').dragging, true);
});

test("a press on a widget's body hides the toolbar in place; a resize keeps it", () => {
  assert.equal(widgetBox(previewDoc({ hold: 'move' }), 'wdg-a').moving, true);
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').moving, false);
});

// #132: in a narrow (phone) frame the widget toolbar wraps to two rows instead of a "…" popup.
import { mountToolbar, cleanup } from './helpers/toolbar-mount.mjs';

after(cleanup);

const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

/** The preview of the Text wdg-ab7l, in a frame `frameWidth` wide with a 2px border. */
function frameDoc(frameWidth) {
  const doc = previewDoc({ widget: rect(0, 200, 300, 100) });
  const frame = doc.defaultView.frameElement;
  frame.getBoundingClientRect = () => rect(100, 50, frameWidth, 600);
  frame.clientLeft = 2;
  frame.clientTop = 2;
  frame.clientWidth = frameWidth - 4;
  frame.clientHeight = 596;
  const find = doc.querySelector;
  doc.querySelector = (sel) => find(sel.replace('wdg-ab7l', 'wdg-a'));
  return doc;
}

const name = (el) => el.getAttribute('aria-label') || el.textContent.trim();
const isReadout = (el) => el.tagName === 'SPAN' && /\d×/.test(el.textContent);
const controls = (el) =>
  [...el.querySelectorAll('button, span')]
    .filter((e) => e.tagName === 'BUTTON' || isReadout(e))
    .map(name);
/** The bar's rows: its child groups that hold controls (the popup is left out). */
const rowsOf = (bar) =>
  [...bar.children].filter((c) => c.tagName === 'DIV' && c.querySelector('button'));

async function editingToolbar(frameWidth) {
  const t = await mountToolbar({
    path: '/about/',
    id: 'wdg-ab7l',
    rich: {},
    doc: frameDoc(frameWidth),
  });
  return { t, bar: t.q('[role=toolbar]') };
}

test('#132 a narrow (phone) frame: every control of the edited Text is in the bar, with no overflow popup', async () => {
  const { t, bar } = await editingToolbar(390);
  const names = controls(bar);
  for (const want of [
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
  ])
    assert.ok(names.includes(want), `${want} is in the bar: ${names.join(', ')}`);
  assert.ok(!names.includes('More'), 'no "…" button');
  assert.equal(t.q('[aria-label="More"]'), null);
});

test('#132 a narrow (phone) frame: row 2 holds + Property, auto height, the size readout and info', async () => {
  const { bar } = await editingToolbar(390);
  const rows = rowsOf(bar);
  assert.equal(rows.length, 2);
  assert.deepEqual(controls(rows[0]), [
    'Style: Paragraph',
    'Full-width line',
    'Bulleted list',
    'Numbered list',
    'Bold',
    'Italic',
    'Link',
  ]);
  assert.deepEqual(controls(rows[1]), [
    'Property',
    'Auto height',
    'About Size',
    '60×auto · 5×3',
    'About the grid',
  ]);
});
