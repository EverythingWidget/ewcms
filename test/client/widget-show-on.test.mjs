import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { widgetClass } from '../../src/render/layout/index.js';
import { gridProblems } from '../../src/render/check/check-helpers.js';
import { overlaps } from '../../src/render/layout/overlap.js';
import { flowSections } from '../../src/client/modules/flow-sections.js';

const w = (extra) => ({ id: 'a', type: 'text', layout: { base: { col: 1, span: 60, row: 1, rows: 4 } }, ...extra });
const hides = (widget) => widgetClass(widget).split(' ').filter((c) => c.endsWith('-hidden'));

test('Show on picks which view hides the widget', () => {
  assert.deepEqual(hides(w()), []);
  assert.deepEqual(hides(w({ showOn: 'desktop' })), ['wgt--m-hidden']);
  assert.deepEqual(hides(w({ layout: { base: { col: 1, span: 60, row: 1, rows: 4 }, phone: null } })), ['wgt--m-hidden']);
  assert.deepEqual(hides(w({ showOn: 'phone' })), ['wgt--d-hidden']);
});

test('the check accepts desktop and phone and rejects other Show on values', () => {
  const bad = (showOn) => gridProblems(w({ showOn })).some((p) => p.includes('showOn'));
  assert.equal(bad('desktop'), false);
  assert.equal(bad('phone'), false);
  assert.equal(bad('tablet'), true);
  assert.equal(bad('all'), true);
});

test('a desktop-only and a phone-only widget in the same place do not overlap', () => {
  const area = { base: { col: 1, span: 60, row: 1, rows: 4 }, phone: { col: 1, span: 60, row: 1, rows: 4 } };
  const pair = (a, b) => overlaps([{ id: 'a', type: 'text', layout: area, ...a }, { id: 'b', type: 'text', layout: area, ...b }]);
  assert.ok(pair({}, {}).length > 0);
  assert.deepEqual(pair({ showOn: 'desktop' }, { showOn: 'phone' }), []);
});

function page(cls) {
  const { window, document } = parseHTML(`<!doctype html><html><body>
    <section class="sec" style="--rows:30; --mrows:30">
      <div class="wgt wgt--auto ${cls}" data-widget="gone" style="--c:1;--s:120;--r:1;--mc:1;--ms:60;--mr:1"></div>
      <div class="wgt wgt--auto" data-widget="next" data-link="gone 0" data-mlink="gone 0" style="--c:1;--s:120;--r:1;--mc:1;--ms:60;--mr:1"></div>
    </section></body></html>`);
  for (const el of document.querySelectorAll('[data-widget]')) {
    el.getBoundingClientRect = () => ({ height: 200 });
    el.scrollHeight = el.clientHeight = 0;
  }
  window.getComputedStyle = () => ({ width: '1200px', boxSizing: 'border-box', paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', borderLeftWidth: '0', borderRightWidth: '0', minHeight: 'auto', getPropertyValue: () => '' });
  globalThis.window = window;
  globalThis.getComputedStyle = window.getComputedStyle;
  return document;
}

test('a widget hidden on the shown view takes no rows', () => {
  for (const [cls, phone] of [['wgt--m-hidden', true], ['wgt--d-hidden', false]]) {
    const doc = page(cls);
    flowSections(doc, phone);
    const next = doc.querySelector('[data-widget="next"]');
    assert.equal(Number(next.style.getPropertyValue('--fr')), 1, cls);
  }
});
