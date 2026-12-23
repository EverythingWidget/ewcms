import { test } from 'node:test';
import assert from 'node:assert/strict';
import { button } from '../../src/widgets/button/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { newWidget, newSection } from '../../src/render/layout/index.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';

const ctx = { routes: [], sources: {} };
const html = (config, link) =>
  button.render({ label: 'Go', config: { ...config, ...(link ? { link } : {}) } }, ctx, {
    ed: () => '',
  });

const page = (style) => {
  const ids = new Set();
  const w = newWidget('button', ids);
  const config = { ...w.config, ...(style === undefined ? {} : { style }) };
  return {
    version: 1,
    kind: 'page',
    id: 'pag-bt01',
    sections: [newSection(ids, [{ ...w, label: 'Go', config }])],
  };
};

test('a Button without config.style renders as before, with no secondary class', () => {
  for (const config of [{}, { style: 'primary' }]) {
    assert.match(html(config, { href: '/x' }), /<a class="btn glass" href/);
    assert.match(html(config), /<span class="btn glass">/);
  }
});

test("config.style 'secondary' renders the secondary class on the link and the plain button", () => {
  assert.match(html({ style: 'secondary' }, { href: '/x' }), /<a class="btn glass btn--secondary" href/);
  assert.match(html({ style: 'secondary' }), /<span class="btn glass btn--secondary">/);
});

test('check accepts primary, secondary and tertiary, and rejects an unknown style', () => {
  for (const style of [undefined, 'primary', 'secondary', 'tertiary'])
    assert.deepEqual(checkContent('pages/pag-xpage.json', page(style)), [], String(style));
  assert.match(
    checkContent('pages/pag-xpage.json', page('ghost')).join('; '),
    /config\.style.*one of primary, secondary, tertiary/,
  );
});

test('Style is a Content seg right under Link, showing Primary while unset', () => {
  const w = { id: 'wdg-b', type: 'button', label: 'Go', config: {} };
  const content = widgetFormSchema(w).tabs.find((t) => t.id === 'content').fields;
  const keys = content.map((f) => f.pointer);
  const link = keys.findIndex((p) => p?.endsWith('/config/link'));
  assert.ok(link >= 0);
  assert.ok(keys[link + 1].endsWith('/config/style'), keys.join(' '));
  const style = content[link + 1];
  assert.equal(style.type, 'seg');
  assert.equal(style.unset, 'primary');
  assert.deepEqual(style.options, [
    ['primary', 'Primary'],
    ['secondary', 'Secondary'],
    ['tertiary', 'Tertiary'],
  ]);
});

test("config.style 'tertiary' renders the tertiary class on the link and the plain button", () => {
  assert.match(html({ style: 'tertiary' }, { href: '/x' }), /<a class="btn glass btn--tertiary" href/);
  assert.match(html({ style: 'tertiary' }), /<span class="btn glass btn--tertiary">/);
});
