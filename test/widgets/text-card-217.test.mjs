import { test } from 'node:test';
import assert from 'node:assert/strict';
import { text } from '../../src/widgets/text/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { newWidget, newSection } from '../../src/render/layout/index.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { widgetTabOf } from '../../src/editor/forms/widget-tabs.js';

const ctx = { routes: [], sources: {} };
const body = [{ style: 'paragraph', text: [{ t: 'Hello' }] }];
const html = (config) => text.render({ body, config }, ctx, { ed: () => '' });

const page = (config) => {
  const ids = new Set();
  const w = newWidget('text', ids);
  return {
    version: 1,
    kind: 'page',
    id: 'pag-tx01',
    sections: [newSection(ids, [{ ...w, body, config: { ...w.config, ...config } }])],
  };
};
const problems = (config) => checkContent('pages/pag-xpage.json', page(config)).join('; ');

test('a Text without a fill renders exactly as a Text with no config', () => {
  const plain = html(undefined);
  assert.equal(html({}), plain);
  assert.equal(html({ opacity: 50, padding: 16, radius: 8 }), plain);
});

test('a Text with a fill renders its card backing from the fill, opacity, padding and radius', () => {
  const role = html({ fill: 'accent', opacity: 40, padding: 16, radius: 8 });
  assert.notEqual(role, html({}));
  assert.ok(
    role.includes('--text-card-fill:color-mix(in srgb, var(--color-accent) 40%, transparent)'),
  );
  assert.ok(role.includes('--text-card-pad:16px'));
  assert.ok(role.includes('--text-card-radius:8px'));
  const hex = html({ fill: '#112233' });
  assert.ok(hex.includes('--text-card-fill:#112233'));
  assert.ok(!hex.includes('--text-card-pad'));
});

test('check accepts valid card backing and rejects invalid values', () => {
  for (const config of [
    {},
    { fill: 'background' },
    { fill: '#abc', opacity: 0, padding: 0, radius: 24 },
  ])
    assert.equal(problems(config), '', JSON.stringify(config));
  assert.match(problems({ fill: 'red; background: url(x)' }), /config\.fill/);
  assert.match(problems({ fill: 'accent', opacity: 150 }), /config\.opacity/);
  assert.match(problems({ fill: 'accent', opacity: 12.5 }), /config\.opacity/);
  assert.match(problems({ fill: 'accent', padding: 10 }), /config\.padding/);
  assert.match(problems({ fill: 'accent', radius: '8' }), /config\.radius/);
});

test('the Text form has a Technical Gap tab with Fill, Opacity, Padding and Radius', () => {
  const tabs = widgetFormSchema({ id: 'wdg-t', type: 'text', body, config: {} }).tabs;
  const gap = tabs.find((t) => t.label === 'Technical Gap');
  assert.ok(gap, tabs.map((t) => t.label).join(' '));
  assert.deepEqual(
    gap.fields.map((f) => f.pointer.split('/').pop()),
    ['fill', 'opacity', 'padding', 'radius'],
  );
  const content = tabs.find((t) => t.id === 'content').fields.map((f) => f.pointer);
  assert.ok(!content.some((p) => /\/config\/(fill|opacity|padding|radius)$/.test(p)));
  assert.equal(widgetTabOf(`wdg-t/${gap.id}`), gap.id);
  const button = widgetFormSchema({ id: 'wdg-b', type: 'button', label: 'Go', config: {} }).tabs;
  assert.ok(!button.some((t) => t.label === 'Technical Gap'));
});
