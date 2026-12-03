// #19: every stored id has a three-letter prefix: sec- (section), wdg- (widget), tpl- (item
// template), itm- (source item), pag- (page). The old one- and two-letter prefixes are refused.
// dd-, rc- and x- aren't stored ids, so they stay as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isId, newId } from '../src/render/layout/ids.js';
import { isTemplateId } from '../src/render/files.js';
import { templateClass } from '../src/render/colors.js';
import { newItemOf } from '../src/render/schemas.js';
import { checkContent } from '../src/render/validate.js';
import { lay } from '../scripts/test-layout.mjs';

test('ids: new ids get three-letter prefixes; the old prefixes are not ids', () => {
  for (const kind of ['sec', 'wdg', 'itm', 'pag']) {
    const id = newId(kind);
    assert.match(id, new RegExp(`^${kind}-[a-z0-9]{4}$`));
    assert.ok(isId(id, kind));
  }
  for (const [old, kind] of [
    ['s-k3x9', 'sec'],
    ['w-7qpa', 'wdg'],
    ['p-k3x9', 'itm'],
    ['pg-k3x9', 'pag'],
  ])
    assert.equal(isId(old, kind), false, old);
  assert.match(newItemOf({ slug: 'slug', title: 'name', fields: [] }, []).id, /^itm-/);
  assert.ok(isTemplateId('tpl-ab12'));
  assert.equal(isTemplateId('t-ab12'), false);
  // a template's color class keeps one tpl- prefix
  assert.equal(templateClass('tpl-ab12'), 'tpl-ab12');
});

test('ids: a page with old-prefix ids fails its check; three-letter ids pass', () => {
  const F = 'pages/test/index.json';
  const page = (pid, sid, wid) => ({
    version: 1,
    kind: 'page',
    id: pid,
    sections: [{ id: sid, widgets: [lay({ id: wid, type: 'text', body: [] })] }],
  });
  assert.deepEqual(checkContent(F, page('pag-ab12', 'sec-ab12', 'wdg-ab12')), []);
  const old = checkContent(F, page('pg-ab12', 's-ab12', 'w-ab12')).join('\n');
  assert.match(old, /"id" must be a page id like "pag-k3x9"/);
  assert.match(old, /"id" must be a section id like "sec-k3x9"/);
  assert.match(old, /"id" must be a widget id like "wdg-7qpa"/);
});

test('ids: the repo fixtures and default-site use only three-letter prefixes', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name === 'node_modules') continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.json')) files.push(p);
    }
  };
  walk('default-site');
  walk('test/fixtures');
  assert.ok(files.length > 3);
  const OLD = /"(?:w|s|t|p|pg|b)-[a-z0-9]{2,12}"/;
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), OLD, f);
});
