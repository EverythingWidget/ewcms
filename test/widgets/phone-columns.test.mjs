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
import { onGrid, template } from '../helpers/grid-helper.mjs';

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

const innerTpl = (phoneGap) =>
  template({
    name: 'Inner gap',
    clickable: false,
    widgets: onGrid([
      {
        type: 'list',
        role: 'images',
        source: { mode: 'all', from: 'people' },
        config: { template: 'preset:image', columns: '2', gap: 1, phoneGap },
      },
    ]),
  });

function innerList(phoneGap) {
  const templates = { 'tpl-phgp': innerTpl(phoneGap) };
  const ctx0 = { ...base, templates: { ...base.templates, ...templates } };
  const { routes } = buildRoutes(ctx0);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: 'wdg-phg1', source: { mode: 'all', from: 'people' } };
  widget.config = { ...w.config, template: 'tpl-phgp', columns: '1' };
  const ctx = { ...ctx0, route: page, routes, curtains: {} };
  const [html] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  return parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;
}

test('phoneGap 0 and 24 render and pass, in grid Lists, carousels and inner Lists', () => {
  for (const gap of [0, 24]) {
    const grid = list({ phoneGap: gap }).el.querySelector('.list__items');
    assert.match(grid.getAttribute('style'), new RegExp(`--list-mgap:${gap}`));
    assert.deepEqual(checkContent('pages/pag-xpage.json', page(list({ phoneGap: gap }).widget)), []);

    const car = list({ arrangement: 'carousel', visible: 2, phoneGap: gap }).el.querySelector(
      '.car__stage',
    );
    assert.match(car.getAttribute('style'), new RegExp(`--list-mgap:${gap}`));
    assert.deepEqual(
      checkContent(
        'pages/pag-xpage.json',
        page(list({ arrangement: 'carousel', visible: 2, phoneGap: gap }).widget),
      ),
      [],
    );

    const inner = innerList(gap).querySelector('.li__inner .list__items');
    assert.match(inner.getAttribute('style') || '', new RegExp(`--list-mgap:${gap}`));
    assert.deepEqual(checkContent('templates/tpl-phgp.json', innerTpl(gap)), []);
  }
});

test('phoneGap -1, 25, 1.5 and text fail; unset emits no --list-mgap', () => {
  const none = list({}).el.querySelector('.list__items');
  assert.doesNotMatch(none.getAttribute('style') || '', /--list-mgap/);
  for (const bad of [-1, 25, 1.5, '2']) {
    const widget = list({ phoneGap: bad }).widget;
    assert.ok(
      checkContent('pages/pag-xpage.json', page(widget)).some((m) => /config.phoneGap/.test(m)),
      JSON.stringify(bad),
    );
    assert.ok(
      checkContent('templates/tpl-phgp.json', innerTpl(bad)).some((m) => /phoneGap/.test(m)),
      JSON.stringify(bad),
    );
  }
});

test('existing phoneColumns behaviour remains', () => {
  const two = list({ phoneColumns: '2', phoneGap: 3 }).el.querySelector('.list__items');
  assert.match(two.getAttribute('style'), /--list-mcols:2/);
  assert.match(two.getAttribute('style'), /--list-mgap:3/);
  const bad = list({ phoneColumns: '7' }).widget;
  assert.ok(
    checkContent('pages/pag-xpage.json', page(bad)).some((m) => /config.phoneColumns/.test(m)),
  );
});
