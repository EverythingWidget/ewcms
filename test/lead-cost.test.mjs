// #145: on a published page, a widget's data-lead (another widget of its section follows it) comes
// from each widget's links read once per section, so the link lookups grow in a straight line
// with the widget count. Counted, not timed.
import { test, mock } from 'bun:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { SITE_A } from './fixtures/index.mjs';

let lookups = 0;
const real = { ...(await import('../src/render/layout/links.js')) };
mock.module('../src/render/layout/links.js', () => ({
  ...real,
  linkOf: (...a) => (lookups++, real.linkOf(...a)),
}));
const { renderSections } = await import('../src/render/layout/index.js');
const { setEditable } = await import('../src/render/helpers.js');

const content = loadContent(SITE_A);
const { routes } = buildRoutes(content);
const route = routes.find((r) => r.path === '/about/');
const ctx = { ...content, route, routes, curtains: {} };
const id = (i) => 'wdg-c' + String(i).padStart(3, '0');
const chain = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: id(i),
    type: 'text',
    body: [{ style: 'paragraph', text: [{ t: 'Line ' + i }] }],
    ...(i ? { layout: { base: { link: { to: id(i - 1), gap: 1 } } } } : {}),
  }));
const render = (n) => {
  setEditable(false);
  lookups = 0;
  const html = renderSections(ctx, route, 'pages/pag-test.json', [
    { id: 'sec-c', widgets: chain(n) },
  ]);
  return { html, lookups };
};
const leads = (html) => [...html.matchAll(/data-lead="([^"]+)"/g)].map((m) => m[1]);

test('a section of chained widgets: every widget but the last leads the next one', () => {
  const { html } = render(200);
  assert.deepEqual(
    leads(html),
    Array.from({ length: 199 }, (_, i) => id(i)),
  );
});

test('the link lookups grow in a straight line with the widget count', () => {
  const a = render(50).lookups;
  const b = render(100).lookups;
  const c = render(200).lookups;
  assert.ok(b <= a * 2 + 4, '50 -> 100 widgets: ' + a + ' -> ' + b + ' lookups');
  assert.ok(c <= b * 2 + 4, '100 -> 200 widgets: ' + b + ' -> ' + c + ' lookups');
});
