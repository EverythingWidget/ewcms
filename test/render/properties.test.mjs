import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../../src/cli/content.mjs';
import { setEditable } from '../../src/render/helpers.js';
import { checkContent } from '../../src/render/check/validate.js';
import { checkSchema } from '../../src/render/content/schemas.js';
import { checkBody, typedProperty } from '../../src/render/text.js';
import { widgetProblems } from '../../src/widgets/index.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { resolve } from '../../src/render/layout/bindings.js';
import { isEmpty, segmentEmpty, propertyValue } from '../../src/render/layout/segments.js';
import { SITE_A } from '../fixtures/index.mjs';

const content = loadContent(SITE_A);

test('old "field" keys: rejected, the message says what to write now', () => {
  const ids = new Set();
  const page = (patch, type = 'button') => ({
    version: 1,
    kind: 'page',
    id: 'pag-t004',
    sections: [newSection(ids, [{ ...newWidget(type, ids), ...patch }])],
  });
  const one = (p, type) => checkContent('pages/pag-xpage.json', page(p, type)).join('; ');
  assert.match(
    one({ label: [{ field: 'role' }] }),
    /"label" must be \[\{ "property": "role" \}\] now \(not \{ "field" \}\)/,
  );
  assert.match(
    one({
      source: {
        mode: 'url',
        where: { op: 'and', rules: [{ param: 'person', field: 'slug' }] },
      },
    }),
    /write "property" now: \{ "param": "person", "property": "slug" \} \(not "field"\)/,
  );
  assert.match(
    checkBody([{ style: 'paragraph', text: [{ field: 'title' }] }]).join('; '),
    /write "property" now: \{ "property": "title" \} \(not \{ "field" \}\)/,
  );
  assert.ok(
    checkSchema({ version: 1, title: 'a', fields: [{ key: 'a', type: 'text' }] }).includes(
      '"fields" is "properties" now: write "properties": [{ "key", "label", "type" }]',
    ),
  );
  assert.ok(
    widgetProblems({ type: 'x', label: 'X', fields: [], render: () => '' }).includes(
      '"fields" is "settings" now: write `settings: [{ key, label, type? }]`',
    ),
  );
});

test('same name: a field never falls back to a data set; {set.@count} is the count', () => {
  const sources = { projects: [{ id: 'a' }, { id: 'b' }] };
  assert.equal(
    propertyValue('projects', { item: { projects: 'X' }, keys: new Set(['projects']), sources }),
    'X',
  );
  const own = { item: {}, keys: new Set(['projects']), sources };
  assert.equal(propertyValue('projects', own), undefined);
  assert.equal(resolve([{ t: 'n=' }, { property: 'projects' }], own), 'n=');
  assert.ok(segmentEmpty({ property: 'projects' }, own));
  const none = { item: {}, keys: new Set(['title']), sources };
  assert.equal(propertyValue('projects', none), undefined);
  assert.equal(resolve([{ t: 'n=' }, { property: 'projects.@count' }], none), 'n=2');
  assert.equal(
    resolve([{ t: 'n=' }, { property: 'projects.@count' }], { ...none, item: null }),
    'n=2',
  );
  assert.equal(
    resolve([{ property: 'projects.@count' }], { ...own, item: { projects: 'X' } }),
    '2',
  );
});

test('{{ and }}: typed in a Text line they stay literal braces', () => {
  const at = (line, offset) => ({ line, at: offset });
  const line = (t) => [{ style: 'paragraph', text: [{ t }] }];
  const close = typedProperty(line('a }}'), at(0, 4));
  assert.deepEqual(close.body[0].text, [{ t: 'a }' }]);
  assert.deepEqual(close.at, at(0, 3));
  assert.deepEqual(typedProperty(line('{{name}'), at(0, 7)).body[0].text, [{ t: '{name}' }]);
  assert.equal(typedProperty(line('a } b'), at(0, 3)), null);
});

test('hide rule: all bound properties empty (undefined, null, "") hides; 0 and [] are values', () => {
  for (const v of [undefined, null, '']) assert.ok(isEmpty(v), String(v));
  for (const v of [0, [], false, 'x', {}]) assert.ok(!isEmpty(v), JSON.stringify(v));
  const item = { id: 'z', title: 'Z', zero: 0, none: [], nul: null, blank: '' };
  const c = {
    ...content,
    sources: { ...content.sources, people: [...content.sources.people, item] },
  };
  const ids = new Set();
  const page = (text) => [
    newSection(ids, [
      {
        ...newWidget('text', ids),
        body: [
          { style: 'label', text: [{ t: 'Own' }] },
          { style: 'paragraph', text },
        ],
      },
    ]),
  ];
  const route = { id: 'x', album: item, source: 'people' };
  const html = (text) => renderSections(c, route, 'pages/pag-xpage.json', page(text));
  const shown = (text) => /wgt--text/.test(html(text));
  assert.ok(shown([{ property: 'zero' }]));
  assert.match(html([{ t: 'n=' }, { property: 'zero' }]), /n=<span[^>]*>0<\/span>/);
  assert.ok(shown([{ property: 'none' }]));
  assert.ok(!shown([{ property: 'nul' }]));
  assert.ok(!shown([{ property: 'blank' }]));
  assert.ok(!shown([{ property: 'missing' }]));
  assert.ok(!shown([{ property: 'nul' }, { property: 'blank' }]));
  assert.ok(shown([{ property: 'nul' }, { property: 'zero' }]));
  setEditable(true);
  try {
    assert.match(html([{ property: 'nul' }, { property: 'blank' }]), /data-no-value=/);
    assert.doesNotMatch(html([{ property: 'zero' }]), /data-no-value=/);
    assert.doesNotMatch(html([{ property: 'none' }]), /data-no-value=/);
  } finally {
    setEditable(false);
  }
});
