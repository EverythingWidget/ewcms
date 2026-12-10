// #51: a List item (or a menu item) pointing at a page that exists warned "which is no page"
// when its context had no `routes` (the editor's property panel passes live.content).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { hrefOf } from '../src/render/hrefs.js';
import { contextOf } from '../src/render/preview-sections.js';
import { renderSection } from '../src/render/layout/index.js';
import { getRoutes } from '../src/render/routes.js';

const content = loadContent(new URL('./fixtures/site-b', import.meta.url).pathname);
const capture = (fn) => {
  const seen = [];
  const warn = console.warn;
  console.warn = (...a) => seen.push(a.join(' '));
  try {
    return [fn(), seen];
  } finally {
    console.warn = warn;
  }
};

test('a page link in a context without routes resolves to the page, with no warning', () => {
  assert.equal(content.routes, undefined);
  const [href, seen] = capture(() => hrefOf(content, { page: 'pag-yzuw' }, 'a List item'));
  assert.equal(href, '/photography/people/');
  assert.deepEqual(seen, []);
  // the same as with the routes the widgets render with
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === '/');
  assert.equal(hrefOf(contextOf(route, content, true), { page: 'pag-yzuw' }, 'a List item'), href);
});

test('a page link to a page that is not there still warns', () => {
  const [href, seen] = capture(() => hrefOf(content, { page: 'pag-gone' }, 'a List item'));
  assert.equal(href, '#');
  assert.match(seen.join('\n'), /points at page "pag-gone", which is no page/);
});

test("a List's items rendered with a context without routes: no false warning", () => {
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === '/photography/');
  const section = content.pages.photography.sections[1];
  const [html, seen] = capture(() => renderSection(content, route, route.file, section, 1));
  assert.doesNotMatch(seen.join('\n'), /a List item points at page/);
  assert.match(html, /href="\/photography\/people\/"/);
});
