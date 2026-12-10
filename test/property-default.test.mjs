// #32: fields follow the widget's source. A property element's default stands in for an empty
// property, Hide when missing only hides a widget with nothing to show, From URL reads the list
// of its page's route, and the editor offers property pickers only to a widget with items.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { hasItems } from '../src/render/layout/source.js';
import { checkContent } from '../src/render/validate.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { SITE_A } from './fixtures/index.mjs';
import { cleanup, document, load, window } from './helpers/dom.mjs';

const content = loadContent(SITE_A);
const NOOR = { mode: 'item', from: 'people', id: 'noor-vermeer' };
const ids = new Set();
const html = (...widgets) =>
  renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', [newSection(ids, widgets)]);
const button = (label, config = {}) => ({
  ...newWidget('button', ids),
  label,
  source: NOOR,
  config: { link: { href: '/about/' }, ...config },
});

test('an empty property shows its default; a property with a value ignores it', () => {
  assert.match(html(button([{ property: 'nope', default: 'Read more' }])), />Read more</);
  const own = html(button([{ property: 'title', default: 'Read more' }]));
  assert.match(own, />Noor Vermeer</);
  assert.doesNotMatch(own, /Read more/);
  const cover = content.sources.places[0].cover;
  const image = { ...newWidget('image', ids), src: [{ property: 'nope', default: cover }] };
  assert.ok(html({ ...image, source: NOOR }).includes(cover.split('/').pop().split('.')[0]));
});

test('Hide when missing leaves a widget out only when its property is empty and has no default', () => {
  assert.doesNotMatch(html(button([{ property: 'nope' }])), /wgt--button/);
  assert.match(html(button([{ property: 'nope', default: 'Read more' }])), /wgt--button/);
  // off: it stays, empty
  assert.match(html(button([{ property: 'nope' }], { missing: 'show' })), /wgt--button/);
});

test('a default must fit its setting', () => {
  const page = (widget) => ({
    version: 1,
    kind: 'page',
    id: 'pag-xpage',
    sections: [newSection(new Set(), [widget])],
  });
  const check = (src) =>
    checkContent('pages/pag-xpage.json', page({ ...newWidget('image', new Set()), src }));
  assert.deepEqual(check([{ property: 'cover', default: 'media/x.jpg' }]), []);
  assert.match(check([{ property: 'cover', default: 3 }]).join(), /src\.0\.default/);
});

test("From URL reads its page route's source", () => {
  const key = '/photography/people/[person]/';
  const routed = (source) => ({
    ...content,
    routing: {
      ...content.routing,
      routes: { ...content.routing.routes, [key]: { page: 'pag-gk6t', source } },
    },
  });
  const pages = (c) =>
    buildRoutes(c)
      .routes.filter((r) => r.id === 'photography/people/[person]')
      .map((r) => r.params.person);
  const slugs = (id) => content.sources[id].map((it) => it.id).filter(Boolean);
  assert.deepEqual(pages(routed('people')).sort(), slugs('people').sort());
  assert.deepEqual(pages(routed('places')).sort(), slugs('places').sort());
});

test('property pickers: only for a widget with a source or its own items', () => {
  const text = WIDGET_TYPES.text;
  assert.equal(hasItems(content, { type: 'text' }, text), false);
  assert.equal(hasItems(content, { type: 'text', source: NOOR }, text), true);
  assert.equal(hasItems(content, { type: 'text', source: { mode: 'url', where: {} } }, text), true);
  const list = WIDGET_TYPES.list;
  const custom = { type: 'list', config: { custom: true, items: [{ title: 'A' }] } };
  assert.equal(hasItems(content, custom, list), true);
});

let Field;
let mount;
let unmount;
let flushSync;
before(async () => ({ Component: Field, mount, unmount, flushSync } = await load('Field.svelte')));
after(cleanup);

function field(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const app = mount(Field, { target, props: { label: 'Title', ...props, onvalue: (v) => calls.push(v) } });
  flushSync();
  const type = (text) => {
    const input = target.querySelector('input.tf__input');
    input.value = text;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  return { target, calls, type, done: () => (unmount(app), target.remove()) };
}

test('Field: a picked property keeps the typed value as its default', () => {
  const f = field({
    value: [{ property: 'title', default: 'Untitled' }],
    properties: [{ value: 'title', label: 'title' }],
  });
  assert.equal(f.target.querySelector('input.tf__input').value, 'Untitled');
  assert.match(f.target.querySelector('.tf__help').textContent, /Default: used when \{title\} is empty/);
  f.type('Unknown');
  f.type('');
  assert.deepEqual(f.calls, [[{ property: 'title', default: 'Unknown' }], [{ property: 'title' }]]);
  f.done();
});

test('Field: without properties to pick (no source) there is no picker', () => {
  const f = field({ value: 'Plain' });
  assert.equal(f.target.querySelector('.tf__pick'), null);
  f.done();
  const g = field({ value: 'Plain', properties: [{ value: 'title', label: 'title' }] });
  assert.ok(g.target.querySelector('.tf__pick'));
  g.done();
});
