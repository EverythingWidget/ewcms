// #149: ewcms check refuses keys a page, section, widget, item template widget or social link
// doesn't know (a misspelled "titel"), as theme.json and routes.json already do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import { checkContent } from '../src/render/validate.js';
import { langFileKey } from '../src/render/files.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';

const PAGE = 'pages/pag-home.json';
const page = (sections, extra = {}) => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections,
  ...extra,
});
const text = (extra = {}) => ({ id: 'wdg-t001', type: 'text', body: [], ...extra });
const section = (widgets, extra = {}) => ({ id: 'sec-a001', widgets, ...extra });

test('a widget with "titel" fails with the unknown-key message', () => {
  const out = checkContent(PAGE, page([section([text({ titel: 'Hi' })])]));
  assert.ok(
    out.some((p) =>
      /^section 1, widget 1 \(Text\): "titel" is not a Text setting \(.*\): remove it, or rename it to one of those$/.test(
        p,
      ),
    ),
    out.join('\n'),
  );
});

test('an item template widget with "titel" fails the same way', () => {
  const out = checkContent(
    'templates/tpl-card.json',
    template({ name: 'Card', widgets: onGrid([text({ titel: 'Hi' })]) }),
  );
  assert.ok(
    out.some((p) => /"titel" is not a Text setting/.test(p)),
    out.join('\n'),
  );
});

test('a social link with "href" fails', () => {
  const out = checkContent('site.json', {
    version: 1,
    name: 'Site',
    url: 'https://example.com',
    social: [{ label: 'Instagram', href: 'https://www.instagram.com/example/' }],
  });
  assert.ok(
    out.some((p) =>
      /^social 1: "href" is not a social link key \(label, url\): remove it, or rename it to one of those$/.test(
        p,
      ),
    ),
    out.join('\n'),
  );
});

test('an unknown section key fails, and so does an unknown page key', () => {
  const sec = checkContent(PAGE, page([section([text()], { widht: 'full' })]));
  assert.ok(
    sec.some((p) => /^section 1: "widht" is not a section setting/.test(p)),
    sec.join('\n'),
  );
  const pg = checkContent(PAGE, page([section([text()])], { titel: 'Home' }));
  assert.ok(
    pg.some((p) => /^"titel" is not a page key/.test(p)),
    pg.join('\n'),
  );
});

test("a page's curtainText is a known key", () => {
  assert.deepEqual(checkContent(PAGE, page([section([text()])], { curtainText: 'Home' })), []);
});

test('a widget of an unknown type only warns: its keys are not checked', () => {
  assert.deepEqual(
    checkContent(PAGE, page([section([{ id: 'wdg-x001', type: 'nope', titel: 1 }])])),
    [],
  );
});

test("every widget type's defaults pass on a page, so a new widget never trips the check", () => {
  for (const t of Object.values(WIDGET_TYPES)) {
    const w = { id: 'wdg-d001', type: t.type, ...structuredClone(t.defaults || {}) };
    const out = checkContent(PAGE, page([section([w])]));
    assert.deepEqual(
      out.filter((p) => /is not a .* setting/.test(p)),
      [],
      t.type,
    );
  }
});

test('the agent-guide fixture site still passes', () => {
  const dir = join(import.meta.dirname, 'fixtures/agent-guide/content');
  const files = [];
  const walk = (d, pre = '') => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name), pre + e.name + '/');
      else if (e.name.endsWith('.json')) files.push(pre + e.name);
    }
  };
  walk(dir);
  assert.ok(files.length > 3);
  for (const f of files) {
    // a language folder's site.json and header.json are its texts ("lang/site.json")
    const out = checkContent(
      f.startsWith('en/') ? langFileKey(f.slice(3)) : f,
      JSON.parse(readFileSync(join(dir, f), 'utf8')),
    );
    assert.deepEqual(out, [], f);
  }
});
