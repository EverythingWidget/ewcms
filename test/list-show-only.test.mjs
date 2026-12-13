// F39: Show only on a List from a source (config.showOnly { property, value }): only the items whose
// property has that value, compared as text. The fixture is a copy of Unic Derma's behandelingen
// source (category: uitstraling / gezichtsbehandeling / laserontharing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { warnings } from '../scripts/test-layout.mjs';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { widgetItems } from '../src/render/layout/source.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { checkContent } from '../src/render/validate.js';
import {
  showOnlyFields,
  showOnlyItems,
  showOnlyOf,
  showOnlyProblem,
  showOnlyValues,
} from '../src/widgets/list/show-only.js';
import { SITE_A } from './fixtures/index.mjs';

const json = (f) => JSON.parse(readFileSync(new URL(`./fixtures/show-only/${f}`, import.meta.url)));
const { items } = json('behandelingen.json');
const schema = json('behandelingen.schema.json');
const base = loadContent(SITE_A);
const content = {
  ...base,
  sources: { ...base.sources, behandelingen: items },
  schemas: { ...base.schemas, behandelingen: schema },
};
const from = { mode: 'all', from: 'behandelingen' };
const listWidget = (config = {}, source = from) => ({
  id: 'wdg-so01',
  type: 'list',
  source,
  config: { template: 'preset:plain', ...config },
});
const shownBy = (config, source) =>
  widgetItems(content, null, listWidget(config, source), WIDGET_TYPES.list).items;
const byCategory = (c) => items.filter((it) => it.category === c);

test('F39: Show only uitstraling: the 9 uitstraling items, in the source order', () => {
  const got = shownBy({ showOnly: { property: 'category', value: 'uitstraling' } });
  assert.equal(got.length, 9);
  assert.deepEqual(got, byCategory('uitstraling'));
  for (const c of ['gezichtsbehandeling', 'laserontharing'])
    assert.deepEqual(shownBy({ showOnly: { property: 'category', value: c } }), byCategory(c));
});

test('F39: without Show only (or half filled in) a List shows every item, as before', () => {
  assert.equal(shownBy({}).length, items.length);
  assert.equal(shownBy({ showOnly: { property: 'category' } }).length, items.length);
  assert.equal(shownBy({ showOnly: { property: '', value: 'x' } }).length, items.length);
  // Item mode: the one item, Show only or not
  const one = { mode: 'item', from: 'behandelingen', id: items[0].id };
  assert.deepEqual(shownBy({ showOnly: { property: 'category', value: 'laserontharing' } }, one), [
    items[0],
  ]);
  // a value no item has: none (the List's empty state)
  assert.deepEqual(shownBy({ showOnly: { property: 'category', value: 'nope' } }), []);
});

test('F39: values compared as text: a number property matches its picked text', () => {
  const price = String(items[0].price);
  const want = items.filter((it) => String(it.price) === price);
  assert.deepEqual(shownBy({ showOnly: { property: 'price', value: price } }), want);
  assert.deepEqual(shownBy({ showOnly: { property: 'price', value: Number(price) } }), want);
  assert.deepEqual(showOnlyOf(listWidget({ showOnly: { property: 'price', value: 13 } })), {
    property: 'price',
    value: '13',
  });
  // a list value: one of its values
  assert.deepEqual(
    showOnlyItems([{ tags: ['a', 'b'] }, { tags: ['c'] }, {}], { property: 'tags', value: 'b' }),
    [{ tags: ['a', 'b'] }],
  );
});

test('F39: the build renders only the shown items', () => {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = { ...newWidget('list', ids), ...listWidget() };
  const render = (config) => {
    const widget = { ...w, config: { ...w.config, ...config } };
    const ctx = { ...content, route: page, routes, curtains: {} };
    const [html] = warnings(() =>
      renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
    );
    const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
    return document.querySelectorAll('[data-list-item]').length;
  };
  assert.equal(render({}), 36);
  assert.equal(render({ showOnly: { property: 'category', value: 'gezichtsbehandeling' } }), 13);
});

test('F39: properties from the schema (pickable kinds), else from the items; values to pick', () => {
  assert.deepEqual(
    showOnlyFields(schema, items).map((f) => f.key),
    ['name', 'duration', 'price', 'category'], // not the long Note
  );
  assert.deepEqual(showOnlyFields(null, [{ id: 'itm-a', kind: 'x', n: 2, image: { src: 'a' } }]), [
    { key: 'kind', label: 'kind' },
    { key: 'n', label: 'n' },
  ]);
  // a choice: its options first, in their order
  assert.deepEqual(showOnlyValues(schema, items, 'category'), [
    'uitstraling',
    'gezichtsbehandeling',
    'laserontharing',
  ]);
  const durations = showOnlyValues(schema, items, 'duration');
  assert.ok(durations.includes('15 Minuten'));
  assert.equal(new Set(durations).size, durations.length);
  assert.ok(!durations.includes(''));
});

test('F39: config.showOnly checked: one property and one value', () => {
  assert.equal(showOnlyProblem(undefined), null);
  assert.equal(showOnlyProblem({ property: 'category', value: 'uitstraling' }), null);
  assert.equal(showOnlyProblem({ property: 'category' }), null);
  assert.match(showOnlyProblem('category'), /must be \{/);
  assert.match(showOnlyProblem({ property: 'a', value: 'b', or: {} }), /has no "or"/);
  assert.match(showOnlyProblem({ property: 'a', value: { x: 1 } }), /text, number or true/);
  const page = (config) => ({
    version: 1,
    kind: 'page',
    id: 'pag-t039',
    sections: [{ id: 'sec-t039', widgets: [listWidget(config)] }],
  });
  assert.deepEqual(
    checkContent('pages/pag-xpage.json', page({ showOnly: { property: 'category', value: 'x' } })),
    [],
  );
  assert.match(
    checkContent('pages/pag-xpage.json', page({ showOnly: { property: 1 } })).join(),
    /showOnly\.property/,
  );
});

test('Show only: the source\'s "N items" line counts the shown items, not the source\'s', () => {
  // what WidgetInspector.svelte passes: the source, Show only and the List's showOnly hook alone
  const hook = { showOnly: WIDGET_TYPES.list.showOnly };
  const count = (showOnly) =>
    widgetItems(content, null, { source: from, config: { showOnly } }, hook).items.length;
  assert.equal(count(null), 36);
  assert.equal(count({ property: 'category', value: 'uitstraling' }), 9);
  assert.equal(count({ property: 'category', value: 'laserontharing' }), 14);
});
