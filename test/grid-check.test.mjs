// One grid check for every widget (src/render/validate.js gridProblems): a page's, a
// template's and a details widget's layout, size, aspect, layer, box, place, scale and
// config.enabled are refused alike, so a bad box in a template no longer passes the check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { checkContent, contentWarnings } from '../src/render/validate.js';
import { template } from '../scripts/grid-helper.mjs';

const at = { layout: { base: { col: 1, span: 60, row: 1 } } };
const text = (more = {}) => ({
  id: 'wdg-txt1',
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }],
  ...at,
  ...more,
});
const image = (more = {}) => ({ id: 'wdg-pho1', type: 'image', src: 'a.jpg', ...at, ...more });
const page = (w) => ({
  version: 1,
  kind: 'page',
  id: 'pag-abcd',
  sections: [{ id: 'sec-abcd', widgets: [w] }],
});
const tpl = (w) => template({ name: 'T', clickable: false, widgets: [w] });
const onPage = (w) =>
  checkContent('pages/pag-home.json', page(w)).map((p) => p.replace(/^.*?: /, ''));
const inTemplate = (w) =>
  checkContent('templates/tpl-test.json', tpl(w)).map((p) => p.replace(/^.*?: /, ''));

const BAD = [
  [image({ box: 'stretch' }), '"box" must be fit or fill'],
  [text({ box: 'fill' }), '"box": this widget has no Fit / Fill'],
  [image({ place: 'nowhere' }), /^"place" must be one of /],
  [image({ scale: true }), '"scale" (Shrink to fit) was removed: delete "scale" from this widget'],
  [text({ scale: 'yes' }), '"scale" (Shrink to fit) was removed: delete "scale" from this widget'],
  [text({ size: 'tall' }), /^"size" must be /],
  [text({ size: 'aspect' }), '"aspect" must be a ratio like "4:5"'],
  [text({ layer: 1.5 }), '"layer" must be a whole number'],
  [text({ config: { enabled: 'no' } }), '"config.enabled" must be true or false'],
];

test('a page widget and a template widget get the same place problems', () => {
  for (const [w, want] of BAD) {
    const page = onPage(w);
    const t = inTemplate(w);
    const has = (list) => list.some((p) => (want instanceof RegExp ? want.test(p) : p === want));
    assert.ok(has(page), `page ${JSON.stringify(w)}: ${page.join(' | ')}`);
    assert.ok(has(t), `template ${JSON.stringify(w)}: ${t.join(' | ')}`);
  }
  // the good ones pass in both
  for (const w of [image({ box: 'fill', place: 'center' }), text({ layer: 2 })]) {
    assert.deepEqual(onPage(w), []);
    assert.deepEqual(inTemplate(w), []);
  }
});

test('the details widget uses the same check', () => {
  const dw = (more) => ({
    id: 'wdg-dets',
    type: 'details',
    config: { template: 'tpl-pmor' },
    ...at,
    ...more,
  });
  assert.deepEqual(inTemplate(dw({})), []);
  assert.ok(inTemplate(dw({ size: 'aspect' })).includes('"aspect" must be a ratio like "4:5"'));
  assert.ok(inTemplate(dw({ layer: 'top' })).includes('"layer" must be a whole number'));
});

// Widgets on the same cells (src/render/layout/overlap.js): a warning, never a problem.
const box = (id, base, more = {}) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }],
  size: 'rows',
  layout: { base: { rows: 4, ...base } },
  ...more,
});
const overlapCheck = (widgets) => {
  const doc = { version: 1, kind: 'page', id: 'pag-abcd', sections: [{ id: 'sec-abcd', widgets }] };
  const problems = checkContent('pages/pag-home.json', doc);
  return { problems, overlaps: contentWarnings().filter((w) => w.includes(' overlap on the ')) };
};

test('overlap: two widgets on the same cells warn once, naming the section and both ids', () => {
  const { problems, overlaps } = overlapCheck([
    box('wdg-logo', { col: 1, span: 40, row: 1 }),
    box('wdg-cta1', { col: 1, span: 60, row: 1 }),
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(overlaps, [
    'section 1: widgets "wdg-logo" and "wdg-cta1" overlap on the desktop grid (rows 1–4, columns 1–40): move one, or link one under the other',
  ]);
});

test('overlap: an auto widget counts as its first row only', () => {
  const auto = { size: undefined, layout: { base: { col: 1, span: 60, row: 1 } } };
  // the stored row under an auto widget's first row: may be a real overlap, but not a certain one
  assert.deepEqual(
    overlapCheck([box('wdg-head', {}, auto), box('wdg-txt2', { col: 1, span: 60, row: 2 })])
      .overlaps,
    [],
  );
  assert.equal(
    overlapCheck([box('wdg-head', {}, auto), box('wdg-txt2', { col: 30, span: 60, row: 1 })])
      .overlaps[0],
    'section 1: widgets "wdg-head" and "wdg-txt2" overlap on the desktop grid (row 1, columns 30–60): move one, or link one under the other',
  );
});

test('overlap: a clean page, widgets flush under each other or with a gap: no warning', () => {
  const link = (to, gap) => ({ col: 1, span: 60, link: { to, gap } });
  for (const widgets of [
    [box('wdg-left', { col: 1, span: 60, row: 1 }), box('wdg-rite', { col: 61, span: 60, row: 1 })],
    [box('wdg-top1', { col: 1, span: 60, row: 1 }), box('wdg-low1', { col: 1, span: 60, row: 5 })],
    [box('wdg-top1', { col: 1, span: 60, row: 1 }), box('wdg-low1', link('wdg-top1', 0))],
    [box('wdg-top1', { col: 1, span: 60, row: 1 }), box('wdg-low1', link('wdg-top1', 3))],
  ])
    assert.deepEqual(overlapCheck(widgets), { problems: [], overlaps: [] });
});

test('overlap: a follower with a negative gap over its leader: no warning', () => {
  const { problems, overlaps } = overlapCheck([
    box('wdg-pho1', { col: 1, span: 60, row: 1 }),
    box('wdg-cap1', { col: 1, span: 60, link: { to: 'wdg-pho1', gap: -2 } }),
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(overlaps, []);
});

test('overlap: a widget switched off or hidden on phones: no warning', () => {
  const at = { col: 1, span: 60, row: 1 };
  const phone = { col: 1, span: 60, row: 1, rows: 4 };
  assert.deepEqual(
    overlapCheck([box('wdg-one1', at), box('wdg-two2', at, { config: { enabled: false } })]),
    { problems: [], overlaps: [] },
  );
  // hidden on phones: where its desktop area halved would sit, nothing is compared
  const hidden = { layout: { base: { ...at, rows: 4 }, phone: null } };
  const own = { layout: { base: { col: 61, span: 60, row: 1, rows: 4 }, phone } };
  assert.deepEqual(overlapCheck([box('wdg-one1', {}, hidden), box('wdg-two2', {}, own)]), {
    problems: [],
    overlaps: [],
  });
});

test('overlap: two widgets with their own phone areas warn on the phone grid', () => {
  const own = (col, row) => ({
    layout: { base: { col, span: 60, row: 1, rows: 4 }, phone: { col: 1, span: 30, row, rows: 4 } },
  });
  const { problems, overlaps } = overlapCheck([
    box('wdg-logo', {}, own(1, 1)),
    box('wdg-cta1', {}, own(61, 3)),
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(overlaps, [
    'section 1: widgets "wdg-logo" and "wdg-cta1" overlap on the phone grid (rows 3–4, columns 1–30): move one, or link one under the other',
  ]);
  // a widget without a phone area stacks by its measured height: not compared on the phone
  const stacked = box('wdg-txt3', { col: 61, span: 60, row: 1 });
  assert.deepEqual(overlapCheck([box('wdg-logo', {}, own(1, 1)), stacked]).overlaps, []);
});

test('overlap: the test sites and the default site have none', async () => {
  const { readContentDir } = await import('../src/cli/content.mjs');
  const root = (p) => fileURLToPath(new URL(p, import.meta.url));
  for (const site of [
    '../default-site',
    './fixtures/site-a',
    './fixtures/site-b',
    './fixtures/agent-guide',
  ])
    for (const [file, data] of Object.entries(readContentDir(root(site)))) {
      checkContent(file, data);
      assert.deepEqual(
        contentWarnings().filter((w) => w.includes(' overlap on the ')),
        [],
        `${site} ${file}`,
      );
    }
});
