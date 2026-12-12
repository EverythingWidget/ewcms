// #104: one rows engine. flowSections (src/client/modules/flow-sections.js) is what the page's
// rows module runs on the live page and what the editor runs on its hidden copy of the preview, so
// both views' rows come out of the same function. linkedom has no layout: the measures (widths and
// heights) are given, the engine's rules are the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { flowSections } from '../src/client/modules/flow-sections.js';
import { COLS, MCOLS } from '../src/render/layout/grid.js';

// a page: section "main" (a leader, a follower 2 rows below it, a fixed-rows widget), and a
// hidden section with rows left over from before it was hidden
function page({ heights, width = 1200 }) {
  const { window, document } = parseHTML(`<!doctype html><html><body>
    <section class="sec" id="main" style="--rows:30; --mrows:40">
      <div class="wgt wgt--auto" data-widget="lead" style="--c:1;--s:80;--r:1;--mc:1;--ms:${MCOLS};--mr:1"></div>
      <div class="wgt wgt--auto" data-widget="next" data-link="lead 2" data-mlink="lead 1" style="--c:1;--s:80;--r:5;--mc:1;--ms:${MCOLS};--mr:5"></div>
      <div class="wgt" data-widget="fixed" style="--c:90;--s:30;--r:1;--rs:6;--mc:1;--ms:${MCOLS};--mr:30;--mrs:4"></div>
    </section>
    <section class="sec" id="off" hidden style="--frows:9"><div class="wgt" data-widget="old" style="--fr:3;--frs:2"></div></section>
  </body></html>`);
  for (const el of document.querySelectorAll('[data-widget]'))
    {
    el.getBoundingClientRect = () => ({ height: heights[el.dataset.widget] ?? 0 });
    el.scrollHeight = el.clientHeight = 0; // nothing spills out of its box
  }
  window.getComputedStyle = () => ({
    width: `${width}px`,
    boxSizing: 'border-box',
    paddingLeft: '0',
    paddingRight: '0',
    paddingTop: '0',
    paddingBottom: '0',
    borderLeftWidth: '0',
    borderRightWidth: '0',
    minHeight: 'auto',
    overflowY: 'visible',
    getPropertyValue: () => '',
  });
  return document;
}
const at = (doc, id) => {
  const s = doc.querySelector(`[data-widget="${id}"]`).style;
  return [s.getPropertyValue('--fr'), s.getPropertyValue('--frs')].map(Number);
};

test('desktop: auto widgets take the rows their content measures, a linked one sits below its leader by its gap', () => {
  const cell = 1200 / COLS;
  const doc = page({ heights: { lead: cell * 9 - 1, next: cell * 3 - 1, fixed: 500 } });
  flowSections(doc, false);
  assert.deepEqual(at(doc, 'lead'), [1, 9]);
  assert.deepEqual(at(doc, 'next'), [1 + 9 + 2, 3]); // below row 9, gap 2
  assert.deepEqual(at(doc, 'fixed'), [1, 6], 'fixed rows keep their rows');
  assert.ok(Number(doc.getElementById('main').style.getPropertyValue('--frows')) >= 14, 'the section is as tall as its rows');
});

test('phone: the phone grid and the phone link are read, so the same page flows differently', () => {
  const cell = 1200 / MCOLS;
  const doc = page({ heights: { lead: cell * 4 - 1, next: cell * 2 - 1, fixed: 10 } });
  flowSections(doc, true);
  assert.deepEqual(at(doc, 'lead'), [1, 4]);
  assert.deepEqual(at(doc, 'next'), [1 + 4 + 1, 2], 'gap 1 on the phone link');
  assert.deepEqual(at(doc, 'fixed'), [30, 4]);
});

test('a hidden section loses the rows it had; the visible one is flowed', () => {
  const doc = page({ heights: { lead: 50, next: 50, fixed: 50 } });
  assert.equal(flowSections(doc, false), true, 'something moved');
  const off = doc.getElementById('off');
  assert.equal(off.style.getPropertyValue('--frows'), '');
  assert.equal(off.firstElementChild.style.getPropertyValue('--fr'), '');
});

test('text spilling out of a fixed-rows widget makes its section reach down to it, the widget keeps its rows', () => {
  const doc = page({ heights: { lead: 50, next: 50, fixed: 60 } });
  const fixed = doc.querySelector('[data-widget="fixed"]');
  fixed.scrollHeight = 800; // 80 rows of 10px of text in a 60px box
  flowSections(doc, false);
  assert.deepEqual(at(doc, 'fixed'), [1, 6]);
  assert.equal(Number(doc.getElementById('main').style.getPropertyValue('--frows')), 80);
});
