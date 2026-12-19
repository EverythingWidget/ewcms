import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SITE_A } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { checkContentOf } from '../../src/cli/cli.mjs';
import { pagesOp } from '../../src/editor/server/pages-ops.mjs';

const PAGES = 'content/en/pages';
const read = (root, file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const idsIn = (page) =>
  page.sections.flatMap((s) => [s.id, ...(s.widgets || []).map((w) => w.id)]).filter(Boolean);

test('#176: duplicating a page mints fresh section and widget ids and remaps its references', async () => {
  const root = tempDir('duplicate-ids-176-');
  fs.cpSync(SITE_A, root, { recursive: true });
  const file = `${PAGES}/pag-lyos.json`;
  fs.mkdirSync(path.join(root, 'content/en/synced'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'content/en/synced/sy-dup1.json'),
    JSON.stringify({
      version: 1,
      kind: 'synced',
      name: 'Shared',
      sections: [{ id: 'sec-sy01', widgets: [{ id: 'wdg-sy01', type: 'text' }] }],
    }),
  );
  const orig = read(root, file);
  orig.sections.push({ id: 'sec-ref1', synced: 'sy-dup1' });
  fs.writeFileSync(path.join(root, file), JSON.stringify(orig));
  assert.deepEqual(await checkContentOf(root), []);

  const res = pagesOp(root, { op: 'duplicate', id: 'pag-lyos' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const copy = read(root, `${PAGES}/${res.body.id}.json`);

  const was = new Set(idsIn(orig));
  const now = idsIn(copy);
  assert.equal(now.length, was.size);
  assert.equal(new Set(now).size, now.length);
  for (const id of now) assert.ok(!was.has(id), `${id} is reused`);
  assert.notEqual(copy.id, orig.id);

  const map = new Map();
  orig.sections.forEach((s, i) => {
    map.set(s.id, copy.sections[i].id);
    (s.widgets || []).forEach((w, j) => map.set(w.id, copy.sections[i].widgets[j].id));
  });
  assert.equal(copy.sections.at(-1).synced, 'sy-dup1');

  let links = 0;
  orig.sections.forEach((s, i) =>
    (s.widgets || []).forEach((w, j) => {
      for (const k of ['base', 'phone']) {
        const to = w.layout?.[k]?.link?.to;
        if (!to) continue;
        links++;
        assert.equal(copy.sections[i].widgets[j].layout[k].link.to, map.get(to));
      }
    }),
  );
  assert.ok(links > 0, 'the fixture page has a follow link');

  assert.equal(copy.curtainText, orig.curtainText);
  assert.equal(copy.sections.length, orig.sections.length);
  assert.deepEqual(
    copy.sections.flatMap((s) => (s.widgets || []).map((w) => w.type)),
    orig.sections.flatMap((s) => (s.widgets || []).map((w) => w.type)),
  );

  assert.deepEqual(await checkContentOf(root), []);
});
