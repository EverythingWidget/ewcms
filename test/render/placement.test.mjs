import { test } from 'node:test';
import assert from 'node:assert/strict';
import { widgetClass, widgetVars } from '../../src/render/layout/index.js';
import {
  PLACES,
  alignOf,
  checkPlacement,
  fillOf,
  placeOfBox,
  placementOf,
  placesOf,
} from '../../src/render/layout/place.js';

const w = (type, extra = {}) => ({
  id: 'wdg-1',
  type,
  layout: { base: { col: 1, span: 10, row: 1 } },
  ...extra,
});

test('placement per type: button 3 x 3 with Fit | Fill, text one column, image media', () => {
  assert.deepEqual(placementOf('button'), {
    axes: 'both',
    box: true,
    fill: false,
    place: 'left top',
    media: false,
  });
  const t = placementOf('text');
  assert.equal(t.axes, 'v');
  assert.equal(t.box, false);
  assert.deepEqual(
    placesOf(t).map(([v]) => v),
    ['top', 'center', 'bottom'],
  );
  const image = placementOf('image');
  assert.equal(image.media, true);
  assert.equal(image.fill, true);
  assert.equal(image.place, 'center');
  assert.equal(PLACES.length, 9);
  assert.equal(PLACES[2][0], 'right top');
  assert.equal(PLACES[4][0], 'center');
  assert.equal(placementOf('list'), null);
});

test('defaults render as before: no class, no variables', () => {
  for (const type of ['button', 'text', 'image']) {
    assert.doesNotMatch(widgetClass(w(type)), /placed|fill/);
    assert.doesNotMatch(widgetVars(w(type)), /--ph|--pv|--fit|--pos/);
  }
});

test('button: Fit placed by --ph / --pv, Fill stretched', () => {
  const fit = w('button', { place: 'right bottom' });
  assert.match(widgetClass(fit), / wgt--placed$/);
  assert.match(widgetVars(fit), /;--ph:end;--pv:end;/);
  const fill = w('button', { box: 'fill' });
  assert.equal(fillOf(fill), true);
  assert.match(widgetClass(fill), / wgt--placed wgt--fill$/);
  assert.match(widgetVars(w('button', { place: 'center' })), /;--ph:center;--pv:center;/);
});

test('text: vertical only, never Fill', () => {
  const t = w('text', { place: 'bottom' });
  assert.match(widgetClass(t), / wgt--placed wgt--place-v$/);
  assert.match(widgetVars(t), /;--pv:end;/);
  assert.doesNotMatch(widgetVars(t), /--ph/);
  assert.equal(fillOf(w('text', { box: 'fill' })), false);
  assert.equal(placeOfBox(w('text', { place: 'left top' })), 'top');
});

test('image: Fill cover, Fit contain, the place its object-position', () => {
  assert.match(
    widgetVars(w('image', { box: 'fit', place: 'left top' })),
    /;--fit:contain;--pos:left top/,
  );
  assert.match(
    widgetVars(w('image', { place: 'right center' })),
    /;--fit:cover;--pos:right center/,
  );
  assert.doesNotMatch(widgetClass(w('image', { box: 'fit' })), /placed/);
  assert.match(
    widgetVars(w('image', { box: 'nope', place: 'x;color:red' })),
    /;--fit:cover;--pos:center/,
  );
});

test('align and checks', () => {
  assert.deepEqual(alignOf('left bottom'), { h: 'start', v: 'end' });
  assert.deepEqual(alignOf('center'), { h: 'center', v: 'center' });
  assert.deepEqual(checkPlacement(w('button', { box: 'fill', place: 'center' })), []);
  assert.equal(checkPlacement(w('button', { box: 'hug' })).length, 1);
  assert.equal(checkPlacement(w('text', { box: 'fill' })).length, 1);
  assert.equal(checkPlacement(w('text', { place: 'left top' })).length, 1);
  assert.equal(checkPlacement(w('list', { place: 'center' })).length, 1);
});

test('Button Text: Wrap | Clip in the Layout tab; Wrap a class, Clip (unset) as before', async () => {
  const { button } = await import('../../src/widgets/button/index.js');
  const { layoutOptions } = await import('../../src/editor/lib/widget-layout.js');
  const { checkContent } = await import('../../src/render/check/validate.js');
  const opt = button.config.find((c) => c.key === 'textOverflow');
  assert.deepEqual(
    { label: opt.label, type: opt.type, tab: opt.tab, default: opt.default, options: opt.options },
    {
      label: 'Text',
      type: 'seg',
      tab: 'layout',
      default: 'clip',
      options: [
        ['wrap', 'Wrap'],
        ['clip', 'Clip'],
      ],
    },
  );
  assert.deepEqual(
    layoutOptions('button').map((c) => c.key),
    ['textOverflow'],
  );
  const ctx = { routes: [], sources: {} };
  const html = (config) => button.render({ label: 'Go', config }, ctx, { ed: () => '' });
  assert.match(html({ textOverflow: 'wrap' }), /\bbuttonwidget--wrap\b/);
  for (const config of [{}, { textOverflow: 'clip' }])
    assert.doesNotMatch(html(config), /\bbuttonwidget--wrap\b/);
  const { newWidget, newSection } = await import('../../src/render/layout/index.js');
  const ids = new Set();
  const w = newWidget('button', ids);
  const page = (v) => ({
    version: 1,
    kind: 'page',
    id: 'pag-bt01',
    sections: [newSection(ids, [{ ...w, config: { ...w.config, textOverflow: v } }])],
  });
  for (const v of ['wrap', 'clip'])
    assert.deepEqual(checkContent('pages/pag-xpage.json', page(v)), []);
  assert.match(
    checkContent('pages/pag-xpage.json', page('ellipsis')).join('; '),
    /config\.textOverflow.*one of wrap, clip/,
  );
});

test('Button Text: Clip, the default, writes no textOverflow (Wrap writes wrap)', async () => {
  const { layoutOptions } = await import('../../src/editor/lib/widget-layout.js');
  const { widgetFormSchema } = await import('../../src/editor/forms/schema.js');
  const { writeFormField } = await import('../../src/editor/forms/write/index.js');
  const { createStore } = await import('../../src/editor/store.js');
  const { createLive } = await import('../../src/editor/svelte/state/live.svelte.js');
  const file = 'pages/pag-xpage.json';
  const base = ['sections', 0, 'widgets', 0];
  const root = '/sections/0/widgets/0';

  const makeLive = (type, config = {}) => {
    const store = createStore();
    store.load({
      [file]: {
        version: 1,
        kind: 'page',
        id: 'pag-xpage',
        sections: [{ id: 'sec-a', widgets: [{ id: 'wdg-a', type, config }] }],
      },
    });
    return createLive(store);
  };

  const live = makeLive('button', { textOverflow: 'wrap' });
  const btnSchema = widgetFormSchema(live.get(file, root), base, file);
  const textOverflowField = btnSchema.tabs
    .find((t) => t.id === 'layout')
    .fields.find((f) => f.pointer === '/config/textOverflow');
  const fieldWithPtr = { ...textOverflowField, file, ptr: root + textOverflowField.pointer };
  writeFormField(live, fieldWithPtr, 'clip');
  assert.equal(live.get(file, root + '/config/textOverflow'), undefined);
  writeFormField(live, fieldWithPtr, 'wrap');
  assert.equal(live.get(file, root + '/config/textOverflow'), 'wrap');

  for (const type of ['button', 'list', 'text', 'image', 'form']) {
    for (const c of layoutOptions(type).filter((o) => o.type === 'seg' && o.default)) {
      const other = c.options.map(([v]) => v).find((v) => v !== c.default);
      const l = makeLive(type, other !== undefined ? { [c.key]: other } : {});
      const schema = widgetFormSchema(l.get(file, root), base, file);
      const f = schema.tabs
        .find((t) => t.id === 'layout')
        .fields.find((x) => x.pointer === '/config/' + c.key);
      if (!f) continue;
      writeFormField(l, { ...f, file, ptr: root + f.pointer }, c.default);
      assert.equal(l.get(file, root + '/config/' + c.key), undefined, `${type} ${c.key}`);
    }
  }
});
