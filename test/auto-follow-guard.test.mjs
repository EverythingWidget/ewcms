/**
 * Guard: auto-follow is only written by the editor's place / phone place / move, never when a
 * page loads (rows.js and the renderer only resolve existing links). Detach is a Button in the
 * Layout tab; the new joined-edge overlay styles use no real CSS opacity.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return jsFiles(p);
    return e.name.endsWith('.js') || e.name.endsWith('.mjs') || e.name.endsWith('.svelte')
      ? [p]
      : [];
  });
}

test('guard: applyAutoFollow is only called from layout-ops place and move, never on load', () => {
  const ops = read('src/editor/layout-ops.js');
  assert.match(ops, /function applyAutoFollow\(/);
  assert.match(ops, /applyAutoFollow\(section, widget, p, \{ flow, prevLink, prevBottom \}\)/);
  assert.match(
    ops,
    /applyAutoFollow\(section, widget, p, \{ phone: true, flow, prevLink, prevBottom \}\)/,
  );
  assert.match(ops, /movedIds: ids/);
  const rows = read('src/client/modules/rows.js');
  assert.doesNotMatch(rows, /autoFollow|applyAutoFollow|auto-follow/);
  const flow = read('src/render/layout/flow.js');
  assert.doesNotMatch(flow, /autoFollow|applyAutoFollow|auto-follow/);

  const allowed = new Set([
    join(ROOT, 'src/render/layout/auto-follow.js'),
    join(ROOT, 'src/render/layout/index.js'),
    join(ROOT, 'src/editor/layout-ops.js'),
    join(ROOT, 'test/auto-follow.test.mjs'),
    join(ROOT, 'test/auto-follow-guard.test.mjs'),
  ]);
  const hits = [];
  for (const p of [...jsFiles(join(ROOT, 'src')), ...jsFiles(join(ROOT, 'test'))]) {
    if (allowed.has(p)) continue;
    const src = readFileSync(p, 'utf8');
    if (/autoFollowLink|autoFollowUnder|applyAutoFollow|from ['"].*auto-follow/.test(src))
      hits.push(p.slice(ROOT.length + 1));
  }
  assert.deepEqual(hits, [], 'auto-follow writes only from the editor place / move path');
});

test('guard: Layout tab Detach is a Button in a Field; overlay join styles have no opacity', () => {
  const layout = read('src/editor/svelte/widgets/WidgetLayout.svelte');
  assert.match(layout, /import Button from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Button\.svelte'/);
  assert.match(layout, /<Field type="none" label="Follows">/);
  assert.match(
    layout,
    /<Button variant="ghost" onclick=\{detach\}>Detach<\/Button>/,
  );
  assert.match(layout, /linkWidget\(live\.store, file, at, j, null, 0,/);
  const ov = read('src/editor/overlay.js');
  const start = ov.indexOf('.joins {');
  const end = ov.indexOf('.detach:hover');
  assert.ok(start > 0 && end > start, 'joined-edge rules present');
  const joinCss = ov.slice(start, ov.indexOf('`;', end));
  assert.doesNotMatch(joinCss, /opacity|rgba?\(|\/\s*\.\d|#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b/);
  assert.match(joinCss, /background: var\(--color-text\)/);
  assert.match(joinCss, /background: \$\{T\.black\}/);
  const lk = read('src/editor/overlay-links.js');
  assert.match(lk, /gap === 0/);
  assert.match(lk, /data-detach/);
  assert.match(lk, /onlink\(id, null, 0, \{ phone: isPhone\(\), row: shownRow\(el\) \}\)/);
});

/**
 * The colour a mark is painted with, as the browser works it out: the value of `prop` in the
 * rule for `sel` inside the overlay's STYLE, with every var() replaced by what that custom
 * property is set to in the overlay (or, when the overlay does not set it, by what the site
 * sets on the preview page, `site`; custom properties inherit into the overlay's shadow root).
 */
