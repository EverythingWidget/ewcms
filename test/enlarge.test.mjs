// Click to enlarge on a List of photos (#13, config.enlarge): the grid's photos open the
// carousel's viewer in a dialog; arrows move, Escape closes; the checks; the editor's row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { warnings } from '../scripts/test-layout.mjs';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';
import { bindingProblems } from '../src/render/layout/bindings.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import listClient from '../src/widgets/list/client.js';
import { withArrangement } from '../src/widgets/list/carousel.js';
import { SITE_A, withImage } from './fixtures/index.mjs';
import { template } from '../scripts/grid-helper.mjs';

const base = withImage(loadContent(SITE_A)); // people, each with an "image"
const people = base.sources.people;

function render(config = {}, { content = base, id = 'wdg-enl1' } = {}) {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    id,
    source: { mode: 'all', from: 'people' },
    config: { ...w.config, template: 'preset:image', ...config },
  };
  const ctx = { ...content, route: page, routes, curtains: {} };
  const [html, seen] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  const { document, window } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { html, seen, document, window, el: document.querySelector('.wgt--list') };
}

test('a gallery with enlarge: one viewer, a slide per photo, a clickable tile per photo', () => {
  const { el, seen } = render({ enlarge: true });
  assert.deepEqual(seen, []);
  const viewers = el.querySelectorAll('dialog[data-enlarge-viewer]');
  assert.equal(viewers.length, 1);
  const viewer = viewers[0];
  assert.equal(viewer.getAttribute('aria-label'), 'Enlarged photos');
  assert.ok(!viewer.hasAttribute('open'), 'closed until a photo is clicked');
  assert.equal(viewer.querySelector('[data-enlarge-close]').textContent, 'Close');
  // the carousel's own markup: a slide per photo, arrows, no thumbnails
  const slides = viewer.querySelectorAll('[data-carousel] .car__slide');
  assert.equal(slides.length, people.length);
  assert.equal(viewer.querySelectorAll('.car__arrow').length, 2);
  assert.equal(viewer.querySelector('.car__thumbs'), null);
  // each slide shows that item's photo, large
  slides.forEach((s, i) => {
    const im = s.querySelector('img');
    assert.ok(im.getAttribute('src'), `slide ${i + 1} has its photo`);
    if (im.hasAttribute('sizes')) assert.equal(im.getAttribute('sizes'), '100vw');
  });
  // the grid stays, each photo a button to its slide (hidden until the client wires it)
  const tiles = [...el.querySelectorAll('.list__items--grid > .li > button[data-enlarge]')];
  assert.equal(tiles.length, people.length);
  tiles.forEach((b, i) => {
    assert.equal(b.dataset.enlarge, String(i));
    assert.equal(b.getAttribute('aria-label'), `Enlarge photo ${i + 1}`);
    assert.ok(b.hasAttribute('hidden'), 'without JavaScript the grid stays a plain grid');
  });
});

test('without the key the List renders as before: no viewer, no buttons, same as enlarge: false', () => {
  const plain = render({});
  const off = render({ enlarge: false });
  assert.equal(plain.html, off.html);
  assert.equal(plain.el.querySelector('[data-enlarge-viewer]'), null);
  assert.equal(plain.el.querySelector('[data-enlarge]'), null);
  assert.equal(plain.el.querySelector('dialog'), null);
  assert.doesNotMatch(plain.html, /enlarge/i);
});

test('an item without an image is not clickable', () => {
  const content = {
    ...base,
    sources: {
      ...base.sources,
      people: people.map((p, i) => (i === 1 ? { ...p, image: undefined } : p)),
    },
  };
  const { el } = render({ enlarge: true }, { content });
  const items = [...el.querySelectorAll('.list__items--grid > .li')];
  assert.equal(items[1].querySelector('[data-enlarge]'), null);
  assert.deepEqual(
    items.map((li) => li.querySelector('[data-enlarge]')?.dataset.enlarge ?? null),
    ['0', null, '1', '2'],
  );
  assert.equal(el.querySelectorAll('[data-enlarge-viewer] .car__slide').length, people.length - 1);
});

test('the visitor: clicking photo 3 opens it large, the arrow keys move, Escape closes to photo 3', () => {
  const { el, window } = render({ enlarge: true });
  globalThis.location = { hash: '', pathname: '/about/', search: '' };
  const stop = listClient(el);
  const viewer = el.querySelector('[data-enlarge-viewer]');
  const car = viewer.querySelector('[data-carousel]');
  const tiles = [...el.querySelectorAll('[data-enlarge]')];
  for (const b of tiles) assert.equal(b.hidden, false, 'the client shows the buttons');
  let focused = null;
  car.focus = () => (focused = car);
  tiles[2].focus = () => (focused = tiles[2]);
  const active = () =>
    [...car.querySelectorAll('.car__slide')].findIndex((s) => s.classList.contains('is-active'));
  const key = (target, k) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = k;
    target.dispatchEvent(e);
  };
  tiles[2].dispatchEvent(new window.Event('click'));
  assert.ok(viewer.hasAttribute('open'), 'the viewer is open');
  assert.equal(active(), 2, 'photo 3 shows');
  assert.equal(car.querySelector('[data-car-current]').textContent, '03');
  assert.equal(focused, car, 'focus moves into the viewer');
  key(car, 'ArrowRight');
  assert.equal(active(), 3);
  key(car, 'ArrowLeft');
  key(car, 'ArrowLeft');
  assert.equal(active(), 1);
  car.querySelector('[data-car-next]').dispatchEvent(new window.Event('click'));
  assert.equal(active(), 2);
  key(car, 'Escape');
  assert.ok(!viewer.hasAttribute('open'), 'Escape closes it');
  assert.equal(focused, tiles[2], 'focus goes back to photo 3');
  // Close does too
  tiles[0].dispatchEvent(new window.Event('click'));
  assert.equal(active(), 0);
  viewer.querySelector('[data-enlarge-close]').dispatchEvent(new window.Event('click'));
  assert.ok(!viewer.hasAttribute('open'));
  stop();
});

test('checks: enlarge refused with a Carousel, on an inner List, with items that link or open; a plain grid passes', () => {
  const list = (config) => ({
    id: 'wdg-aaaa',
    type: 'list',
    source: { mode: 'all', from: 'people' },
    config: { template: 'preset:image', ...config },
  });
  const check = (config) => WIDGET_TYPES.list.check(list(config));
  const bindings = (config, templates = {}) =>
    bindingProblems(
      {
        ...base,
        templates: { ...base.templates, ...templates },
        pages: { x: { sections: [{ id: 'sec-aaaa', widgets: [list(config)] }] } },
      },
      { types: WIDGET_TYPES },
    )
      .filter((p) => p.level === 'error')
      .map((p) => p.message);
  // a plain grid of photos passes
  assert.deepEqual(check({ enlarge: true }), []);
  assert.deepEqual(check({ arrangement: 'grid', enlarge: true }), []);
  assert.deepEqual(bindings({ enlarge: true }), []);
  // a value that is not true or false, named by its key
  assert.match(check({ enlarge: 'yes' }).join(), /config\.enlarge must be true or false/);
  // with a Carousel
  assert.match(
    check({ arrangement: 'carousel', enlarge: true }).join(),
    /config\.enlarge: Click to enlarge is for a Grid/,
  );
  // items that link: a preset that links, a clickable site template
  assert.ok(
    bindings({ template: 'preset:card', enlarge: true }).some((m) =>
      /config\.enlarge: Click to enlarge can't use items that link \(Card is clickable\): use "template": "preset:image", or a site template with "clickable": false/.test(
        m,
      ),
    ),
  );
  const tile = (extra) =>
    template({
      name: 'Tile',
      ...extra,
      widgets: [{ type: 'image', src: [{ property: 'image' }] }],
    });
  assert.ok(
    bindings({ template: 'tpl-tile', enlarge: true }, { 'tpl-tile': tile({}) }).some((m) =>
      /can't use items that link \(Tile is clickable\): set "clickable": false in templates\/tpl-tile\.json/.test(
        m,
      ),
    ),
  );
  assert.deepEqual(
    bindings({ template: 'tpl-tile', enlarge: true }, { 'tpl-tile': tile({ clickable: false }) }),
    [],
  );
  // items that open
  const opens = template({
    name: 'Opens',
    clickable: false,
    widgets: [{ id: 'wdg-dets', type: 'details', config: { template: 'tpl-tile' } }],
  });
  assert.ok(
    bindings(
      { template: 'tpl-open', enlarge: true },
      { 'tpl-open': opens, 'tpl-tile': tile({ clickable: false }) },
    ).some((m) => /can't use items that open/.test(m)),
  );
  // on an inner List (a List in an item template)
  const outer = template({
    name: 'Person',
    clickable: false,
    widgets: [
      {
        id: 'wdg-phot',
        type: 'list',
        source: { mode: 'property', property: 'images' },
        config: { template: 'preset:image', enlarge: true },
      },
    ],
  });
  assert.match(
    checkContent('templates/tpl-pers.json', outer).join(),
    /config\.enlarge: Click to enlarge is for a List on a page/,
  );
});

test('a template whose items link: enlarge leaves a plain grid and says why', () => {
  const { el, seen } = render({ template: 'preset:card', enlarge: true });
  assert.equal(el.querySelector('[data-enlarge-viewer]'), null);
  assert.equal(el.querySelector('[data-enlarge]'), null);
  assert.ok(seen.some((w) => /Click to enlarge can't use items that link or open/.test(w)));
});

test('the editor: the Click to enlarge row, shown only with Grid; Carousel drops the key', () => {
  const row = WIDGET_TYPES.list.config.find((c) => c.key === 'enlarge');
  assert.equal(row.label, 'Click to enlarge');
  assert.equal(row.type, 'boolean');
  assert.equal(row.tab, 'layout');
  assert.equal(row.shownWhen({}), true); // Grid is the default
  assert.equal(row.shownWhen({ arrangement: 'grid' }), true);
  assert.equal(row.shownWhen({ arrangement: 'carousel' }), false);
  assert.ok(WIDGET_TYPES.list.renderOnChange.includes('config.enlarge'));
  assert.deepEqual(withArrangement({ enlarge: true, columns: '3' }, 'carousel'), {
    columns: '3',
    arrangement: 'carousel',
  });
  assert.deepEqual(withArrangement({ enlarge: true }, 'grid'), {
    enlarge: true,
    arrangement: 'grid',
  });
});
