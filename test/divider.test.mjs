import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_WIDGETS, widgetType } from '../src/widgets/index.js';
import { divider } from '../src/widgets/divider/index.js';
import { checkContent } from '../src/render/validate.js';
import { newWidget, newSection } from '../src/render/layout/index.js';

const html = (config) => String(divider.render({ config }, { routes: [], sources: {} }, {}));

const page = (config) => {
  const ids = new Set();
  const w = newWidget('divider', ids);
  return {
    version: 1,
    kind: 'page',
    id: 'pag-dv01',
    sections: [newSection(ids, [{ ...w, config: { ...w.config, ...config } }])],
  };
};

test('divider is a built-in widget', () => {
  assert.ok(BUILTIN_WIDGETS.includes(divider));
  assert.equal(widgetType('divider'), divider);
});

test('a Divider renders a horizontal rule, thin unless medium or thick', () => {
  for (const config of [undefined, {}, { weight: 'thin' }])
    assert.equal(html(config), '<div class="divider"><hr class="divider__line" /></div>');
  assert.equal(
    html({ weight: 'medium' }),
    '<div class="divider"><hr class="divider__line divider__line--medium" /></div>',
  );
  assert.equal(
    html({ weight: 'thick' }),
    '<div class="divider"><hr class="divider__line divider__line--thick" /></div>',
  );
});

test('check accepts thin, medium and thick, and rejects an unknown weight', () => {
  for (const weight of [undefined, 'thin', 'medium', 'thick'])
    assert.deepEqual(checkContent('pages/pag-dv01.json', page(weight === undefined ? {} : { weight })), [], String(weight));
  assert.match(
    checkContent('pages/pag-dv01.json', page({ weight: 'huge' })).join('; '),
    /config\.weight.*one of thin, medium, thick/,
  );
});
