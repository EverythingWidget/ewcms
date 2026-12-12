// #106: the Placement picker (fields/PlacementPicker.svelte) sets a widget's placement, and the
// Layout tab's Position (Column and Row) shows where the widget is in the preview: after a
// preview reload, also when the Layout tab is opened after the reload from the Content tab.
// The Layout tab's re-measure loop runs only while the tab shows, and stops once the shown row
// stays the same. linkedom has no layout, so the preview is a stand-in document whose widget
// reports its column and flowed row, with frames and style changes driven by the test.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { cleanup, mountInspector } from './helpers/toolbar-mount.mjs';

const PAGE = '/about/';

/** A preview stand-in showing widget `id` at column `col`, flowed to row `row`. */
function preview(id, { col = 1, row = 1 } = {}) {
  const { document } = parseHTML(
    `<!doctype html><html><body><section class="sec"><div class="wgt" data-widget="${id}" style="--fr:${row};--frs:2"></div></section></body></html>`,
  );
  const frames = new Map();
  let next = 1;
  const observers = [];
  class MO {
    constructor(fn) {
      this.fn = fn;
      this.on = false;
    }
    observe() {
      this.on = true;
      observers.push(this);
    }
    disconnect() {
      this.on = false;
    }
  }
  const style = (vars) => ({ getPropertyValue: (k) => vars[k] ?? '' });
  globalThis.MutationObserver = MO;
  let measures = 0;
  const win = {
    MutationObserver: MO,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (fn) => {
      frames.set(next, fn);
      return next++;
    },
    cancelAnimationFrame: (h) => frames.delete(h),
    getComputedStyle: (el) => {
      if (el.hasAttribute?.('data-widget')) measures++;
      return el.hasAttribute?.('data-widget') ? style({ '--c': String(col), '--s': '40', '--r': '1' }) : style({ '--cell': '10' });
    },
  };
  Object.defineProperty(document, 'defaultView', { value: win, configurable: true });
  const el = document.querySelector(`[data-widget="${id}"]`);
  el.getBoundingClientRect = () => ({ height: 20 });
  return {
    document,
    el,
    /** How often the preview widget's computed style was read. */
    measures: () => measures,
    resetMeasures: () => (measures = 0),
    pending: () => frames.size,
    /** Run the frames queued now, once. */
    frame() {
      const now = [...frames.values()];
      frames.clear();
      for (const fn of now) fn();
    },
    /** The preview flowed the widget to another row: its --fr changes. */
    flowTo(r) {
      const old = el.getAttribute('style');
      el.style.setProperty('--fr', String(r));
      for (const o of observers)
        if (o.on) o.fn([{ target: el, attributeName: 'style', oldValue: old }]);
    },
    set col(c) {
      col = c;
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 5));
const settle = async (m) => {
  m.flushSync();
  await tick();
  m.flushSync();
};
const field = (m, name) => m.target.querySelector(`input[aria-label="${name}"]`)?.value;
const tab = async (m, name) => {
  const b = [...m.target.querySelectorAll('[role="tab"], button')].find((x) => x.textContent.trim() === name);
  assert.ok(b, `tab ${name}`);
  b.dispatchEvent(new m.target.ownerDocument.defaultView.Event('click', { bubbles: true }));
  await settle(m);
};
const runFrames = async (p, m, n) => {
  for (let i = 0; i < n; i++) {
    p.frame();
    await tick();
  }
  m.flushSync();
};

test('the Placement picker sets the widget\'s placement', async () => {
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e' });
  m.ui.sections.widgettab = 'layout';
  await settle(m);
  const btn = m.target.querySelector('button.placement-picker');
  assert.ok(btn, 'the Placement picker is in the Layout tab');
  btn.click();
  await settle(m);
  const cells = [...m.target.ownerDocument.querySelectorAll('[role="radio"]')].filter((c) =>
    c.closest('[aria-label="Placement"]'),
  );
  assert.ok(cells.length >= 9, 'the picker opens its grid');
  const want = cells.find((c) => c.getAttribute('aria-checked') !== 'true');
  const label = want.getAttribute('aria-label');
  want.click();
  await settle(m);
  const w = Object.values(m.store.current).flatMap((f) => f?.sections || []).flatMap((s) => s.widgets).find((x) => x.id === 'wdg-ab4e');
  assert.ok(w.place, 'a placement is stored');
  assert.equal(btn.querySelector('.placement-picker__name').textContent.trim(), label);
});

test('after a preview reload the Layout tab shows the right Column and Row', async () => {
  const p = preview('wdg-ab4e', { col: 60, row: 7 });
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e', doc: p.document });
  m.ui.sections.widgettab = 'layout';
  await settle(m);
  assert.equal(field(m, 'Column'), '60');
  assert.equal(field(m, 'Row'), '7');
  // the preview reloads and flows the widget to another place
  p.col = 12;
  p.flowTo(3);
  m.ui.previewVersion++;
  await settle(m);
  assert.equal(field(m, 'Column'), '12');
  assert.equal(field(m, 'Row'), '3');
});

test('a reload while the Content tab shows: switching to Layout shows the right Column and Row, and nothing re-measures while hidden', async () => {
  const p = preview('wdg-ab4e', { col: 60, row: 7 });
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e', doc: p.document });
  m.ui.sections.widgettab = 'content';
  await settle(m);
  assert.equal(p.pending(), 0, 'no frame loop while the Layout tab is hidden');
  p.col = 20;
  p.flowTo(9);
  m.ui.previewVersion++;
  await settle(m);
  assert.equal(p.pending(), 0, 'a reload while hidden starts no frame loop');
  await tab(m, 'Layout');
  assert.equal(field(m, 'Column'), '20');
  assert.equal(field(m, 'Row'), '9');
});

test('the re-measure loop stops once the shown row stays the same', async () => {
  const p = preview('wdg-ab4e', { col: 60, row: 7 });
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e', doc: p.document });
  m.ui.sections.widgettab = 'layout';
  await settle(m);
  assert.equal(p.pending(), 1, 'the loop starts when the Layout tab shows');
  // the rows flow a few frames later
  await runFrames(p, m, 3);
  p.flowTo(4);
  await tick();
  await runFrames(p, m, 40);
  assert.equal(field(m, 'Row'), '4');
  assert.equal(p.pending(), 0, 'the loop stopped before its 90 frames');
});


// #122: the hidden Layout pane does not measure the widget's place on content changes; it reads
// the preview once the Layout tab shows.
const typeText = async (m, values) => {
  const inp = [...m.target.querySelectorAll('input[type="text"]')][1];
  assert.ok(inp, 'a text field on the Content tab');
  for (const v of values) {
    inp.value = v;
    inp.dispatchEvent(new m.target.ownerDocument.defaultView.Event('input', { bubbles: true }));
    await settle(m);
  }
};

test('typing on the Content tab does not measure the preview; the Layout tab then shows the real Column and Row', async () => {
  const p = preview('wdg-ab4e', { col: 60, row: 7 });
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e', doc: p.document });
  m.ui.sections.widgettab = 'content';
  await settle(m);
  p.resetMeasures();
  await typeText(m, ['Email m', 'Email', 'Emai', 'Email me']);
  assert.equal(p.measures(), 0, 'typing while the Layout tab is hidden measures nothing');
  await tab(m, 'Layout');
  assert.ok(p.measures() > 0, 'showing the Layout tab measures the preview');
  assert.equal(field(m, 'Column'), '60');
  assert.equal(field(m, 'Row'), '7');
});

test('a widget moved while the Content tab shows: switching to Layout shows the new Column and Row', async () => {
  const p = preview('wdg-ab4e', { col: 60, row: 7 });
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e', doc: p.document });
  m.ui.sections.widgettab = 'content';
  await settle(m);
  await typeText(m, ['Email m']);
  // the widget moves in the preview while the Layout tab is hidden
  p.col = 25;
  p.flowTo(11);
  await typeText(m, ['Email']);
  await tab(m, 'Layout');
  assert.equal(field(m, 'Column'), '25');
  assert.equal(field(m, 'Row'), '11');
});

after(cleanup);
