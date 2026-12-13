// #19: every stored id has a three-letter prefix: sec- (section), wdg- (widget), tpl- (item
// template), itm- (source item), pag- (page). The old one- and two-letter prefixes are refused.
// dd-, rc- and x- aren't stored ids, so they stay as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  // an item's id is made from its title; without a title it is random (itm-…)
  assert.match(newItemOf({ properties: [] }, []).id, /^itm-/);
  assert.ok(isTemplateId('tpl-ab12'));
  assert.equal(isTemplateId('t-ab12'), false);
  // a template's color class keeps one tpl- prefix
  assert.equal(templateClass('tpl-ab12'), 'tpl-ab12');
});

test('ids: a page with old-prefix ids fails its check; three-letter ids pass', () => {
  const F = 'pages/pag-test.json';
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


test('ids: a bad id says why it is wrong (#157)', () => {
  const page = (pid, sid, wid) => ({
    version: 1,
    kind: 'page',
    id: pid,
    sections: [{ id: sid, widgets: [lay({ id: wid, type: 'text', body: [] })] }],
  });
  const widgetId = (id) => {
    const p = page('pag-ab12', 'sec-ab12', id);
    return checkContent('pages/pag-ab12.json', p).join('\n');
  };
  assert.match(widgetId('wdg-wkh'), /"id" must be a widget id like "wdg-7qpa": it is too short \(3, needs 4 to 12\)/);
  assert.match(widgetId('wdg-abcdefghijklm'), /it is too long \(13, needs 4 to 12\)/);
  assert.match(widgetId('wdg-ab_C'), /it has "_", "C": only lowercase letters and digits/);
  assert.match(widgetId('btn-abcd'), /it starts with "btn-", not "wdg-"/);
  assert.deepEqual(checkContent('pages/pag-ab12.json', page('pag-ab12', 'sec-ab12', 'wdg-abcd')), []);
});
