import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDGET_TABS,
  autoPatch,
  boxLabels,
  layoutParts,
  sizePatch,
  widgetTabOf,
} from '../src/editor/widget-layout.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { placementOf } from '../src/render/layout/place.js';
import { hasFitWidth } from '../src/render/layout/type.js';

test('the widget pop-up: Content | Layout, the open tab read from the open form path (#174)', () => {
  assert.deepEqual(
    WIDGET_TABS.map(([t]) => t),
    ['content', 'layout'],
  );
  assert.equal(widgetTabOf(''), 'content');
  assert.equal(widgetTabOf(undefined), 'content');
  assert.equal(widgetTabOf('wdg-ab7l/layout'), 'layout');
  assert.equal(widgetTabOf('wdg-ab7l/layout/width'), 'layout', 'a field after the tab');
  assert.equal(widgetTabOf('wdg-ab7l/motion'), 'content'); // unknown
  assert.equal(widgetTabOf('sec-ud3l/layout'), 'content', "another form's tab");
  // both tabs in one cell: the taller one's height
});

test('each type: what its Layout tab shows (its definition)', () => {
  const want = {
    text: ['size', 'position', 'link', 'placement', 'layer'],
    button: ['size', 'position', 'link', 'options', 'box', 'placement', 'layer'],
    image: ['size', 'position', 'link', 'box', 'placement', 'layer'],
    hero: ['size', 'position', 'link', 'layer'],
    form: ['size', 'position', 'link', 'layer'],
    map: ['size', 'position', 'link', 'layer'],
    video: ['size', 'position', 'link', 'layer'],
    embed: ['size', 'position', 'link', 'layer'],
    list: ['size', 'position', 'link', 'options', 'layer'],
  };
  assert.deepEqual(Object.keys(WIDGET_TYPES).sort(), Object.keys(want).sort());
  for (const [type, parts] of Object.entries(want))
    assert.deepEqual(layoutParts(type), parts, type);
  // read from the definition, not the type's name
  assert.deepEqual(layoutParts({ type: 'mine', size: false }), ['position', 'link', 'layer']);
  assert.equal(hasFitWidth({ fitWidth: true }), true);
  assert.equal(hasFitWidth('text'), true);
  assert.equal(hasFitWidth('button'), false);
});

test('Content box labels; one patch for each home of a setting', () => {
  assert.deepEqual(
    boxLabels(placementOf('image')).map(([v, l]) => [v, l]),
    [
      ['fit', 'Contain'],
      ['fill', 'Cover'],
    ],
  );
  assert.deepEqual(
    boxLabels(placementOf('button')).map(([v, l]) => [v, l]),
    [
      ['fit', 'Fit'],
      ['fill', 'Fill'],
    ],
  );
  assert.deepEqual(autoPatch(true, 9), sizePatch('auto', { rows: 9 }));
  assert.deepEqual(autoPatch(false, 9), { size: 'rows', aspect: undefined, rows: 9 });
  // the toolbar's shortcuts write through the same functions
});

// #134: the Layout tab's Position has a Width field (the widget's span), and a typed Column or
// Row that the clamp snaps back shows a short hint under that field (#57). Mounted in linkedom
// with a preview stand-in, as in placement-106.
import { after } from 'node:test';
import { parseHTML } from 'linkedom';
import { cleanup, mountInspector } from './helpers/toolbar-mount.mjs';

const PAGE = '/about/';
const ID = 'wdg-ab4e';

/** A preview stand-in showing widget ID at column `col`, span `span`, row 1. */
function preview({ col = 60, span = 12 } = {}) {
  const { document } = parseHTML(
    `<!doctype html><html><body><section class="sec"><div class="wgt" data-widget="${ID}" style="--fr:1;--frs:2"></div></section></body></html>`,
  );
  class MO {
    observe() {}
    disconnect() {}
  }
  const style = (vars) => ({ getPropertyValue: (k) => vars[k] ?? '' });
  globalThis.MutationObserver = MO;
  const win = {
    MutationObserver: MO,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    getComputedStyle: (el) =>
      el.hasAttribute?.('data-widget')
        ? style({ '--c': String(col), '--s': String(span), '--r': '1' })
        : style({ '--cell': '10' }),
  };
  Object.defineProperty(document, 'defaultView', { value: win, configurable: true });
  document.querySelector(`[data-widget="${ID}"]`).getBoundingClientRect = () => ({ height: 20 });
  return { document, state: { col, span } };
}

const tick = () => new Promise((r) => setTimeout(r, 5));
const settle = async (m) => {
  m.flushSync();
  await tick();
  m.flushSync();
};
const input = (m, name) => m.target.querySelector(`input[aria-label="${name}"]`);
const field = (m, name) => input(m, name)?.value;
/** The Layout tab, with the preview stand-in kept in step with what the content stores. */
async function layoutTab(p) {
  const m = await mountInspector({ path: PAGE, id: ID, doc: p.document });
  m.ui.form = ID + '/layout';
  await settle(m);
  return m;
}
async function typeRaw(m, name, value) {
  const el = input(m, name);
  assert.ok(el, `the ${name} field`);
  el.value = String(value);
  el.dispatchEvent(new m.target.ownerDocument.defaultView.Event('input', { bubbles: true }));
  el.dispatchEvent(new m.target.ownerDocument.defaultView.Event('change', { bubbles: true }));
  await settle(m);
}
const widgetOf = (m) =>
  Object.values(m.store.current)
    .flatMap((f) => f?.sections || [])
    .flatMap((s) => s.widgets)
    .find((x) => x.id === ID);
/** Text shown under the field `name` (its half of the Position row), without the field itself. */
const under = (m, name) => {
  const el = input(m, name);
  const half = el.closest('.fields > *');
  return half.textContent.replace(el.closest('label, .field')?.textContent ?? '', '').trim();
};
const hints = (m) =>
  [...m.target.querySelectorAll('[aria-live="polite"]')]
    .filter((h) => !h.closest('[inert]')).map((h) => h.textContent.trim()).filter(Boolean);

test('the Width field shows the widget\'s current width', async () => {
  const m = await layoutTab(preview({ col: 60, span: 12 }));
  assert.equal(field(m, 'Width'), '12');
  await typeIn(m, 'Width', 30);
  assert.equal(widgetOf(m).layout.base.span, 30, 'typing a Width stores it');
});

test('typing a Column that is too large clamps it and shows "Too wide to start at N" under Column only', async () => {
  const m = await layoutTab(preview({ col: 60, span: 12 }));
  await typeIn(m, 'Column', 115);
  assert.equal(widgetOf(m).layout.base.col, 109, 'clamped to the last column that fits (120 - 12 + 1)');
  assert.deepEqual(hints(m), ['Too wide to start at 115']);
  assert.ok(under(m, 'Column').includes('Too wide to start at 115'), 'under Column');
  assert.ok(!under(m, 'Row').includes('Too wide'), 'not under Row');
});

test('a valid Column clears the snap-back hint', async () => {
  const m = await layoutTab(preview({ col: 60, span: 12 }));
  await typeIn(m, 'Column', 115);
  assert.equal(hints(m).length, 1);
  await typeIn(m, 'Column', 50);
  assert.equal(widgetOf(m).layout.base.col, 50);
  assert.deepEqual(hints(m), []);
});

// linkedom does not finish Svelte's outro, so a hint closing with the grow transition stays in
// the DOM; with reduced motion the grow takes 0 and a closed hint leaves at once, as in a browser
globalThis.matchMedia = (q) => ({ matches: /prefers-reduced-motion/.test(q) });
const tick0 = () => new Promise((r) => setTimeout(r, 0));
async function typeIn(m, name, value) {
  await typeRaw(m, name, value);
  await tick0();
  m.flushSync();
}

after(cleanup);
