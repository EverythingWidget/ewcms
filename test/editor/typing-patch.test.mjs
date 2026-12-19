import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { parseHTML } = await import('linkedom');
globalThis.window ??= globalThis;
globalThis.CSS ??= { escape: (s) => String(s) };
const { editorRender } = await import('../helpers/editor-render.mjs');
const { markRendered, patchTexts, syncLayout } = await import('../../src/editor/overlay/layout-sync.js');
const { createStore } = await import('../../src/editor/store.js');
const { createBridge } = await import('../../src/editor/preview/preview-runtime.js');
const { SITE_A } = await import('../fixtures/index.mjs');

const F = 'pages/pag-boha.json';
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const base = JSON.parse(read('test/fixtures/site-a/content/en/pages/pag-boha.json'));

const widgets = () => [
  { id: 'wdg-hero', type: 'hero', title: 'Noor', eyebrow: 'Photographer', body: 'One\nTwo' },
  { id: 'wdg-bttn', type: 'button', label: 'Go', config: { link: { href: '/about/' } } },
  {
    id: 'wdg-form',
    type: 'form',
    title: 'Write',
    body: 'Hi',
    submit: 'Send it',
    fields: [{ name: 'email', label: 'Email', type: 'email' }],
  },
  { id: 'wdg-list', type: 'list', source: { mode: 'all', from: 'people' }, config: { gap: 2 } },
];
const page = (w = widgets()) => ({ ...base, sections: [{ id: 'sec-tst1', widgets: w }] });

function rendered(data) {
  const r = editorRender(SITE_A, { path: '/', file: F, data, ids: ['sec-tst1'] });
  assert.equal(r.error, undefined, r.error);
  return r.html['sec-tst1'];
}

function preview() {
  const { document } = parseHTML(
    `<main data-router-view data-page-file="${F}">${rendered(page())}</main>`,
  );
  const view = document.querySelector('main');
  const store = createStore();
  store.load({ [F]: page() });
  const bridge = createBridge({ store, labelFor: () => '' });
  markRendered(document, store, view);
  let edits = null;
  store.on((e) => (edits = e.edits));
  let layouts = 0;
  const set = (ptr, v) => {
    store.set(F, `/sections/0/widgets/${ptr}`, v, { source: 'panel', key: `text:${ptr}` });
    return patchTexts(view, store, edits, bridge.patchText, { layout: () => layouts++ });
  };
  const stale = () => [...syncLayout(document, store, { structure: true, root: view })];
  return { document, view, store, set, stale, layouts: () => layouts };
}
const widgetHtml = (html, id) =>
  parseHTML(`<main>${html}</main>`).document.querySelector(`[data-widget="${id}"]`).outerHTML;
const norm = (h) =>
  h
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/(--[\w-]+): /g, '$1:')
    .trim();

function typing(j, key, steps) {
  const p = preview();
  for (const v of steps) {
    assert.equal(p.set(`${j}/${key}`, v), true, `${key} = ${JSON.stringify(v)}: patched`);
    assert.deepEqual(p.stale(), [], 'nothing left to render');
    const id = p.store.current[F].sections[0].widgets[j].id;
    assert.equal(
      norm(p.view.querySelector(`[data-widget="${id}"]`).outerHTML),
      norm(widgetHtml(rendered(p.store.current[F]), id)),
      `${key} = ${JSON.stringify(v)}: as rendered`,
    );
  }
  return p;
}

test("the hero's name (words) is patched: its words and its longest word (--hero-word)", () => {
  typing(0, 'title', ['Noor V', 'Noor Visser', 'Noor Visserman-de Jong', 'N']);
});

test('an emptied text is patched where the widget keeps its element (hero, button)', () => {
  typing(0, 'eyebrow', ['Image', '', 'P', 'Images']);
  typing(0, 'body', ['One', '', 'A\nB']);
  typing(0, 'title', ['', 'Eve']);
  typing(1, 'label', ['', 'G', 'Go on']);
  typing(1, 'label', [undefined, 'Go']);
  typing(0, 'eyebrow', [undefined, 'Photographer']);
  typing(0, 'body', [undefined, 'One']);
});

test('a List gap typed is patched (--list-gap, left out at 0), the rows flowed again', () => {
  const p = typing(3, 'config/gap', [3, 0, 1]);
  assert.equal(p.layouts(), 3);
});

test("a Button's Text Wrap/Clip is patched (its declared class, buttonwidget--wrap)", () => {
  const p = typing(1, 'config/textOverflow', ['wrap', undefined, 'wrap', 'clip']);
  assert.equal(p.layouts(), 4);
});

test("what the render shows differently when emptied still renders: a Form's texts", () => {
  for (const key of ['title', 'body', 'submit', 'fields/0/label']) {
    const p = preview();
    assert.equal(p.set(`2/${key}`, 'Typed'), true, key);
    assert.equal(p.set(`2/${key}`, ''), false, `${key} emptied`);
    assert.deepEqual(p.stale(), ['sec-tst1']);
  }
  const html = rendered(
    page(widgets().map((w) => (w.type === 'form' ? { ...w, title: '', submit: '' } : w))),
  );
  assert.doesNotMatch(html, /formwidget__title/);
  assert.match(widgetHtml(html, 'wdg-form'), /cform__text[^>]*>[^<]+</);
});

test('a patched edit leaves nothing for a section pass to render', () => {
  const p = preview();
  assert.equal(p.set('0/title', 'Eve Noor'), true);
  assert.deepEqual(p.stale(), []);
});
