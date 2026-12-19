import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { renderRoute, getRoutes } from '../../src/render/render.js';
import { pageFile } from '../../src/render/content/files.js';
import { targetFile } from '../../src/editor/overlay/layout-sync.js';
import { contentGroups } from '../../src/editor/svelte/fields/content-groups.js';
import { createStore } from '../../src/editor/store.js';
import { createLocalDataLayer } from '../../src/editor/server/local-data-layer.mjs';
import { SITE_A } from '../fixtures/index.mjs';

const ID = 'photography/people/[person]';
const FILE = pageFile(ID, loadContent(SITE_A));
const PATH = '/photography/people/noor-vermeer/';

test('a [param] page in the editor lists its sections, and its preview widgets are its own', () => {
  const content = loadContent(SITE_A);
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === PATH);
  assert.equal(route?.id, ID);
  const { body } = renderRoute(route, content, { editable: true, unbuilt: true });
  const { document } = parseHTML(`<body>${body}</body>`);

  const target = { kind: 'page', template: ID, path: `/${ID}` };
  const file = targetFile(target, document);
  assert.equal(file, FILE);

  const store = createStore();
  store.load(createLocalDataLayer(SITE_A).load().files);
  const sections = store.current[file]?.sections ?? [];
  assert.deepEqual(
    sections.map((s) => s.id),
    content.pages[ID].sections.map((s) => s.id),
  );
  assert.ok(sections.length > 0);

  const groups = contentGroups(store, { doc: document, editFields: () => [] }, target).map(
    (g) => g.id,
  );
  const shown = [...document.querySelectorAll('[data-router-view] [data-widget]')].map(
    (el) => el.dataset.widget,
  );
  assert.ok(shown.length > 0);
  for (const id of shown) assert.ok(groups.includes(id), `${id} is not in the panel`);
});
