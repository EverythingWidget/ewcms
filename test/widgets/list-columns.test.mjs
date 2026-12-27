import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { warnings } from '../helpers/test-layout.mjs';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { SITE_A } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);

function list(columns) {
  const { routes } = buildRoutes(base);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: 'wdg-cols', source: { mode: 'all', from: 'people' } };
  widget.config = { ...w.config, columns };
  const ctx = { ...base, route: page, routes, curtains: {} };
  const [html] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  return { widget, el: parseHTML(`<!doctype html><html><body>${html}</body></html>`).document };
}

const pageOf = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-cols',
  sections: [{ id: 'sec-cols', widgets: [widget] }],
});

test('List columns 7 through 12 are accepted and rendered; 13 is rejected', () => {
  for (const col of ['7', '8', '9', '10', '11', '12']) {
    const { el, widget } = list(col);
    assert.deepEqual(checkContent('pages/pag-cols.json', pageOf(widget)), []);
    const grid = el.querySelector('.list__items--grid');
    assert.equal(grid.getAttribute('data-cols'), col);
    assert.match(grid.getAttribute('style'), new RegExp(`--list-cols:${col}`));
  }
  const { widget: bad } = list('13');
  assert.ok(checkContent('pages/pag-cols.json', pageOf(bad)).some((m) => /config.columns/.test(m)));
  const row = WIDGET_TYPES.list.config.find((c) => c.key === 'columns');
  assert.deepEqual(
    row.options.map(([n]) => n),
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  );
});
