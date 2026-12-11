// List step 10: nested Lists (two levels; src/widgets/list/nested.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import { gridStyle } from '../src/widgets/list/item-grid.js';
import fs from 'node:fs';
import { parseHTML } from 'linkedom';
import { warnings } from '../scripts/test-layout.mjs';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';
import { bindingProblems } from '../src/render/layout/bindings.js';
import { WIDGET_TYPES, templateFields } from '../src/widgets/index.js';
import {
  innerChoice,
  innerItems,
  innerSourceProblems,
  nestingProblems,
} from '../src/widgets/list/nested.js';
import { presetOf, cloneTemplate } from '../src/widgets/list/presets.js';
import { PRESET_STYLES, styleProblems } from '../src/widgets/list/item-style.js';
import { segmentLabel, segmentText } from '../src/render/layout/segments.js';
import { chipHtml, segmentOfName } from '../src/editor/svelte/fields/segments-input.js';
import { innerSourceFor, newStackWidget } from '../src/editor/lib/item-template.js';
import { SITE_A, withImage } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const people = base.sources.people;
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const tpl = (name, widgets, more = {}) => template({ name, widgets: onGrid(widgets), ...more });
const title = {
  type: 'text',
  role: 'title',
  body: [{ style: 'heading', text: [{ property: 'title' }] }],
};
const inner = (source, template = 'tpl-ph00', more = {}) => ({
  type: 'list',
  role: 'images',
  source,
  config: { template, columns: '4', gap: 1 },
  ...more,
});
const imageTpl = tpl('Image', [
  { type: 'image', role: 'image', src: [{ property: 'image' }] },
  {
    type: 'text',
    role: 'facts',
    body: [
      {
        style: 'label',
        text: [{ property: 'title', of: 'parent' }, { t: ' ' }, { property: 'number' }],
      },
    ],
  },
]);
let n = 0;
function render(templates, config = { template: 'tpl-card' }, content = base) {
  const ctx0 = { ...content, templates: { ...content.templates, ...templates } };
  const { routes } = buildRoutes(ctx0);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    id: `wdg-nl${String(++n).padStart(3, '0')}`,
    source: { mode: 'all', from: 'people' },
  };
  widget.config = { ...w.config, ...config };
  const ctx = { ...ctx0, route: page, routes, curtains: {} };
  const [html, seen] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { el: document.querySelector('.wgt--list'), seen };
}

test("the plan's test: each person's card shows its own images as an inner grid", () => {
  const { el, seen } = render({
    'tpl-card': tpl('Person', [
      title,
      inner({ mode: 'property', property: 'images' }, 'preset:image'),
    ]),
  });
  const outer = [...el.querySelector('.list__items').children];
  assert.equal(outer.length, people.length);
  outer.forEach((li, i) => {
    const grid = li.querySelector('.li__inner .list__items');
    assert.equal(grid.getAttribute('data-cols'), '4');
    const imgs = grid.querySelectorAll('.li .li__image img');
    assert.equal(imgs.length, people[i].images.length, people[i].title);
    // the Image preset: an image only, no text
    assert.equal(grid.querySelectorAll('.li .ts').length, 0);
  });
  assert.ok(!seen.some((w) => /two levels/.test(w)), seen.join());
});

test('an inner template reads the outer item: {parent: title} and {number}', () => {
  const { el, seen } = render({
    'tpl-card': tpl('Person', [title, inner({ mode: 'property', property: 'images' })]),
    'tpl-ph00': imageTpl,
  });
  const outer = [...el.querySelector('.list__items').children];
  assert.equal(outer.length, people.length);
  outer.forEach((li, i) => {
    const grid = li.querySelector('.li__inner .list__items');
    assert.equal(grid.getAttribute('data-cols'), '4');
    const imgs = grid.querySelectorAll('.li .li__image img');
    assert.equal(imgs.length, people[i].images.length, people[i].title);
    // {parent: title} is the outer item's, {number} the image's number
    assert.equal(grid.querySelector('.li__facts').textContent.trim(), `${people[i].title} 01`);
  });
  assert.ok(!seen.some((w) => /two levels/.test(w)), seen.join());
});

test('preset:image: an image only, its style spelled out, and Duplicate copies it', () => {
  assert.deepEqual(presetOf('preset:image').roles, ['image']);
  const copy = cloneTemplate(withImage(base), 'people', 'preset:image');
  assert.equal(copy.name, 'Image copy');
  assert.equal(copy.basedOn, 'preset:image');
  // its style without the keys the template grid took over; the image's ratio is its size
  assert.deepEqual(copy.style, gridStyle(PRESET_STYLES['preset:image']));
  assert.equal(copy.sections[0].widgets[0].size, 'aspect');
  assert.equal(copy.sections[0].widgets[0].aspect, '4:5');
  assert.deepEqual(
    copy.sections[0].widgets.map((w) => w.type),
    ['image'],
  );
  assert.deepEqual(styleProblems(copy.style), []);
  assert.deepEqual(
    checkContent({ ...base, templates: { 'tpl-copy': copy } }).filter((p) =>
      /tpl-copy/.test(p.file || p.message || ''),
    ),
    [],
  );
});

test('the three source forms: a property, a source, a source matched to this item', () => {
  const noor = people[0];
  assert.deepEqual(innerItems(base, { mode: 'property', property: 'images' }, noor).items[0], {
    image: noor.images[0],
  });
  assert.deepEqual(
    innerItems(base, { mode: 'property', property: 'role' }, { role: ['a', 'b'] }).items,
    [{ title: 'a' }, { title: 'b' }],
  );
  assert.equal(
    innerItems(base, { mode: 'all', from: 'places' }, noor).items.length,
    base.sources.places.length,
  );
  // matched: the people whose location is this item's
  const match = (it) =>
    innerItems(
      base,
      {
        mode: 'match',
        from: 'people',
        where: { op: 'and', rules: [{ property: 'location', parent: 'location' }] },
      },
      it,
    ).items;
  assert.deepEqual(
    match(noor).map((p) => p.id),
    people.filter((p) => p.location === noor.location).map((p) => p.id),
  );
  assert.deepEqual(match({}), []); // the outer item has no value: none
});

test('the validator: inner sources only in templates; the shapes; a page keeps its own modes', () => {
  const T = 'templates/tpl-card.json';
  const ok = (src) =>
    assert.deepEqual(
      checkContent(T, tpl('P', [inner(src, 'preset:card')])),
      [],
      JSON.stringify(src),
    );
  ok({ mode: 'property', property: 'images' });
  ok({ mode: 'all', from: 'places' });
  ok({ mode: 'item', from: 'places', id: 'kasteel-de-haar' });
  ok({
    mode: 'match',
    from: 'people',
    where: { op: 'and', rules: [{ property: 'location', parent: 'location' }] },
  });
  assert.match(innerSourceProblems({ mode: 'url', from: 'people' }, 'w').join(), /must be/);
  assert.match(
    innerSourceProblems(
      { mode: 'match', from: 'people', where: { op: 'and', rules: [] } },
      'w',
    ).join(),
    /must be/,
  );
  assert.match(checkContent(T, tpl('P', [inner(undefined)])).join(), /widgets\.0\.source must be/);
  assert.match(
    checkContent(
      T,
      tpl('P', [inner({ mode: 'all', from: 'people' }, 'preset:card', { config: { limit: 4 } })]),
    ).join(),
    /config\.limit is not an inner List setting/,
  );
  // its gap: a whole number of cells (the item's grid it sits on)
  const gap = (g) =>
    checkContent(
      T,
      tpl('P', [inner({ mode: 'all', from: 'people' }, 'preset:card', { config: { gap: g } })]),
    ).join();
  assert.equal(gap(2), '');
  assert.match(gap('m'), /config\.gap must be a whole number of cells/);
  assert.match(gap(-1), /config\.gap must be a whole number of cells/);
  // on a page: property / match are not a source form there
  const page = {
    version: 1,
    kind: 'page',
    id: 'pag-abcd',
    sections: [
      {
        id: 'sec-abcd',
        widgets: [
          {
            id: 'wdg-abcd',
            type: 'list',
            source: { mode: 'property', property: 'images' },
            config: {},
          },
        ],
      },
    ],
  };
  assert.notDeepEqual(checkContent('pages/pag-xpage.json', page), []);
});

test('two levels at most and no loops: check, Save and the editor', () => {
  const templates = {
    'tpl-aaaa': tpl('Cards', [title, inner({ mode: 'all', from: 'people' }, 'tpl-bbbb')]),
    'tpl-bbbb': tpl('Rows', [title, inner({ mode: 'all', from: 'people' }, 'tpl-aaaa')]),
    'tpl-cccc': tpl('Deep', [title, inner({ mode: 'all', from: 'people' }, 'tpl-aaaa')]),
    'tpl-self': tpl('Self', [title, inner({ mode: 'all', from: 'people' }, 'tpl-self')]),
  };
  const msgs = nestingProblems(templates).map((p) => p.message);
  assert.ok(
    msgs.includes(
      "templates/tpl-aaaa.json: This list can't use Rows, because Rows already contains it.",
    ),
  );
  assert.ok(
    msgs.includes(
      "templates/tpl-self.json: This list can't use Self, because Self already contains it.",
    ),
  );
  assert.ok(msgs.some((m) => /tpl-cccc.*two levels at most/.test(m)));
  // check and Save run it (bindingProblems: the 'error' level)
  const content = { ...base, templates };
  assert.ok(
    bindingProblems(content, { types: WIDGET_TYPES }).some(
      (p) => p.level === 'error' && /already contains it/.test(p.message),
    ),
  );
  assert.equal(
    nestingProblems({
      'tpl-card': tpl('P', [inner({ mode: 'all', from: 'people' }, 'tpl-ph00')]),
      'tpl-ph00': imageTpl,
    }).length,
    0,
  );
  // the editor: a loop not offered, a third level disabled
  assert.equal(innerChoice(templates, 'tpl-aaaa', 'tpl-bbbb'), 'loop');
  assert.equal(
    innerChoice({ ...templates, 'tpl-new0': tpl('New', [title]) }, 'tpl-new0', 'tpl-cccc'),
    'deep',
  );
  assert.equal(innerChoice({ 'tpl-ph00': imageTpl }, 'tpl-new0', 'tpl-ph00'), '');
});

test('a third level never renders: it warns', () => {
  const { el, seen } = render({
    'tpl-card': tpl('Person', [title, inner({ mode: 'property', property: 'images' }, 'tpl-deep')]),
    'tpl-deep': tpl('Deep', [title, inner({ mode: 'all', from: 'places' }, 'preset:card')]),
  });
  assert.equal(el.querySelectorAll('.li__inner .li__inner').length, 0);
  assert.ok(
    seen.some((w) => /two levels at most/.test(w)),
    seen.join(),
  );
});

test('{parent: title}: the outer item, its chip and label, read back in the editor', () => {
  const part = { property: 'title', of: 'parent' };
  assert.equal(segmentLabel(part), '{parent: title}');
  assert.equal(segmentText(part, { item: { title: 'x' }, parent: { title: 'Noor' } }), 'Noor');
  assert.deepEqual(segmentOfName('parent:title'), part);
  assert.deepEqual(segmentOfName('title'), { property: 'title' });
  const chip = chipHtml(part, new Set());
  assert.match(chip, /data-of="parent"/);
  assert.match(chip, /\{parent: title\}/);
  assert.doesNotMatch(chip, /is-unknown/);
  assert.match(read('src/editor/rich.js'), /n\.dataset\.of === 'parent' \? \{ of: 'parent' \}/);
  assert.match(read('src/render/text.js'), /data-of="parent"/);
});

test('the template editor: Add list, the inner List rows always there, the labels', () => {
  const w = newStackWidget('list', 'title', 'View', 'images');
  assert.deepEqual(w.source, { mode: 'property', property: 'images' });
  assert.deepEqual(checkContent('templates/tpl-card.json', tpl('P', [w])), []);
  assert.deepEqual(innerSourceFor('all', {}, { source: 'places' }), {
    mode: 'all',
    from: 'places',
  });
  assert.equal(
    innerSourceFor('match', { from: 'people' }, { own: 'slug' }).where.rules[0].parent,
    'slug',
  );
  const panel = read('src/editor/svelte/templates/TemplatePanel.svelte');
  const fields = read('src/editor/svelte/templates/TemplateWidgetFields.svelte');
  const inspector = read('src/editor/svelte/widgets/WidgetInspector.svelte');
  const rows = templateFields(WIDGET_TYPES.list);
  const labels = rows.flatMap((f) => [f.label, f.theirs, f.ours, f.between].filter(Boolean));
  for (const label of [
    'Items from',
    'Property',
    'Source',
    'Match: their property',
    'Template',
    'is this item’s',
  ])
    assert.ok(labels.includes(label), label);
  // its Arrangement, Columns and Space between items: the Layout tab (the List's own
  // definitions, as a page List's: WidgetLayout.svelte), not the Content tab
  assert.match(inspector, /<WidgetLayout/);
  assert.doesNotMatch(fields, /label="Space between items"|label="Arrangement"/);
  assert.match(
    panel,
    /This template is shown inside another List: a list here would be a third level/,
  );
  assert.match(fields, /It holds a list: a third level/);
  // no config.limit (no "At most") on an inner List
  assert.doesNotMatch(fields, /limit|At most/);
  const items = read('src/editor/lib/item-template.js');
  assert.match(items, /\['property', 'A property of this item'\]/);
  assert.match(items, /\['match', 'A source, matched to this item'\]/);
});
