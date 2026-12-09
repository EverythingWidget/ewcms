// The editor renders a section's new HTML itself (src/editor/preview-render.js) with the same
// renderSection as the dev server's pages (issue #15, phase 3). The guard: for every page of
// site A, site B (its own widget) and the default site, and a page with every widget type, the
// HTML the editor makes from what it loads (GET /__editor/content) equals the server's, and is
// the very markup of that section in the page the dev server sends the preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../src/cli/content.mjs';
import { registerSiteWidgets } from '../src/cli/site-widgets.mjs';
import { createLocalDataLayer } from '../src/editor/server/local-data-layer.mjs';
import { previewContent } from '../src/editor/lib/preview-content.js';
import { previewSections } from '../src/render/preview-sections.js';
import { renderRoute } from '../src/render/render.js';
import { getRoutes } from '../src/render/routes.js';
import { docOf, pageFile } from '../src/render/files.js';
import { newSection, newWidget } from '../src/render/layout/index.js';
import { BUILTIN_WIDGETS } from '../src/widgets/index.js';
import { SITE_A, SITE_B } from './fixtures/index.mjs';

const DEFAULT_SITE = fileURLToPath(new URL('../default-site', import.meta.url));
await registerSiteWidgets(SITE_B);

function both(root, edits = {}) {
  const loaded = createLocalDataLayer(root).load();
  const files = { ...loaded.files, ...edits };
  return {
    files,
    editor: previewContent(files, { manifest: loaded.media, images: loaded.images }),
    server: loadContent(root, edits),
  };
}

function checkPages(root, edits) {
  const { files, editor, server } = both(root, edits);
  let sections = 0;
  for (const route of getRoutes(server, { unbuilt: true })) {
    if (route.redirect) continue;
    const file = route.file || pageFile(route.id);
    const ids = (docOf(server, file)?.sections || []).map((s) => s.id);
    if (!ids.length) continue;
    const req = { path: route.path, file, data: files[file], ids };
    const mine = previewSections(editor, req);
    assert.equal(mine.error, undefined, `${route.path}: ${mine.error}`);
    assert.deepEqual(mine, previewSections(server, req), route.path);
    const { body } = renderRoute(route, server, { editable: true, unbuilt: true });
    for (const id of ids) {
      assert.ok(body.includes(mine.html[id]), `${route.path} ${id}: not as the page has it`);
      sections++;
    }
  }
  return sections;
}

for (const [name, root] of [
  ['site A', SITE_A],
  ['site B', SITE_B],
  ['the default site', DEFAULT_SITE],
]) {
  test(`${name}: every section the editor renders is the dev server's`, () => {
    assert.ok(checkPages(root) > 0);
  });
}

test("a page with every widget type: the editor's sections are the dev server's", () => {
  const F = 'pages/pag-boha.json';
  const home = createLocalDataLayer(SITE_A).load().files[F];
  const taken = new Set();
  const sections = BUILTIN_WIDGETS.map((w) => newSection(taken, [newWidget(w.type, taken)]));
  assert.equal(checkPages(SITE_A, { [F]: { ...home, sections } }) >= sections.length, true);
});

test('an image with sizes renders with its srcset in the editor too (the full media manifest)', () => {
  const { editor } = both(SITE_A);
  const [src, m] = Object.entries(editor.media).find(([, v]) => v.srcset?.length > 1);
  const F = 'pages/pag-boha.json';
  const home = createLocalDataLayer(SITE_A).load().files[F];
  const taken = new Set();
  const widget = { ...newWidget('image', taken), src };
  const s = newSection(taken, [widget]);
  const data = { ...home, sections: [s] };
  const { html } = previewSections(
    previewContent(
      { ...both(SITE_A).files, [F]: data },
      {
        manifest: editor.media,
        images: editor.images,
      },
    ),
    { path: '/', file: F, data, ids: [s.id] },
  );
  assert.match(html[s.id], new RegExp(`srcset="${m.srcset[0].url} ${m.srcset[0].w}w`));
});
