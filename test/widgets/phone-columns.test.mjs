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

function list(config) {
  const { routes } = buildRoutes(base);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: 'wdg-phc1', source: { mode: 'all', from: 'people' } };
  widget.config = { ...w.config, columns: '3', ...config };
  const ctx = { ...base, route: page, routes, curtains: {} };
  const [html] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  return { widget, el: parseHTML(`<!doctype html><html><body>${html}</body></html>`).document };
}
const page = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-phcl',
  sections: [{ id: 'sec-phcl', widgets: [widget] }],
});

test('rendered: --list-mcols only when set; 1 to 6 render --list-mcols', () => {
  const two = list({ phoneColumns: '2' }).el.querySelector('.list__items');
  assert.match(two.getAttribute('style'), /--list-cols:3;--list-mcols:2/);
  const six = list({ phoneColumns: '6' }).el.querySelector('.list__items');
  assert.match(six.getAttribute('style'), /--list-cols:3;--list-mcols:6/);
  const none = list({}).el.querySelector('.list__items');
  assert.equal(none.getAttribute('style'), '--list-cols:3');
});

test('validated: 1 to 6 accepted, 7 rejected', () => {
  for (const col of ['1', '3', '4', '6']) {
    const ok = list({ phoneColumns: col }).widget;
    assert.deepEqual(checkContent('pages/pag-xpage.json', page(ok)), []);
  }
  const bad = list({ phoneColumns: '7' }).widget;
  assert.ok(
    checkContent('pages/pag-xpage.json', page(bad)).some((m) => /config.phoneColumns/.test(m)),
  );
});

test('the editor: the Columns row offers 1 to 12 on desktop and 1 to 6 on phone', () => {
  const row = WIDGET_TYPES.list.config.find((c) => c.key === 'columns');
  assert.deepEqual(
    row.options,
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map((n) => [n, n]),
  );
  assert.deepEqual(row.phone, {
    key: 'phoneColumns',
    label: 'Phone columns',
    options: ['1', '2', '3', '4', '5', '6'].map((n) => [n, n]),
    default: '1',
  });
});
