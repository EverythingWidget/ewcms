import { isRootFile } from '../src/render/files.js';
import { flat, lay, warnings } from '../scripts/test-layout.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadContent } from '../src/cli/content.mjs';
import { editorRender } from './helpers/editor-render.mjs';
import { save } from '../src/editor/server/local-data-layer.mjs';
import * as render from '../src/render/render.js';
import { buildRoutes } from '../src/render/routes.js';
import { editable, setEditable } from '../src/render/helpers.js';
import { previewSections } from '../src/render/preview-sections.js';
import { checkContent } from '../src/render/validate.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import {
  phoneRowsOf,
  newWidget,
  newSection,
  renderSections,
  rowsOf,
  settledAreas,
} from '../src/render/layout/index.js';
import { idsOf, isId, newId } from '../src/render/layout/ids.js';
import { createStore } from '../src/editor/store.js';
import {
  addWidget,
  addSection,
  duplicateWidgets,
  duplicateSection,
  layerWidget,
  moveWidget,

  moveSection,
  placeWidget,
  removeWidgets,
  removeSections,
  setSection,
  toggleSection,
} from '../src/editor/layout-ops.js';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const content = loadContent(SITE_A);
const { routes } = buildRoutes(content);
const ctxOf = (route) => ({ ...content, route, routes, curtains: {} });
const page = routes.find((r) => r.path === '/about/');
const item = routes.find((r) => r.album);
const F = 'pages/pag-test.json';

/** A section of widgets (given as [type, fields] or widgets), with fixed ids. */
let n = 0;
const id = (kind) => `${kind}-t${String(++n).padStart(3, '0')}`;
const widget = (type, more = {}) => lay({ id: id('wdg'), type, ...more });
// a Text widget's body: one paragraph line
const lines = (t) => [{ style: 'paragraph', text: [{ t }] }];
const section = (widgets, more = {}) => ({ id: id('sec'), widgets, ...more });

/** Console warnings while fn runs. */

test('ids: s-/b- with 4+ letters or digits, new ones never taken', () => {
  assert.ok(isId('sec-k3x9', 'sec'));
  assert.ok(isId('wdg-7qpa', 'wdg'));
  assert.ok(!isId('sec-k3x9', 'wdg'));
  assert.ok(!isId('sec-K3', 'sec'));
  const taken = new Set();
  for (let i = 0; i < 300; i++) assert.ok(isId(newId('wdg', taken), 'wdg'));
  assert.equal(taken.size, 300);
  const list = [section([widget('text'), widget('image')])];
  assert.equal(idsOf(list).size, 3);
});

test('registry: every widget type has a label, an icon and renders its defaults', () => {
  for (const [type, t] of Object.entries(WIDGET_TYPES)) {
    assert.equal(t.type, type);
    assert.ok(t.label && t.icon, type);
    const route = t.item ? item : page;
    const ids = new Set();
    const widget = newWidget(type, ids);
    const list = [newSection(ids, [widget])];
    const out = renderSections(ctxOf(route), route, F, list);
    // an empty Map / Video / Embed is left out of the published page (skipPublic)
    if (typeof t.skipPublic === 'function' && t.skipPublic(widget)) {
      assert.doesNotMatch(out, new RegExp(`wgt--${type}`), type);
    } else {
      const size = widget.size === 'aspect' ? 'aspect' : widget.size === 'rows' ? 'rows' : 'auto';
      assert.match(out, new RegExp(`<div class="wgt wgt--${type} wgt--${size}"`), type);
    }
    assert.deepEqual(
      checkContent(F, { version: 1, kind: 'page', id: 'pag-t006', sections: list }),
      [],
      type,
    );
  }
});

test("a widget whose source or item is cleared (the editor's ✕) still renders, and validates", () => {
  for (const [type, t] of Object.entries(WIDGET_TYPES)) {
    const route = t.item ? item : page;
    const ids = new Set();
    const widget = newWidget(type, ids);
    for (const c of t.config || []) if (c.type === 'source') delete widget.config?.[c.key];
    for (const f of t.settings || []) if (f.type === 'source') delete widget[f.key];
    delete widget.item;
    const list = [newSection(ids, [widget])];
    assert.doesNotThrow(() => renderSections(ctxOf(route), route, F, list), type);
    assert.deepEqual(
      checkContent(F, { version: 1, kind: 'page', id: 'pag-t007', sections: list }),
      [],
      type,
    );
  }
});

test('a list widget without a source: no link, no items (not a default list)', () => {
  for (const type of ['list']) {
    const ids = new Set();
    const widget = newWidget(type, ids);
    delete widget.source; // None
    const out = renderSections(ctxOf(page), page, F, [newSection(ids, [widget])]);
    assert.doesNotMatch(out, /class="btn|<img/, type);
  }
});

test("the public page: a leader names itself (data-lead), so its followers' links resolve", () => {
  const ids = new Set();
  const text = { ...newWidget('text', ids), id: 'wdg-ld01' };
  const button = {
    ...newWidget('button', ids),
    id: 'wdg-ld02',
    layout: { base: { col: 1, span: 12, link: { to: 'wdg-ld01', gap: 2 } } },
  };
  const free = { ...newWidget('button', ids), id: 'wdg-ld03' };
  const out = renderSections(ctxOf(page), page, F, [newSection(ids, [text, button, free])]);
  assert.match(out, /class="wgt wgt--text[^"]*" data-lead="wdg-ld01"/);
  assert.match(out, /data-link="wdg-ld01 2"/);
  // every widget another follows (data-link, or data-mlink: the phone's default stack) names
  // itself, and only those
  const followed = new Set([...out.matchAll(/data-m?link="(wdg-\w+) /g)].map((m) => m[1]));
  const named = new Set([...out.matchAll(/data-lead="(wdg-\w+)"/g)].map((m) => m[1]));
  assert.deepEqual([...named].sort(), [...followed].sort());
  // the editor's preview: data-widget names every widget, no data-lead
  setEditable(true);
  try {
    const ed = renderSections(ctxOf(page), page, F, [newSection(ids, [text, button])]);
    assert.doesNotMatch(ed, /data-lead=/);
    assert.match(ed, /data-widget="wdg-ld01"/);
  } finally {
    setEditable(false);
  }
});

test('render: sections are grids, widgets carry their area; off is left out (the editor: hidden)', () => {
  const list = [
    section([
      widget('text', {
        body: lines('One'),
        layout: { base: { col: 3, span: 10, row: 2, rows: 4 } },
        layer: 2,
      }),
    ]),
    section([widget('text', { body: lines('Two'), config: { enabled: false } })], {
      name: 'Our People',
      height: 'full',
      width: 'full',
    }),
    section([widget('text', { body: lines('Three') })], { enabled: false }),
  ];
  const out = renderSections(ctxOf(page), page, F, list);
  // rows: down to the lowest widget; the phone grid's rows: its widgets stacked full width
  // no space above or below (no --pt / --pb): the rows between sections are the space
  assert.match(out, /<section class="sec" style="--rows:5;--mrows:3">/);
  // its desktop top halved, rounded up: the gap above it (row 2) stays one on the phone (F49)
  assert.match(
    out,
    /<div class="wgt wgt--text wgt--auto" style="--c:3;--s:10;--r:2;--rs:4;--z:2;--mc:1;--ms:60;--mr:2;--mrs:2">/,
  );
  // a name: its anchor (id); a height preset: its min-height class
  assert.match(out, /<section id="our-people" class="sec sec--h-full sec--full"/);
  // a widget that is off (config.enabled false): not on the public page, as a section that is off
  assert.doesNotMatch(out, /Two/);
  assert.doesNotMatch(out, / hidden>/);
  // a section that is off: not on the public page; in the editor's preview rendered hidden
  assert.doesNotMatch(out, /Three/);
  setEditable(true);
  const ed = renderSections(ctxOf(page), page, F, list);
  setEditable(false);
  // the editor keeps the widget that is off, hidden (no pos: full width)
  assert.match(ed, /style="--c:1;--s:120;--r:1;--rs:1;--mc:1;--ms:60;--mr:1;--mrs:1" hidden>[\s\S]*Two/);
  assert.match(ed, /data-sec="[^"]+" style="--rows:1;--mrows:1" hidden>[\s\S]*Three/);
  assert.ok(ed.indexOf('One') < ed.indexOf('Two') && ed.indexOf('Two') < ed.indexOf('Three'));
  // a phone area of its own: on the 60-column phone grid
  const phone = [section([widget('text', { phone: { col: 1, span: 24, row: 1, rows: 2 } })])];
  assert.match(
    renderSections(ctxOf(page), page, F, phone),
    /class="sec"[\s\S]*;--mc:1;--ms:24;--mr:1;--mrs:1"/,
  );
  // links and fit text on the element
  const linked = [
    section([
      widget('text', { id: 'wdg-lead' }),
      widget('text', {
        id: 'wdg-foll',
        link: { to: 'wdg-lead', gap: -3 },
      }),
    ]),
  ];
  const lo = renderSections(ctxOf(page), page, F, linked);
  assert.match(
    lo,
    /class="wgt wgt--text wgt--auto"[^>]*" data-link="wdg-lead -3" data-mlink="wdg-lead -2"/,
  );
  // a widget can't run past column 120
  const wide = [
    section([widget('text', { layout: { base: { col: 116, span: 10, row: 1, rows: 1 } } })]),
  ];
  assert.match(renderSections(ctxOf(page), page, F, wide), /--c:116;--s:5;/);
});

test('render: only a Text widget is edited inline (data-edit-inline); the others only show their values', () => {
  const list = [
    section([
      widget('text'),
      widget('button', { label: 'Go', config: { link: { href: '/x' } } }),
      widget('hero', { title: 'Noor', eyebrow: 'Photographer', body: 'Hi' }),
      widget('form', {
        title: 'Write',
        submit: 'Send',
        fields: [{ name: 'email', label: 'Email' }],
      }),
    ]),
  ];
  setEditable(true);
  try {
    const out = renderSections(ctxOf(page), page, F, list);
    const inline = [...out.matchAll(/data-edit="([^"]+)"[^>]*?data-edit-inline/g)].map((m) => m[1]);
    assert.deepEqual(inline, [`${F}#/sections/0/widgets/0/body`]);
    assert.equal(out.match(/data-edit-inline/g).length, 1);
    // the button's label: marked, so the editor patches it as it is typed
    assert.match(
      out,
      new RegExp(
        `<span data-edit="${F.replace(/\//g, '\\/').replace(/\./g, '\\.')}#\\/sections\\/0\\/widgets\\/1\\/label">Go</span>`,
      ),
    );
    for (const key of ['2/title', '2/eyebrow', '2/body', '3/title', '3/submit', '3/fields/0/label'])
      assert.ok(out.includes(`data-edit="${F}#/sections/0/widgets/${key}"`), key);
  } finally {
    setEditable(false);
  }
  // the public page: no markers
  assert.doesNotMatch(renderSections(ctxOf(page), page, F, list), /data-edit/);
});

test('render: editor markers point into the widgets, only when editable', () => {
  const list = [section([widget('image'), widget('text')])];
  assert.doesNotMatch(renderSections(ctxOf(page), page, F, list), /data-edit|data-sec|data-widget/);
  setEditable(true);
  try {
    const out = renderSections(ctxOf(page), page, F, list);
    assert.match(out, new RegExp(`data-sec="${list[0].id}"`));
    assert.match(out, new RegExp(`data-widget="${list[0].widgets[1].id}"`));
    assert.match(
      out,
      /data-edit="pages\/pag-test\.json#\/sections\/0\/widgets\/1\/body" data-edit-type="rich"/,
    );
  } finally {
    setEditable(false);
  }
});

test('render: an unknown type warns and is skipped; a From URL List still renders its item', () => {
  const [out, seen] = warnings(() =>
    renderSections(ctxOf(page), page, F, [
      section([
        widget('nope'),
        widget('text', { body: lines('x') }),
      ]),
    ]),
  );
  assert.match(out, /<p class="ts ts--paragraph" data-line="paragraph">x<\/p>/);
  assert.match(seen.join('\n'), /unknown widget type "nope"/);
  assert.match(render.renderRoute(item, content).body, /class="list/);
});

test('validation: the layout, then each widget against its type', () => {
  const problems = (sections) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t007', sections });
  const ok = (more) => section([widget('text')], more);
  assert.deepEqual(problems([ok()]), []);
  assert.deepEqual(problems([3]), ['section 1 must be an object']);
  assert.deepEqual(problems([{ id: 'sec-aaaa' }]), ['section 1: "widgets" must be a list']);
  assert.deepEqual(problems([{ id: 'x', widgets: [] }]), [
    'section 1: "id" must be a section id like "sec-k3x9": it has no "sec-" prefix',
  ]);
  assert.deepEqual(problems([ok({ height: 'tall', width: 'wide' })]), [
    'section 1: "height" must be one of custom, auto, third, half, full',
    'section 1: "width" must be contained or full',
  ]);
  for (const height of ['third', 'half', 'full'])
    assert.deepEqual(problems([ok({ height })]), [], height);
  assert.deepEqual(problems([ok({ height: 'screen', enabled: 'yes' })]), [
    'section 1: "height" must be one of custom, auto, third, half, full',
    'section 1: "enabled" must be true or false',
  ]);
  const one = (widget) => problems([section([{ id: 'wdg-aaaa', ...widget }])]);
  assert.deepEqual(one({ title: 'x' }), ['section 1, widget 1 needs a "type"']);
  assert.deepEqual(one({ type: 'unknown-type', anything: 1 }), []);
  assert.deepEqual(one({ type: 'text', layout: { base: { col: 116, span: 10, row: 1 } } }), [
    'section 1, widget 1 (Text): "layout.base" must end by column 120 (col 116 + span 10)',
  ]);
  assert.match(
    one({ type: 'text', layout: { base: { col: 0, span: 1, row: 1 } } })[0],
    /layout.base.col/,
  );
  assert.match(one({ type: 'text', layer: 1.5 })[0], /"layer" must be a whole number/);
  assert.match(one({ type: 'text', body: 3 })[0], /\(Text\): "body" must be a list of lines/);
  assert.match(
    one({ type: 'text', body: [{ style: 'huge', text: [{ t: 'x', marks: ['u'] }] }] }).join(),
    /"body\.0\.style" must be one of title[\s\S]*"body\.0\.text\.0\.marks" must/,
  );
  assert.equal(WIDGET_TYPES.about, undefined); // the Bio widget is gone (v0.1.17)
  assert.match(one({ type: 'text', config: { enabled: 1 } })[0], /true or false/);
  const twice = section([widget('text'), widget('text')]);
  twice.widgets[1].id = twice.widgets[0].id;
  assert.deepEqual(problems([twice]), [`the id "${twice.widgets[0].id}" is used twice`]);
});

test('anchors: a named section renders its id; a clash with another id on the page warns', () => {
  const projects = routes.find((r) => r.path === '/projects/');
  const data = structuredClone(content);
  const list = data.pages[projects.id].sections;
  list[0].name = 'Contact wdg-cfrm'; // slug "contact-wdg-cfrm": the form's id below
  list[1].name = 'All work';
  list[0].widgets.push({
    id: 'wdg-cfrm',
    type: 'form',
    title: 'Hi',
    fields: [
      { name: 'email', type: 'email', label: 'Email', required: true },
      { name: 'message', type: 'textarea', label: 'Message', required: true },
    ],
  });
  const [{ body }, seen] = warnings(() => render.renderRoute(projects, data));
  assert.match(body, /<section id="contact-wdg-cfrm" class="sec"/);
  assert.match(body, /<section id="all-work" class="sec"/);
  assert.match(body, /<form class="cform" id="contact-wdg-cfrm"/);
  assert.match(
    seen.join('\n'),
    /\[anchors\] \/projects\/: section "Contact wdg-cfrm" \(#contact-wdg-cfrm\) shares its id/,
  );
  assert.doesNotMatch(seen.join('\n'), /all-work/);
});

test('ops: sections and widgets added, copied, moved, removed; one undo step each', () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t008', sections: [] } });
  const sections = () => store.current[F].sections;
  const types = () => sections().map((s) => s.widgets.map((widget) => widget.type).join('+'));
  addSection(store, F, 'image');
  addSection(store, F, 'text', 0);
  addSection(store, F); // empty
  assert.deepEqual(types(), ['text', 'image', '']);
  assert.ok(
    sections().every((s) => isId(s.id, 'sec') && s.widgets.every((widget) => isId(widget.id, 'wdg'))),
  );
  duplicateSection(store, F, 0);
  assert.deepEqual(types(), ['text', 'text', 'image', '']);
  assert.notEqual(sections()[0].id, sections()[1].id);
  assert.notEqual(sections()[0].widgets[0].id, sections()[1].widgets[0].id);
  moveSection(store, F, 2, 0);
  assert.deepEqual(types(), ['image', 'text', 'text', '']);
  assert.equal(moveSection(store, F, 0, -1), false);
  removeSections(store, F, [sections()[3].id]);
  assert.deepEqual(types(), ['image', 'text', 'text']);

  const w = addWidget(store, F, 0, 'button');
  // an added widget: Rows, 6 rows by 40 columns (a new section's too), below the others
  assert.deepEqual(sections()[0].widgets[0].layout.base, { col: 1, span: 40, row: 1, rows: 6 });
  assert.equal(sections()[0].widgets[0].size, 'rows'); // an image: Rows; text, button: Auto (v0.1.47)
  // below the image, following it (gap 0): no row of its own (#56); Auto: no rows stored
  assert.deepEqual(flat(sections()[0].widgets[1]).pos, { col: 1, span: 40 });
  assert.deepEqual(flat(sections()[0].widgets[1]).link, { to: sections()[0].widgets[0].id, gap: 0 });
  assert.equal(settledAreas(sections()[0].widgets).get(sections()[0].widgets[1].id).row, 7);
  assert.equal(sections()[0].widgets[1].size, undefined); // Auto: the default
  assert.equal(rowsOf(sections()[0]), 7); // an Auto widget: its row (its rows measured on the page)
  assert.equal(sections()[0].rows, undefined); // its rows: down to its lowest widget, not stored
  assert.ok(isId(w.id, 'wdg'));
  duplicateWidgets(store, F, 0, [sections()[0].widgets[1].id]);
  assert.deepEqual(types()[0], 'image+button+button');
  assert.deepEqual(flat(sections()[0].widgets[2]).pos, { col: 3, span: 40, row: 9 }); // 2 right, 2 down
  moveWidget(store, F, 0, 2, 0);
  assert.deepEqual(types()[0], 'button+image+button');
  removeWidgets(store, F, 0, [sections()[0].widgets[0].id]);
  assert.deepEqual(types()[0], 'image+button');
  placeWidget(store, F, 0, 1, { col: 13, span: 12, row: 30, rows: 4 }, undefined, { size: 'rows' }); // its height dragged
  assert.deepEqual(flat(sections()[0].widgets[1]).pos, { col: 13, span: 12, row: 30, rows: 4 }); // a Rows widget keeps its rows
  assert.equal(rowsOf(sections()[0]), 33); // a section grows to fit
  placeWidget(store, F, 0, 1, { col: 13, span: 12, row: 40, rows: 4 });
  assert.equal(rowsOf(sections()[0]), 43); // grown in the same step
  layerWidget(store, F, 0, 1, 1);
  assert.equal(sections()[0].widgets[1].layer, 1);
  assert.equal(sections()[0].widgets[1].z, undefined);
  layerWidget(store, F, 0, 1, -1);
  assert.equal(sections()[0].widgets[1].layer, undefined);
  setSection(store, F, 1, { height: 'half', name: 'Our people' });
  assert.deepEqual([sections()[1].height, sections()[1].name], ['half', 'Our people']);
  assert.deepEqual(checkContent(F, store.current[F]), []);
  // the card's eye: hidden (enabled: false), then visible again (the default, left out)
  assert.equal(toggleSection(store, F, 1), true);
  assert.equal(sections()[1].enabled, false);
  assert.equal(toggleSection(store, F, 1), true);
  assert.equal('enabled' in sections()[1], false);
  store.undo(); // eye: shown
  store.undo(); // eye: hidden

  store.undo(); // section settings
  store.undo(); // layer down
  store.undo(); // layer up
  store.undo(); // the second drag
  assert.equal(rowsOf(sections()[0]), 33);
  store.undo(); // the first drag
  assert.deepEqual(flat(sections()[0].widgets[1]).pos, { col: 1, span: 40 }); // under the image again
  assert.equal(rowsOf(sections()[0]), 7); // down to its lowest widget again
  store.undo(); // remove
  assert.deepEqual(types()[0], 'button+image+button');
  store.redo();
  assert.deepEqual(types()[0], 'image+button');

  const root = tempDir('layout-');
  for (const f of ['site.json', 'animations.json', 'pages/pag-boha.json']) {
    fs.mkdirSync(path.dirname(path.join(root, isRootFile(f) ? 'content' : 'content/en', f)), {
      recursive: true,
    });
    fs.copyFileSync(
      path.join(SITE_A, isRootFile(f) ? 'content' : 'content/en', f),
      path.join(root, isRootFile(f) ? 'content' : 'content/en', f),
    );
  }
  fs.mkdirSync(path.join(root, 'content/en/pages/test'));
  fs.writeFileSync(
    path.join(root, 'content/en', F),
    '{ "version": 1, "kind": "page", "id": "pag-xxxx" }',
  );
  assert.equal(save(root, { [F]: store.current[F] }).status, 200);
  const saved = JSON.parse(fs.readFileSync(path.join(root, 'content/en', F), 'utf8'));
  assert.deepEqual(
    saved.sections.map((s) => s.widgets.length),
    [2, 1, 1],
  );
  const bad = { sections: [section([widget('text', { body: 3 })])] };
  assert.equal(save(root, { [F]: bad }).status, 400);
});

test('render endpoint: one section of a page, from the editor copy over the drafts', () => {
  const file = 'pages/pag-lyos.json';
  const data = structuredClone(content.pages.about);
  const [s] = data.sections;
  s.widgets[0].caption = 'Edited caption';
  const r = editorRender(SITE_A, { path: '/about/', file, data, ids: [s.id] });
  assert.equal(r.error, undefined);
  assert.deepEqual(Object.keys(r.html), [s.id]);
  const html = r.html[s.id];
  assert.match(
    html,
    new RegExp(
      `^<section class="sec" data-sec="${s.id}" style="--rows:${rowsOf(s)};--mrows:${phoneRowsOf(s)}">`,
    ),
  );
  assert.match(html, /Edited caption/);
  // the image keeps its picker; its caption is edited in the popup only (no marker)
  assert.match(html, /data-edit="pages\/pag-lyos\.json#\/sections\/0\/widgets\/0\/src"/);
  assert.doesNotMatch(html, /widgets\/0\/caption"/);
  assert.match(html, /<\/section>$/);
  // the item of a [param] page
  const slug = routes.find((r) => r.album);
  const tpl = content.pages[slug.id];
  const out = editorRender(SITE_A, {
    path: slug.path,
    file: slug.template,
    data: tpl,
    ids: [tpl.sections[0].id],
  });
  assert.match(Object.values(out.html)[0], /class="list/);
  // wrong page, bad data, no ids
  assert.ok(editorRender(SITE_A, { path: '/', file, data, ids: [] }).error);
  const bad = { sections: [{ id: 'x', widgets: [] }] };
  assert.ok(editorRender(SITE_A, { path: '/about/', file, data: bad, ids: [] }).error);
  assert.ok(editorRender(SITE_A, { path: '/about/', file }).error);
});

test('add widget: a List and a Text start with no source; removing the main widget leaves the page without one', () => {
  const store = createStore();
  const P = 'pages/pag-gk6t.json';
  const A = 'pages/pag-lyos.json';
  const people = { version: 1, items: [{ id: 'noor', title: 'Noor' }] };
  const page = (id) => ({
    version: 1,
    kind: 'page',
    id,
    sections: [{ id: `sec-${id.slice(3)}`, widgets: [] }],
  });
  store.load({
    'sources/people.json': people,
    'sources/people.schema.json': { version: 1, title: 'title', properties: [] },
    [P]: page('pag-t300'),
    [A]: page('pag-t301'),
  });
  const widget = (file, type) => addWidget(store, file, 0, type);
  // a List starts on None, even on a [param] page (F20); a Text has no default source
  assert.equal(widget(P, 'list').source, undefined);
  assert.equal(widget(A, 'list').source, undefined);
  assert.equal(widget(A, 'text').source, undefined);
  // the main widget removed: "main" goes with it, one undo step
  const main = store.get(P, '/sections/0/widgets/0/id');
  store.set(P, '/main', main);
  removeWidgets(store, P, 0, [main]);
  assert.equal(store.get(P, '/main'), undefined);
  store.undo();
  assert.equal(store.get(P, '/main'), main);
  assert.equal(store.get(P, '/sections/0/widgets/0/id'), main);
});

const MARKERS = /data-edit|data-sec=|data-widget=/;

test('render: a public render after an editor render has no editor markers', () => {
  const before = render.renderRoute(page, content);
  const ed = render.renderRoute(page, content, { editable: true });
  assert.match(ed.body, MARKERS);
  assert.equal(editable, false);
  const after = render.renderRoute(page, content);
  assert.doesNotMatch(after.body, MARKERS);
  assert.equal(after.body, before.body);
});

test('render: a public render after previewSections has no editor markers', () => {
  const before = render.renderRoute(page, content);
  const file = 'pages/pag-lyos.json';
  const [s] = content.pages.about.sections;
  const r = previewSections(content, { path: '/about/', file, data: structuredClone(content.pages.about), ids: [s.id] });
  assert.equal(r.error, undefined);
  assert.match(r.html[s.id], /data-sec=/);
  assert.equal(editable, false);
  const after = render.renderRoute(page, content);
  assert.doesNotMatch(after.body, MARKERS);
  assert.equal(after.body, before.body);
});

test('render: an editor render that throws puts the marker switch back', () => {
  assert.throws(() =>
    render.renderRoute(page, { ...content, get pages() { throw new Error('boom'); } }, { editable: true }),
  );
  assert.equal(editable, false);
  assert.doesNotMatch(render.renderRoute(page, content).body, MARKERS);
});
