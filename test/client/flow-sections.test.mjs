import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { flowSections } from '../../src/client/modules/flow-sections.js';
import { COLS, MCOLS, cellOf } from '../../src/render/layout/grid.js';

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
    el.scrollHeight = el.clientHeight = 0;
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
  assert.deepEqual(at(doc, 'next'), [1 + 9 + 2, 3]);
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
  fixed.scrollHeight = 800;
  flowSections(doc, false);
  assert.deepEqual(at(doc, 'fixed'), [1, 6]);
  assert.equal(Number(doc.getElementById('main').style.getPropertyValue('--frows')), 80);
});

function customPage({ min, spill = 0, textRows = 6 }) {
  const { window, document } = parseHTML(`<!doctype html><html><body>
    <section class="sec" id="custom" style="--rows:${min}; --mrows:${min}; --minrows:${min}; --mminrows:${min}">
      <div class="wgt" data-widget="text" style="--c:1;--s:60;--r:1;--rs:${textRows};--mc:1;--ms:${MCOLS};--mr:1;--mrs:${textRows}"></div>
    </section>
    <section class="sec" id="next" style="--rows:5; --mrows:5"></section>
  </body></html>`);
  const cell = 1200 / COLS;
  for (const el of document.querySelectorAll('[data-widget]')) {
    el.getBoundingClientRect = () => ({ height: textRows * cell });
    Object.defineProperty(el, 'clientHeight', { value: textRows * cell, configurable: true });
    el.scrollHeight = (spill || textRows) * cell;
  }
  window.getComputedStyle = () => ({
    width: '1200px',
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
const frows = (doc, id) => Number(doc.getElementById(id).style.getPropertyValue('--frows'));

test('#126 Custom section with 10 rows whose Rows widget text needs 15 rows: at least 15 rows tall', () => {
  const doc = customPage({ min: 10, spill: 15 });
  flowSections(doc, false);
  assert.deepEqual(at(doc, 'text'), [1, 6], 'the widget keeps its rows');
  assert.ok(frows(doc, 'custom') >= 15, `section reaches down to the text (${frows(doc, 'custom')})`);
});

test('#126 Custom section with 30 rows and small content: still 30 rows, the widget at the top', () => {
  const doc = customPage({ min: 30 });
  flowSections(doc, false);
  assert.equal(frows(doc, 'custom'), 30);
  assert.equal(at(doc, 'text')[0], 1, 'placed from the top');
});

test('#126 a widget in a Custom section resized past the section bottom is kept, and the section grows', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { placeWidget } = await import('../../src/editor/overlay/layout-ops.js');
  const F = 'pages/pag-home.json';
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      meta: { title: 'H', description: 'x' },
      sections: [
        {
          id: 'sec-a',
          height: 'custom',
          rows: { min: 10 },
          widgets: [
            { id: 'wdg-a', type: 'text', size: 'rows', layout: { base: { col: 1, span: 60, row: 1, rows: 4 } } },
          ],
        },
      ],
    },
  });
  placeWidget(store, F, 0, 0, { col: 1, span: 60, row: 1, rows: 16 });
  const s = store.current[F].sections[0];
  assert.equal(s.widgets[0].layout.base.rows, 16, 'the widget keeps the 16 rows it was resized to');
  const { sectionVars } = await import('../../src/render/layout/index.js');
  const min = Number(/--minrows:(\d+)/.exec(sectionVars(s))?.[1] ?? 0);
  const doc = customPage({ min: Math.max(min, 10), textRows: 16 });
  flowSections(doc, false);
  assert.ok(frows(doc, 'custom') >= 16, `the section grows to the widget (${frows(doc, 'custom')})`);
});

test('#126 the Height picker names Custom "At least a number of rows"', async () => {
  const { load, loadModule, cleanup, document } = await import('../helpers/dom.mjs');
  const { createStore } = await import('../../src/editor/store.js');
  const F = 'pages/pag-home.json';
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      meta: { title: 'H', description: 'x' },
      sections: [{ id: 'sec-a', height: 'custom', rows: { min: 10 }, widgets: [] }],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, unmount, flushSync } = await load('sections/SectionPopup.svelte');
  const { setForm } = await loadModule('state/ui.svelte.js');
  setForm('sec-a/layout');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      live,
      bridge: null,
      file: F,
      id: 'sec-a',
      popup: { place: () => ({ left: 0, top: 0 }), drag: () => {} },
      onclose: () => {},
    },
  });
  flushSync();
  const dialog = document.body.querySelector('[role="dialog"]');
  const names = [...dialog.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
  unmount(app);
  target.remove();
  await cleanup();
  assert.ok(names.includes('At least a number of rows'), names.join(' | '));
  assert.ok(names.includes('At least the full screen'), 'beside the other minimums');
});

function sizedPage({ slideW, cardW, gridW, secW, long = false }) {
  const { window, document } = parseHTML(`<!doctype html><html><body>
    <section class="sec" id="page" style="--rows:10; --mrows:10">
      <div class="wgt wgt--auto" data-widget="page-w" style="--c:1;--s:24;--r:1;--mc:1;--ms:${MCOLS};--mr:1"></div>
    </section>
    <div class="list__items list__items--grid">
      <div class="li li--template sec sec--item" id="grid">
        <div class="wgt wgt--auto" data-widget="grid-w" style="--c:1;--s:24;--r:1;--mc:1;--ms:${MCOLS};--mr:1"></div>
      </div>
    </div>
    <div class="car__slide" id="slide">
      <div class="li li--template sec sec--item" id="card">
        <div class="wgt wgt--auto" data-widget="card-w" style="--c:1;--s:24;--r:1;--mc:1;--ms:${MCOLS};--mr:1"></div>
      </div>
    </div>
  </body></html>`);
  const widths = new Map([
    [document.getElementById('page'), secW],
    [document.getElementById('grid'), gridW],
    [document.getElementById('slide'), slideW],
    [document.getElementById('card'), cardW],
  ]);
  for (const el of document.querySelectorAll('[data-widget]')) {
    el.getBoundingClientRect = () => ({ height: 40 });
    el.scrollHeight = long ? 4000 : 0;
    el.clientHeight = 0;
  }
  if (long) document.getElementById('card').scrollWidth = 4000;
  window.getComputedStyle = (el) => ({
    width: `${widths.get(el) ?? 0}px`,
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
const cellPx = (doc, id) => doc.getElementById(id).style.getPropertyValue('--cell');

test('desktop: a carousel card gets --cell from its slide when the card and slide widths differ; long content does not change it', () => {
  const doc = sizedPage({ slideW: 800, cardW: 500, gridW: 400, secW: 1200, long: true });
  flowSections(doc, false);
  assert.equal(cellPx(doc, 'card'), `${cellOf(800, COLS)}px`);
  assert.notEqual(cellPx(doc, 'card'), `${cellOf(500, COLS)}px`);
  assert.equal(cellPx(doc, 'grid'), `${cellOf(400, COLS)}px`);
  assert.equal(cellPx(doc, 'page'), `${cellOf(1200, COLS)}px`);
});

test('phone: a carousel card gets --cell from its slide when the card and slide widths differ; long content does not change it', () => {
  const doc = sizedPage({ slideW: 360, cardW: 200, gridW: 180, secW: 390, long: true });
  flowSections(doc, true);
  assert.equal(cellPx(doc, 'card'), `${cellOf(360, MCOLS)}px`);
  assert.notEqual(cellPx(doc, 'card'), `${cellOf(200, MCOLS)}px`);
  assert.equal(cellPx(doc, 'grid'), `${cellOf(180, MCOLS)}px`);
  assert.equal(cellPx(doc, 'page'), `${cellOf(390, MCOLS)}px`);
});
