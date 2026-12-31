import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { warnings } from '../helpers/test-layout.mjs';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { bindingProblems } from '../../src/render/layout/bindings.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import {
  carouselOf,
  carouselProblems,
  slideRatioOf,
  withArrangement,
} from '../../src/widgets/list/carousel.js';
import {
  carouselClient,
  carouselKey,
  showSlide,
  slideFromHash,
  visibleNow,
} from '../../src/widgets/list/carousel-client.js';
import { creditText } from '../../src/render/helpers.js';
import { sourcePage } from '../../src/widgets/data.js';
import { SITE_A, withImage } from '../fixtures/index.mjs';
import { template } from '../helpers/grid-helper.mjs';

const listScss = fileURLToPath(new URL('../../src/widgets/list/style.scss', import.meta.url));
const listCss = execFileSync(
  process.execPath,
  ['-e', `process.stdout.write(require('sass').compile(${JSON.stringify(listScss)}).css)`],
  { encoding: 'utf8' },
);

const base = withImage(loadContent(SITE_A));
const noor = base.sources.people[0];

const personTpl = (inner = {}) =>
  template({
    name: 'Person',
    preview: { from: 'people' },
    clickable: false,
    widgets: [
      {
        id: 'wdg-back',
        type: 'button',
        role: 'back',
        label: [{ t: '← People' }],
        config: { link: [{ property: 'back' }] },
        layout: { base: { col: 1, span: 40, row: 1 } },
      },
      {
        id: 'wdg-titl',
        type: 'text',
        role: 'title',
        body: [{ style: 'heading', text: [{ property: 'title' }] }],
        layout: { base: { col: 1, span: 36, row: 1, link: { to: 'wdg-back', gap: 4 } } },
      },
      {
        id: 'wdg-phot',
        type: 'list',
        role: 'images',
        source: { mode: 'property', property: 'images' },
        config: { template: 'preset:image', arrangement: 'carousel', ...inner },
        layout: { base: { col: 41, span: 80, row: 1, link: { to: 'wdg-back', gap: 4 } } },
      },
    ],
  });

let n = 0;
function render({
  config = {},
  tpl = null,
  source = { mode: 'item', from: 'people', id: noor.id },
} = {}) {
  const ctx0 = { ...base, templates: { ...base.templates, ...(tpl ? { 'tpl-pers': tpl } : {}) } };
  const { routes } = buildRoutes(ctx0);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: `wdg-ca${String(++n).padStart(3, '0')}`, source };
  widget.config = { ...w.config, columns: '1', ...config };
  const ctx = { ...ctx0, route: page, routes, curtains: {} };
  const [html, seen] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  const { document, window } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { el: document.querySelector('.wgt--list'), seen, document, window };
}
const imagesCarousel = (config = {}) =>
  render({
    config: {
      template: 'preset:image',
      arrangement: 'carousel',
      ...config,
    },
    source: { mode: 'all', from: 'people' },
  });

test('accessibility: a labelled carousel region, "n of total" slides, others inert, buttons', () => {
  const { el } = imagesCarousel({ thumbnails: 'numbers' });
  const car = el.querySelector('[data-carousel]');
  assert.equal(car.getAttribute('role'), 'region');
  assert.equal(car.getAttribute('aria-roledescription'), 'Carousel');
  assert.ok(car.getAttribute('aria-label'));
  assert.equal(car.getAttribute('tabindex'), '0');
  const slides = [...car.querySelectorAll('.car__slide')];
  assert.equal(slides.length, base.sources.people.length);
  slides.forEach((s, i) => {
    assert.equal(s.getAttribute('aria-label'), `${i + 1} of ${slides.length}`);
    assert.equal(s.getAttribute('aria-roledescription'), 'Slide');
    assert.equal(s.hasAttribute('inert'), i > 0);
  });
  for (const b of car.querySelectorAll('.car__arrow, .car__thumb'))
    assert.equal(b.tagName, 'BUTTON');
  const thumbs = [...car.querySelectorAll('.car__thumb')];
  assert.equal(thumbs[0].getAttribute('aria-current'), 'true');
  assert.ok(!thumbs[1].hasAttribute('aria-current'));
  assert.equal(car.querySelector('.car__counter').getAttribute('aria-live'), 'polite');
  assert.equal(el.getAttribute('data-arrangement'), 'carousel');
});

test('settings: counter, arrows, thumbnails none, the fixed slide ratio', () => {
  const { el } = imagesCarousel({
    counter: false,
    arrows: false,
    thumbnails: 'none',
    slideRatio: '3/2',
  });
  assert.equal(el.querySelector('.car__counter'), null);
  assert.equal(el.querySelector('.car__arrow'), null);
  assert.equal(el.querySelector('.car__thumbs'), null);
  assert.match(el.querySelector('.car__stage').getAttribute('style'), /--car-ratio:3 \/ 2/);
  const ctx = base;
  const items = noor.images.map((image) => ({ image }));
  assert.match(slideRatioOf(ctx, 'auto', items), /^\d\.\d{4}$/);
  assert.deepEqual(carouselOf({}), {
    counter: true,
    thumbnails: 'images',
    arrows: true,
    credit: true,
    slideRatio: 'auto',
    alsoGrid: false,
    deepLink: false,
  });
});

test('keys only when the carousel has focus: ← → Home End, G with alsoGrid', () => {
  assert.equal(carouselKey('ArrowRight', 0, 4), 1);
  assert.equal(carouselKey('ArrowLeft', 0, 4), 3);
  assert.equal(carouselKey('Home', 2, 4), 0);
  assert.equal(carouselKey('End', 0, 4), 3);
  assert.equal(carouselKey('g', 0, 4), null);
  assert.equal(carouselKey('g', 0, 4, { alsoGrid: true }), 'grid');
  assert.equal(carouselKey('ArrowRight', 0, 4, { mode: 'grid' }), null);
  const { el, document, window } = imagesCarousel({ alsoGrid: true });
  globalThis.location = { hash: '', pathname: '/about/', search: '' };
  globalThis.history = { state: null, replaceState() {} };
  const car = el.querySelector('[data-carousel]');
  const stop = carouselClient(car);
  const key = (target, k) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = k;
    target.dispatchEvent(e);
  };
  key(document.body, 'ArrowRight');
  assert.equal(car.dataset.index ?? '0', '0');
  key(car, 'ArrowRight');
  assert.equal(car.dataset.index, '1');
  assert.equal(car.querySelector('[data-car-current]').textContent, '02');
  assert.ok(car.querySelectorAll('.car__slide')[0].hasAttribute('inert'));
  assert.ok(!car.querySelectorAll('.car__slide')[1].hasAttribute('inert'));
  assert.equal(car.querySelectorAll('.car__thumb')[1].getAttribute('aria-current'), 'true');
  key(car, 'g');
  assert.equal(car.dataset.view, 'grid');
  assert.equal(car.querySelector('[data-car-grid]').hidden, false);
  key(car, 'G');
  assert.equal(car.dataset.view, 'carousel');
  stop();
});

test('deep link: #3 opens slide 3; moving writes the hash; one deep-linked List per page', () => {
  assert.equal(slideFromHash('#3', 4), 2);
  assert.equal(slideFromHash('#9', 4), null);
  assert.equal(slideFromHash('#noor', 4), null);
  const { el, window } = imagesCarousel({ deepLink: true });
  const car = el.querySelector('[data-carousel]');
  assert.ok(car.hasAttribute('data-deep-link'));
  const written = [];
  globalThis.location = { hash: '#3', pathname: '/about/', search: '' };
  globalThis.history = { state: null, replaceState: (s, t, u) => written.push(u) };
  globalThis.window = window;
  const stop = carouselClient(car);
  assert.equal(car.dataset.index, '2');
  car.querySelector('[data-car-next]').dispatchEvent(new window.Event('click'));
  assert.deepEqual(written, ['#4']);
  stop();
  delete globalThis.window;
  const list = (id) => ({
    id,
    type: 'list',
    source: { mode: 'all', from: 'people' },
    config: { template: 'preset:image', arrangement: 'carousel', deepLink: true },
  });
  const content = {
    ...base,
    pages: { x: { sections: [{ id: 'sec-aaaa', widgets: [list('wdg-aaaa'), list('wdg-bbbb')] }] } },
  };
  const out = bindingProblems(content, { types: WIDGET_TYPES });
  assert.ok(out.some((p) => /one List per page opens a slide/.test(p.message)));
});

test('credits: an image item gets {credit} and {creditUrl} from images.json; empty hides it', () => {
  const { el } = imagesCarousel();
  const car = el.querySelector('[data-carousel]');
  const first = base.sources.people[0];
  const cr = base.images[first.cover]?.credit;
  assert.ok(cr, 'the fixture image has a credit');
  const slide = car.querySelector('.car__slide');
  const credit = car.querySelector('[data-car-credit]');
  assert.equal(credit.textContent, slide.dataset.credit);
  assert.equal(slide.dataset.credit, creditText(cr));
  assert.equal(credit.getAttribute('href'), cr.source);
  assert.equal(credit.getAttribute('target'), '_blank');
  slide.dataset.credit = '';
  slide.dataset.creditUrl = '';
  showSlide(car, 0);
  assert.equal(credit.textContent, '');
  assert.equal(credit.getAttribute('tabindex'), '-1');
  const { el: off } = imagesCarousel({ credit: false });
  assert.equal(off.querySelector('[data-car-credit]'), null);
});

test('the person template: {back}, a carousel of the images beside the title on the grid', () => {
  const t = personTpl({ alsoGrid: true });
  assert.deepEqual(checkContent('templates/tpl-pers.json', t), []);
  const { el, seen } = render({ config: { template: 'tpl-pers' }, tpl: t });
  assert.deepEqual(seen, []);
  const back = el.querySelector('a.li__back');
  assert.ok(back, 'a back button');
  assert.equal(back.getAttribute('href'), sourcePage(base, 'people'));
  assert.ok(back.getAttribute('href'));
  const car = el.querySelector('.sec--item > .wgt[data-tw="wdg-phot"] [data-carousel]');
  assert.ok(car, 'the carousel on the item grid');
  assert.equal(el.querySelector('[data-tw="wdg-phot"]').getAttribute('data-link'), 'wdg-back 4');
  assert.equal(car.querySelectorAll('.car__slide').length, noor.images.length);
  assert.equal(car.querySelectorAll('.car__thumb img').length, noor.images.length);
  assert.ok(car.querySelector('[data-car-grid] .list__items'));
});

test("an item's own back wins over {back}", () => {
  const t = personTpl();
  const people = base.sources.people.map((p, i) => (i ? p : { ...p, back: '/elsewhere/' }));
  const content = { ...base, sources: { ...base.sources, people } };
  const ctx0 = { ...content, templates: { ...content.templates, 'tpl-pers': t } };
  const { routes } = buildRoutes(ctx0);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    id: 'wdg-cab1',
    source: { mode: 'item', from: 'people', id: noor.id },
    config: { ...w.config, template: 'tpl-pers' },
  };
  const [html] = warnings(() =>
    renderSections({ ...ctx0, route: page, routes, curtains: {} }, page, 'pages/pag-tpage.json', [
      newSection(ids, [widget]),
    ]),
  );
  assert.match(html, /href="\/elsewhere\/"/);
});

test('checks: values, carousel keys refused with Grid, opens, nesting, thumbnails warning', () => {
  assert.deepEqual(carouselProblems({ arrangement: 'carousel', counter: false }), []);
  assert.match(carouselProblems({ arrangement: 'spin' }).join(), /"grid" or "carousel"/);
  assert.match(
    carouselProblems({ arrangement: 'carousel', thumbnails: 'big' }).join(),
    /thumbnails must be/,
  );
  assert.match(
    carouselProblems({ arrangement: 'grid', counter: true }).join(),
    /a Carousel setting/,
  );
  assert.match(carouselProblems({ counter: true }).join(), /a Carousel setting/);
  assert.deepEqual(withArrangement({ arrangement: 'carousel', counter: false, gap: 1 }, 'grid'), {
    arrangement: 'grid',
    gap: 1,
  });
  assert.match(
    checkContent('templates/tpl-pers.json', personTpl({ slideRatio: '1/1' })).join(),
    /slideRatio must be/,
  );
  const list = (template, extra = {}) => ({
    id: 'wdg-aaaa',
    type: 'list',
    source: { mode: 'all', from: 'people' },
    config: { template, arrangement: 'carousel', ...extra },
  });
  const probs = (templates, w) =>
    bindingProblems(
      { ...base, templates, pages: { x: { sections: [{ id: 'sec-aaaa', widgets: [w] }] } } },
      { types: WIDGET_TYPES },
    ).map((p) => p.message);
  assert.ok(
    probs({ 'tpl-pers': personTpl() }, list('tpl-pers')).some((m) =>
      /no carousel inside a carousel/.test(m),
    ),
  );
  const opens = template({
    name: 'Opens',
    clickable: false,
    widgets: [{ id: 'wdg-dets', type: 'details', config: { template: 'tpl-pers' } }],
  });
  assert.ok(
    probs({ 'tpl-open': opens }, list('tpl-open')).some((m) => /can't use items that open/.test(m)),
  );
  const noImage = template({
    name: 'No image',
    widgets: [{ type: 'text', body: [{ style: 'label', text: [{ property: 'title' }] }] }],
  });
  const out = bindingProblems(
    {
      ...base,
      templates: { 'tpl-noph': noImage },
      pages: { x: { sections: [{ id: 'sec-aaaa', widgets: [list('tpl-noph')] }] } },
    },
    { types: WIDGET_TYPES },
  );
  assert.ok(out.some((p) => p.level === 'warn' && /thumbnails: "images"/.test(p.message)));
});

test('the editor: Arrangement Grid / Carousel and the carousel rows, shown only with Carousel', () => {
  const cfg = WIDGET_TYPES.list.config;
  const rows = cfg.filter((c) => c.when && c.key !== 'enlarge' && c.key !== 'enlargeBackground');
  assert.deepEqual(
    rows.map((c) => c.label),
    [
      'Counter',
      'Thumbnails',
      'Arrows',
      'Credit',
      'Slide ratio',
      'Also as a grid',
      'Open slide from #n',
      'Visible slides',
      'Phone visible slides',
    ],
  );
  for (const r of rows) {
    assert.deepEqual(r.when, { pointer: '/config/arrangement', is: 'carousel' });
    assert.equal(r.disabledWhen, undefined);
  }
});

test('a button label of typed text only ([{ t }]) shows that text, not "[object Object]"', async () => {
  const { el } = render({ tpl: personTpl(), config: { template: 'tpl-pers' } });
  const btn = el.querySelector('.li__back .btn, .btn');
  assert.ok(btn, 'the back button');
  assert.match(btn.textContent, /← People/);
  assert.doesNotMatch(el.innerHTML, /object Object/);
  const { resolve } = await import('../../src/render/layout/bindings.js');
  assert.equal(resolve([{ t: 'a' }, { t: 'b' }], { def: { type: 'text' } }), 'ab');
  const list = [{ t: 'x' }];
  assert.deepEqual(resolve(list, { def: { type: 'text', list: { t: 'text' } } }), list);
});

test('visible slides: the track carries the counts; omitted or 1 keeps today\'s HTML', () => {
  const ids = (c) => imagesCarousel(c).el.querySelector('[data-carousel]').outerHTML.replace(/wdg-ca\d+/g, 'wdg-ca');
  const plain = ids({});
  assert.equal(ids({ visible: 1, visiblePhone: 1 }), plain);
  assert.ok(!plain.includes('data-car-many'));
  const car = imagesCarousel({ visible: 3, visiblePhone: 2, gap: 2 }).el.querySelector('[data-carousel]');
  const stage = car.querySelector('.car__stage');
  assert.ok(stage.hasAttribute('data-car-many'));
  const style = stage.getAttribute('style');
  assert.match(style, /--car-visible:3/);
  assert.match(style, /--car-visible-phone:2/);
  assert.match(style, /--list-gap:2/);
  const slides = [...car.querySelectorAll('.car__slide')];
  assert.deepEqual(slides.map((s) => s.hasAttribute('inert')), slides.map((_, i) => i >= 3));
  const phoneOnly = imagesCarousel({ visiblePhone: 2 }).el.querySelector('.car__stage');
  assert.match(phoneOnly.getAttribute('style'), /--car-visible:1;--car-visible-phone:2/);
});

test('visible slides: arrows move by one item; the visible slides are not inert; the end stops', () => {
  const { el, window } = imagesCarousel({ visible: 3 });
  globalThis.location = { hash: '', pathname: '/about/', search: '' };
  globalThis.history = { state: null, replaceState() {} };
  const car = el.querySelector('[data-carousel]');
  const stop = carouselClient(car);
  const slides = [...car.querySelectorAll('.car__slide')];
  const n = slides.length;
  assert.ok(n >= 4, 'fixture has enough items');
  const inert = () => slides.map((s) => s.hasAttribute('inert'));
  const next = () => car.querySelector('[data-car-next]').dispatchEvent(new window.Event('click'));
  next();
  assert.equal(car.dataset.index, '1');
  assert.deepEqual(inert(), slides.map((_, i) => i < 1 || i > 3));
  assert.equal(car.querySelector('.car__stage').style.getPropertyValue('--car-at'), '1');
  for (let k = 1; k < n - 1; k++) next();
  assert.equal(car.dataset.index, String(n - 1));
  next();
  assert.equal(car.dataset.index, '0');
  for (let k = 0; k < n - 1; k++) next();
  assert.equal(car.dataset.index, String(n - 1));
  assert.equal(car.querySelector('.car__stage').style.getPropertyValue('--car-at'), String(n - 3));
  assert.deepEqual(inert(), slides.map((_, i) => i < n - 3));
  stop();
});

test('visible slides: check accepts decimals >= 1 and refuses values below 1, NaN, non-numbers and Grid', () => {
  assert.deepEqual(carouselProblems({ arrangement: 'carousel', visible: 3, visiblePhone: 2 }), []);
  assert.deepEqual(carouselProblems({ arrangement: 'carousel', visible: 3.5, visiblePhone: 1.5 }), []);
  for (const bad of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '3', true]) {
    assert.match(carouselProblems({ arrangement: 'carousel', visible: bad }).join(), /visible must be a number of 1 or more/);
    assert.match(carouselProblems({ arrangement: 'carousel', visiblePhone: bad }).join(), /visiblePhone must be a number of 1 or more/);
  }
  assert.match(carouselProblems({ arrangement: 'grid', visible: 2 }).join(), /a Carousel setting/);
  const w = { id: 'wdg-aaaa', type: 'list', source: { mode: 'all', from: 'people' }, config: { template: 'preset:image', arrangement: 'carousel', visible: 0 } };
  const page = (config) => ({ version: 1, kind: 'page', id: 'pag-xpage', sections: [{ id: 'sec-aaaa', widgets: [{ ...w, config }] }] });
  assert.ok(checkContent('pages/pag-xpage.json', page(w.config)).some((m) => /visible must be a number of 1 or more/.test(m)));
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ ...w.config, visible: 3.5, visiblePhone: 1.5 })), []);
  assert.deepEqual(withArrangement({ arrangement: 'carousel', visible: 3.5, visiblePhone: 1.5 }, 'grid'), { arrangement: 'grid' });
  const visibleRow = WIDGET_TYPES.list.config.find((c) => c.key === 'visible');
  const visiblePhoneRow = WIDGET_TYPES.list.config.find((c) => c.key === 'visiblePhone');
  assert.equal(visibleRow.step, 0.5);
  assert.equal(visiblePhoneRow.step, 0.5);
});

test('visible slides: fractional count peeks the next card in SSR and client navigation', () => {
  const fivePeople = base.sources.people.slice(0, 5);
  while (fivePeople.length < 5) fivePeople.push({ ...base.sources.people[0], id: `per-extra-${fivePeople.length}` });
  const ctx0 = { ...base, sources: { ...base.sources, people: fivePeople } };
  const { routes } = buildRoutes(ctx0);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    id: 'wdg-cafr',
    source: { mode: 'all', from: 'people' },
    config: { ...w.config, columns: '1', template: 'preset:image', arrangement: 'carousel', visible: 3.5, visiblePhone: 1.5, arrows: true },
  };
  const [html] = warnings(() =>
    renderSections({ ...ctx0, route: page, routes, curtains: {} }, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  const { document, window } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  const car = document.querySelector('[data-carousel]');
  const stage = car.querySelector('.car__stage');
  assert.ok(stage.hasAttribute('data-car-many'));
  assert.match(stage.getAttribute('style'), /--car-visible:3\.5/);
  assert.match(stage.getAttribute('style'), /--car-visible-phone:1\.5/);
  const slides = [...car.querySelectorAll('.car__slide')];
  assert.equal(slides.length, 5);
  assert.deepEqual(slides.map((s) => s.hasAttribute('inert')), [false, false, false, false, true]);
  const prevBtn = car.querySelector('[data-car-prev]');
  const nextBtn = car.querySelector('[data-car-next]');
  assert.ok(prevBtn && !prevBtn.disabled);
  assert.ok(nextBtn && !nextBtn.disabled);

  assert.equal(visibleNow(stage, 5), 3.5);
  assert.equal(visibleNow(stage, 2), 2);

  globalThis.location = { hash: '', pathname: '/about/', search: '' };
  globalThis.history = { state: null, replaceState() {} };
  const stop = carouselClient(car);
  const inert = () => slides.map((s) => s.hasAttribute('inert'));
  nextBtn.dispatchEvent(new window.Event('click'));
  assert.equal(car.dataset.index, '1');
  assert.equal(stage.style.getPropertyValue('--car-at'), '1');
  assert.deepEqual(inert(), [true, false, false, false, false]);

  nextBtn.dispatchEvent(new window.Event('click'));
  assert.equal(car.dataset.index, '2');
  assert.equal(stage.style.getPropertyValue('--car-at'), '1.5');
  assert.deepEqual(inert(), [true, false, false, false, false]);

  nextBtn.dispatchEvent(new window.Event('click'));
  assert.equal(car.dataset.index, '3');
  assert.equal(stage.style.getPropertyValue('--car-at'), '1.5');
  assert.deepEqual(inert(), [true, false, false, false, false]);

  prevBtn.dispatchEvent(new window.Event('click'));
  assert.equal(car.dataset.index, '2');
  assert.equal(stage.style.getPropertyValue('--car-at'), '1.5');
  stop();
});

test('compiled CSS: slides are min-width 0 with one minmax(0, 1fr) column and an inline-size container; cards are width 100% and min-width 0', () => {
  const rule = (sel) => {
    const start = listCss.indexOf(`${sel} {`);
    assert.ok(start >= 0, sel);
    return listCss.slice(start, listCss.indexOf('}', start));
  };
  const slide = rule('.car__slide');
  assert.match(slide, /min-width:\s*0/);
  assert.match(slide, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(slide, /container-type:\s*inline-size/);
  const card = rule('.car__slide > .li');
  assert.match(card, /width:\s*100%/);
  assert.match(card, /min-width:\s*0/);
  const many = rule('.car__stage[data-car-many] > .car__slide');
  assert.match(many, /min-width:\s*0/);
});
