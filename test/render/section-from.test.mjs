import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentFromFiles } from '../../src/render/content/files.js';
import { getRoutes, renderRoute } from '../../src/render/render.js';
import { paramPage } from '../helpers/test-layout.mjs';
import { routed } from '../helpers/routed.mjs';

const bodyOf = (text, widgetId) => ({
  id: 'sec-post',
  flow: 'stacked',
  widgets: [
    {
      id: widgetId,
      type: 'text',
      body: [{ style: 'paragraph', text: [{ t: text }] }],
      layout: { base: { col: 16, span: 88 } },
    },
  ],
});

function site() {
  const page = {
    ...paramPage('posts/[post]', 'posts'),
    sections: [
      ...paramPage('posts/[post]', 'posts').sections,
      { id: 'sec-from', from: { property: 'body' } },
      {
        id: 'sec-tail',
        widgets: [
          {
            id: 'wdg-tail',
            type: 'text',
            body: [{ style: 'paragraph', text: [{ t: 'After' }] }],
            layout: { base: { col: 1, span: 120, row: 1 } },
          },
        ],
      },
    ],
  };
  return contentFromFiles({
    ...routed({ 'posts/[post]': page }),
    'sources/posts.json': {
      version: 1,
      items: [
        { id: 'alpha', title: 'Alpha', body: bodyOf('Alpha body', 'wdg-alpha') },
        { id: 'beta', title: 'Beta', body: bodyOf('Beta body', 'wdg-betaa') },
      ],
    },
    'sources/posts.schema.json': {
      version: 1,
      title: 'title',
      properties: [
        { key: 'title', label: 'Title', type: 'text' },
        { key: 'body', label: 'Artikel', type: 'section' },
      ],
    },
  });
}

const htmlOf = (content, path) =>
  renderRoute(
    getRoutes(content).find((r) => r.path === path),
    content,
  ).body;

test('a param item page renders the widgets of that item body section in its place', () => {
  const html = htmlOf(site(), '/posts/alpha/');
  const from = html.indexOf('Alpha body');
  const after = html.indexOf('After');
  assert.ok(from > 0, 'the item section is rendered');
  assert.ok(after > from, 'the from section keeps its place before the next section');
});

test('two items with different body sections each render their own section', () => {
  const content = site();
  const alpha = htmlOf(content, '/posts/alpha/');
  const beta = htmlOf(content, '/posts/beta/');
  assert.match(alpha, /Alpha body/);
  assert.doesNotMatch(alpha, /Beta body/);
  assert.match(beta, /Beta body/);
  assert.doesNotMatch(beta, /Alpha body/);
});
