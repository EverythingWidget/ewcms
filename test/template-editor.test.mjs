// List step 8: the template editor (Templates, content/templates/tpl-….json).
import { widgetBox } from '../src/editor/toolbar-place.svelte.js';
import { previewDoc } from './helpers/toolbar-preview.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import fs from 'node:fs';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { renderRoute } from '../src/render/render.js';
import { checkContent } from '../src/render/validate.js';
import { cloneTemplate } from '../src/widgets/list/presets.js';
import {
  templateOfPath,
  templatePreview,
  templatePreviewPath,
  sampleSource,
  previewColumns,
  previewWithColumns,
} from '../src/widgets/list/template-preview.js';
import {
  keepMarks,
  moveStack,
  addAt,
  removeWidget,
  newStackWidget,
  runsOf,
  stackName,
  templateProperties,
} from '../src/editor/lib/item-template.js';
import { entryFor } from '../src/editor/lib/pages.js';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const T = 'templates/tpl-ab12.json';
const card = (more = {}) =>
  template({
    name: 'People card',
    basedOn: 'preset:card',
    clickable: true,
    widgets: onGrid([
      { type: 'image', role: 'image', src: [{ property: 'cover' }] },
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
      {
        type: 'text',
        role: 'facts',
        join: ' · ',
        body: [
          { style: 'label', text: [{ property: 'location' }, { t: ' · ' }, { property: 'title' }] },
        ],
      },
    ]),
    ...more,
  });
const withTemplate = (tpl, id = 'tpl-ab12') => ({
  ...base,
  templates: { ...base.templates, [id]: tpl },
});

test('the preview address: /__template/<id>/ for a template id only', () => {
  assert.equal(templatePreviewPath('tpl-ab12'), '/__template/tpl-ab12/');
  assert.equal(templateOfPath('/__template/tpl-ab12/'), 'tpl-ab12');
  assert.equal(templateOfPath('/__template/about/'), '');
  assert.equal(templateOfPath('/about/'), '');
});

test('the preview: one List of the first item of its source, else a custom sample', () => {
  const name = base.sources.people[0].title || base.sources.people[0].name;
  const from = withTemplate(card({ preview: { from: 'people' } }));
  assert.equal(sampleSource(from, from.templates['tpl-ab12']), 'people');
  const { route, content } = templatePreview(from, 'tpl-ab12');
  assert.equal(route.path, '/__template/tpl-ab12/');
  const { document } = parseHTML(`<body>${renderRoute(route, content, { editable: true }).body}`);
  const items = document.querySelectorAll('.li');
  assert.equal(items.length, 1);
  if (name) assert.match(items[0].textContent, new RegExp(String(name).slice(0, 6)));
  // no source (or one without items): the custom sample
  for (const tpl of [card(), card({ preview: { from: 'nope' } })]) {
    const p = templatePreview(withTemplate(tpl), 'tpl-ab12');
    const html = renderRoute(p.route, p.content, { editable: true }).body;
    assert.match(html, /Sample item/);
  }
  // not a template: none (the dev server's 404)
  assert.equal(templatePreview(base, 'tpl-none'), null);
  assert.equal(templatePreview(base, 'about'), null);
  // the content given isn't changed (the page is the preview's own)
  assert.equal(from.pages.__template, undefined);
  // its columns: the item as wide as in a List of that many (1 when left out)
  assert.equal(previewColumns(card()), 1);
  assert.equal(previewColumns(card({ preview: { columns: 6 } })), 6);
  assert.equal(previewColumns(card({ preview: { columns: 9 } })), 1);
  // 1, the default, is left out; an empty preview too
  assert.deepEqual(previewWithColumns({ from: 'people', columns: 3 }, 4), {
    from: 'people',
    columns: 4,
  });
  assert.deepEqual(previewWithColumns({ from: 'people', columns: 3 }, 1), { from: 'people' });
  assert.equal(previewWithColumns({ columns: 3 }, 1), undefined);
  assert.equal(previewWithColumns(undefined, 1), undefined);
  assert.deepEqual(previewWithColumns(undefined, 2), { columns: 2 });
  for (const n of [1, 6]) {
    const p = templatePreview(
      withTemplate(card({ preview: { from: 'people', columns: n } })),
      'tpl-ab12',
    );
    const html = renderRoute(p.route, p.content, { editable: true }).body;
    assert.match(html, new RegExp(`--list-cols:${n}[;"]`));
    assert.equal(parseHTML(`<body>${html}`).document.querySelectorAll('.li').length, 1);
  }
});

test('"basedOn" names what it was copied from; "from" is no template key', () => {
  assert.match(
    checkContent(T, { ...card(), basedOn: undefined, from: 'preset:card' }).join(),
    /"from" is not a template key/,
  );
  assert.equal(cloneTemplate(base, 'people', 'preset:card').basedOn, 'preset:card');
});

test('"preview.from" (where its sample comes from) and its columns; Duplicate records them', () => {
  assert.deepEqual(checkContent(T, card({ preview: { from: 'people' } })), []);
  assert.match(
    checkContent(T, card({ preview: { from: 3 } })).join(),
    /"preview\.from" must be a source name/,
  );
  assert.deepEqual(cloneTemplate(base, 'people', 'preset:card').preview, { from: 'people' });
  assert.equal(cloneTemplate(base, '', 'preset:panel', { custom: true }).preview, undefined);
  // a copy of a template keeps its preview
  const again = cloneTemplate(
    withTemplate(card({ preview: { from: 'people', columns: 4 } })),
    '',
    'tpl-ab12',
  );
  assert.deepEqual(again.preview, { from: 'people', columns: 4 });
});

test('the stack: add, remove, reorder; every new widget passes the validator', () => {
  const w = card().sections[0].widgets;
  assert.deepEqual(
    moveStack(w, 0, 2).map((x) => x.role),
    ['title', 'facts', 'image'],
  );
  for (const type of ['text', 'image', 'button']) {
    // Add: on the grid, its own id, full width, following the last widget
    const next = card({ widgets: addAt(w, newStackWidget(type, 'title')) });
    assert.deepEqual(checkContent(T, next), [], type);
    const added = next.sections[0].widgets.at(-1);
    assert.match(added.id, /^wdg-[a-z0-9]{4}$/);
    assert.deepEqual(added.layout.base, {
      col: 1,
      span: 120,
      link: { to: w.at(-1).id, gap: 2 }, // a follower: no row of its own
    });
  }
  // remove: a widget that followed it follows what it followed
  const gone = removeWidget(w, 1);
  assert.deepEqual(gone[1].layout.base.link, { to: w[0].id, gap: 2 });
  assert.deepEqual(checkContent(T, card({ widgets: gone })), []);
  assert.deepEqual(newStackWidget('image', 'cover').src, [{ property: 'cover' }]);
  assert.equal(newStackWidget('button').itemLink, true);
  assert.equal(stackName(w[1]), 'Text · title');
  assert.equal(stackName({ type: 'button' }), 'Button');
  // a chips field's value as a line's runs
  assert.deepEqual(runsOf('Hi'), [{ t: 'Hi' }]);
  assert.deepEqual(runsOf(''), []);
  assert.deepEqual(runsOf([{ property: 'x' }]), [{ property: 'x' }]);
});

test('the properties a template uses are listed once, first use first', () => {
  const w = card().sections[0].widgets;
  assert.deepEqual(templateProperties(w), ['cover', 'title', 'location']);
  // a format is just a bind (no property rename in the editor)
  const f = [
    { type: 'text', body: [{ style: 'label', text: [{ property: 'd', format: 'year' }] }] },
  ];
  assert.deepEqual(templateProperties(f), ['d']);
  assert.equal(fs.existsSync(new URL('../src/editor/lib/item-template.js', import.meta.url)), true);
});

test('the editor: a Templates area, its own target, Edit template, no shift', () => {
  // Templates: an entry per template file, its row opens it (target-nav.test.mjs)
  const pages = [
    { kind: 'item-template', id: 'tpl-ab12', title: 'People card', path: '/__template/tpl-ab12/' },
  ];
  assert.equal(entryFor(pages, { id: 'tpl-ab12', part: true, itemTemplate: true }), pages[0]);
  // Templates are their own area, the site parts Pages'; Theme lists nothing (ThemePanel)
  // the panel: one section (no tabs), its settings in the page settings dialog
  // Settings: Name, Whole item clickable, the preview line (not on Widgets). Columns
  // is a control above the preview frame (TemplateCols.svelte), not a Settings field.
  // the Columns row only in the template editor; on pages the frame takes that space
  // Edit template: always laid out, hidden while a preset is picked
  // the dev server serves the preview
});

test('a line edited in the chips box keeps its bold, italic and links', () => {
  const prev = [
    { t: 'Shot by ' },
    { t: 'Eeliya', marks: ['b'] },
    { t: ' in ' },
    { property: 'place', marks: ['i'] },
    { t: ' now', link: { href: '/about/' } },
  ];
  const plain = (runs) => runs.map(({ t, property }) => (property ? { property } : { t }));
  // nothing changed: the same runs
  assert.deepEqual(keepMarks(prev, plain(prev)), prev);
  // text typed inside the bold word: bold too; the rest as it was
  const typed = keepMarks(prev, [
    { t: 'Shot by EeliyaX in ' },
    { property: 'place' },
    { t: ' now' },
  ]);
  assert.deepEqual(typed, [
    { t: 'Shot by ' },
    { t: 'EeliyaX', marks: ['b'] },
    { t: ' in ' },
    { property: 'place', marks: ['i'] },
    { t: ' now', link: { href: '/about/' } },
  ]);
  // text typed at the start, then a chip removed: the marks after it kept
  // (each keystroke is one edit)
  const hi = keepMarks(prev, [
    { t: 'Hi Shot by Eeliya in ' },
    { property: 'place' },
    { t: ' now' },
  ]);
  const cut = keepMarks(hi, [{ t: 'Hi Shot by Eeliya in  now' }]);
  assert.deepEqual(
    cut.find((r) => r.t === 'Eeliya'),
    { t: 'Eeliya', marks: ['b'] },
  );
  assert.deepEqual(cut.at(-1), { t: ' now', link: { href: '/about/' } });
  // no marks before: plain runs
  assert.deepEqual(keepMarks([{ t: 'a' }], [{ t: 'ab' }]), [{ t: 'ab' }]);
});

test('text under 11 px: a warning line under the widget in the template editor (no minimum size)', async () => {
  const { MIN_TEXT_PX, sizeLine, textSizes } = await import('../src/editor/lib/small-text.js');
  const { parseHTML } = await import('linkedom');
  assert.equal(MIN_TEXT_PX, 11);
  assert.equal(sizeLine(undefined), '');
  assert.equal(sizeLine(14), 'Text 14 px here');
  assert.equal(sizeLine(9.5), 'Text 9.5 px here: under 11 px, hard to read');
  const { document } = parseHTML(
    '<div class="sec sec--item"><div class="wgt" data-tw="wdg-aaaa"><p style="font-size:9px">01</p></div><div class="wgt" data-tw="wdg-bbbb"><h2 style="font-size:20px">Title <small style="font-size:12px">x</small></h2></div><div class="wgt" data-tw="wdg-cccc"><img alt=""></div></div>',
  );
  document.defaultView.getComputedStyle = (el) => ({ fontSize: el.style?.fontSize || '16px' });
  assert.deepEqual(textSizes(document), { 'wdg-aaaa': 9, 'wdg-bbbb': 12 });
  assert.deepEqual(textSizes(null), {});
});

test('a template Text is edited in the preview, like a page Text: no Style/Text in the pop-up', async () => {
  // Role, When a value is missing, and a facts join stay in the pop-up

  const { oneLineBody } = await import('../src/render/text.js');
  assert.deepEqual(oneLineBody([{ style: 'heading', text: [{ t: 'A' }] }]), [
    { style: 'heading', text: [{ t: 'A' }] },
  ]);
  assert.deepEqual(
    oneLineBody([
      { style: 'heading', text: [{ property: 'title' }] },
      { style: 'paragraph', text: [{ t: 'more' }] },
    ]),
    [{ style: 'heading', text: [{ property: 'title' }, { t: ' more' }] }],
  );

  // the template editor's preview: the Text has data-edit on the template file (rich)
  const from = withTemplate(card({ preview: { from: 'people' } }));
  const { route, content } = templatePreview(from, 'tpl-ab12');
  const { document } = parseHTML(`<body>${renderRoute(route, content, { editable: true }).body}`);
  const title = document.querySelector('[data-tw] [data-edit-type="rich"]');
  assert.ok(title, 'template Text has a rich data-edit in the preview');
  assert.match(
    title.getAttribute('data-edit'),
    /^templates\/tpl-ab12\.json#\/sections\/0\/widgets\/\d+\/body$/,
  );
  // a List on a page is still one widget (itemEd only when the preview is this template)

  assert.equal(widgetBox(previewDoc({ template: true }), 'wdg-a')?.box.x, 110);
  // (a template's rich text sent as a draft, a template's edit shown in place: preview-sync.test.mjs)
});

test('a template is one section: the editor edits its file, its widgets at /sections/0/widgets', async () => {
  const { targetFile } = await import('../src/editor/layout-sync.js');
  assert.equal(targetFile({ kind: 'item-template', id: 'tpl-ab12' }, null), T);
  assert.equal(targetFile({ kind: 'part', id: 'header' }, null), '');
  const { ITEM_WIDGETS, itemSection, itemWidgets } =
    await import('../src/widgets/list/item-grid.js');
  assert.equal(ITEM_WIDGETS, '/sections/0/widgets');
  assert.equal(itemSection(card()).id, 'sec-item');
  assert.equal(itemWidgets(card()).length, 3);
  assert.deepEqual(itemWidgets({ widgets: [{ type: 'text' }] }), []); // the old shape: none
});

test("an item: its section's custom height and its widgets' layer, as a page section's", () => {
  const tpl = card({
    section: { height: 'custom', rows: { min: 300 } },
    preview: { from: 'people' },
  });
  tpl.sections[0].widgets[1].layer = 2;
  assert.deepEqual(checkContent(T, tpl), []);
  const p = templatePreview(withTemplate(tpl), 'tpl-ab12');
  const html = renderRoute(p.route, p.content, { editable: true }).body;
  const { document } = parseHTML(`<body>${html}`);
  const sec = document.querySelector('.sec--item');
  assert.match(sec.getAttribute('style'), /--rows:300;--mrows:150;--minrows:300;--mminrows:150/);
  assert.match(document.querySelector('[data-tw="wdg-g002"]').getAttribute('style'), /--z:2/);
  // fit (left out): its rows, no minimum
  const fit = templatePreview(withTemplate(card()), 'tpl-ab12');
  assert.doesNotMatch(renderRoute(fit.route, fit.content, { editable: true }).body, /--minrows/);
});
