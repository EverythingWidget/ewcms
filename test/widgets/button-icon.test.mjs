import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../../src/cli/content.mjs';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { button } from '../../src/widgets/button/index.js';
import { SITE_A } from '../fixtures/index.mjs';
import { cleanup, document, load } from '../helpers/dom.mjs';

const content = loadContent(SITE_A);
const ids = new Set();
const widget = (config = {}) => ({
  ...newWidget('button', ids),
  label: 'Book now',
  config: { link: { href: '/about/' }, ...config },
});
const html = (config) =>
  renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', [newSection(ids, [widget(config)])]);
const buttonHtml = (config) => {
  const target = document.createElement('div');
  target.innerHTML = html(config);
  return target.querySelector('.btn');
};

test('a button without an icon shows only its label', () => {
  for (const config of [{}, { icon: 'none' }]) {
    const btn = buttonHtml(config);
    assert.equal(btn.textContent.trim(), 'Book now');
    assert.equal(btn.querySelector('[aria-hidden="true"]'), null);
  }
});

test('the arrow icon draws the arrow after the label, hidden from screen readers', () => {
  const btn = buttonHtml({ icon: 'arrow' });
  assert.equal(btn.textContent.trim(), 'Book now →');
  assert.equal(btn.querySelector('[aria-hidden="true"]').textContent, '→');
});

test('the caret icon draws a caret and no arrow', () => {
  const btn = buttonHtml({ icon: 'caret' });
  assert.doesNotMatch(btn.textContent, /→/);
  assert.equal(btn.querySelector('svg').getAttribute('aria-hidden'), 'true');
});

test('the check refuses an unknown icon', () => {
  const page = (w) => ({ version: 1, kind: 'page', id: 'pag-xpage', sections: [newSection(new Set(), [w])] });
  assert.deepEqual(checkContent('pages/pag-xpage.json', page(widget({ icon: 'caret' }))), []);
  assert.match(checkContent('pages/pag-xpage.json', page(widget({ icon: 'star' }))).join(), /config\.icon/);
});

let Field;
let mount;
let flushSync;
before(async () => ({ Component: Field, mount, flushSync } = await load('Field.svelte')));
after(cleanup);

test('the Icon field offers None as text and the arrow and caret as named icons', () => {
  const def = button.config.find((c) => c.key === 'icon');
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  mount(Field, { target, props: { label: def.label, type: 'seg', options: def.options, unset: def.default, onvalue: (v) => calls.push(v) } });
  flushSync();
  const segs = [...target.querySelectorAll('[role="radio"]')];
  assert.deepEqual(segs.map((s) => s.textContent.trim()), ['None', '', '']);
  assert.deepEqual(segs.map((s) => s.getAttribute('aria-label')), [null, 'Arrow', 'Caret']);
  assert.equal(segs[0].getAttribute('aria-checked'), 'true');
  segs[2].click();
  flushSync();
  assert.deepEqual(calls, ['caret']);
});
