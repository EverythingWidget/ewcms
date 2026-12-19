import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { template } from '../helpers/grid-helper.mjs';
import { noLinkShownNote, templateShowsLink } from '../../src/widgets/list/item-link.js';
import { SITE_A } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);
const button = (more = {}) => ({ id: 'wdg-b001', type: 'button', label: 'Go', config: {}, ...more });
const withTemplate = (tpl) => ({ ...base, templates: { 'tpl-btn1': tpl } });

function items(content, source) {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, config: { ...w.config, template: 'tpl-btn1' }, source: { mode: 'all', from: source } };
  const html = renderSections({ ...content, route: page, routes, curtains: {} }, page, 'pages/pag-test.json', [
    newSection(ids, [widget]),
  ]);
  const { document } = parseHTML(`<!doctype html><body>${html}</body>`);
  return [...document.querySelectorAll('[data-list-item]')];
}

test("a template Button with \"Item's link\": each card's button links where that card's item links", () => {
  const content = withTemplate(
    template({ name: 'B', clickable: false, widgets: [button({ itemLink: true })] }),
  );
  const hrefs = items(content, 'topics').map((li) => li.querySelector('.btn')?.getAttribute('href'));
  const own = base.sources.topics.map((t) => t.link?.page);
  assert.equal(hrefs.length, 2);
  assert.ok(hrefs.every((h) => h && h !== '#'), hrefs.join());
  assert.ok(hrefs[0].includes('people'), hrefs[0]);
  assert.ok(hrefs[1].includes('places'), hrefs[1]);
  assert.equal(own.length, 2);
  assert.deepEqual(items(content, 'topics').map((li) => li.tagName), ['DIV', 'DIV']);
});

test("a template Button with \"Item's link\", source with pages: the button links to the item's page", () => {
  const content = withTemplate(
    template({ name: 'B', clickable: false, widgets: [button({ itemLink: true })] }),
  );
  const hrefs = items(content, 'people').map((li) => li.querySelector('.btn')?.getAttribute('href'));
  assert.ok(hrefs.length > 1);
  assert.ok(hrefs.every(Boolean), hrefs.join());
  assert.equal(new Set(hrefs).size, hrefs.length);
});

const pageWithList = (tpl) => ({
  sections: [{ id: 'sec-a', widgets: [{ id: 'wdg-l', type: 'list', source: { mode: 'all', from: 'topics' }, config: { template: tpl } }] }],
});

test("Sources: the note next to an item's link when a List of its source shows no link", () => {
  const item = base.sources.topics[0];
  const off = withTemplate(template({ name: 'B', clickable: false, widgets: [button()] }));
  off.pages = { ...off.pages, 'pag-note': pageWithList('tpl-btn1') };
  assert.match(noLinkShownNote(off, 'topics', item), /This template shows no link/);

  const bound = withTemplate(template({ name: 'B', clickable: false, widgets: [button({ itemLink: true })] }));
  bound.pages = { ...bound.pages, 'pag-note': pageWithList('tpl-btn1') };
  assert.equal(noLinkShownNote(bound, 'topics', item), '');

  const on = withTemplate(template({ name: 'B', widgets: [button()] }));
  on.pages = { ...on.pages, 'pag-note': pageWithList('tpl-btn1') };
  assert.equal(noLinkShownNote(on, 'topics', item), '');

  assert.equal(noLinkShownNote(off, 'topics', { ...item, link: '' }), '');
});

test('templateShowsLink: presets by their link or their button', () => {
  assert.equal(templateShowsLink(base, 'preset:card', 'people'), true);
  assert.equal(templateShowsLink(base, 'preset:image', 'people'), false);
});
