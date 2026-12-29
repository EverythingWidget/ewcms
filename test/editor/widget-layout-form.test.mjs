import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import widgetLayoutSchema from '../../src/editor/forms/widget-layout.form.schema.json' with { type: 'json' };
import { formSchemaProblems, widgetFormSchema } from '../../src/editor/forms/schema.js';
import { BUILTIN_WIDGETS, registerWidgets, WIDGET_TYPES } from '../../src/widgets/index.js';
import { layoutOptions } from '../../src/editor/lib/widget-layout.js';
import { placementOf } from '../../src/render/layout/place.js';
import { labelOf } from '../../src/render/content/schemas.js';

const F = 'pages/pag-home.json';

const page = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections: [{ id: 'sec-a', widgets: [widget] }],
});

let Form;
let mount;
let unmount;
let flushSync;
let createLive;

before(async () => {
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});

after(() => {
  cleanup();
});

function mountListLayout(config = {}) {
  const widget = { id: 'wdg-list', type: 'list', config };
  const store = createStore();
  store.load({ [F]: page(widget) });
  const live = createLive(store);
  const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], F);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: {
      schema,
      live,
      tab: 'layout',
      transient: true,
      context: { widget, shown: { col: 1, span: 1, row: 1, cols: 120 }, shownRows: 1 },
    },
  });
  flushSync();
  return {
    store,
    target,
    done() {
      unmount(app);
      target.remove();
    },
  };
}

const renderedLabels = (el) =>
  [...el.querySelectorAll('.field__label')].map((node) => {
    const copy = node.cloneNode(true);
    for (const n of copy.querySelectorAll('.info-help__describedby')) n.remove();
    return copy.textContent.trim();
  });

const CAROUSEL_LABELS = [
  'Counter',
  'Thumbnails',
  'Arrows',
  'Credit',
  'Slide ratio',
  'Also as a grid',
  'Open slide from #n',
  'Visible slides',
  'Phone visible slides',
];

test('widget-layout.form.schema.json lists the shared Layout fields in order and passes validation', () => {
  assert.deepEqual(formSchemaProblems(widgetLayoutSchema), []);
  assert.deepEqual(
    widgetLayoutSchema.fields.map((f) => f.info || f.action || f.form || f.pointer),
    [
      '/size',
      '/layout',
      'widget-link',
      'detach-widget',
      'widget-layout-options',
      '/box',
      '/place',
      'bring-forward',
      'send-backward',
      '/showOn',
    ],
  );
  assert.deepEqual(
    widgetLayoutSchema.fields.filter((f) => f.label).map((f) => f.label),
    ['Size', 'Position', 'Content box', 'Placement', 'Show on'],
  );
});

test('widgetFormSchema Layout tab keeps the same fields, labels and order for every built-in widget', () => {
  for (const def of BUILTIN_WIDGETS) {
    const widget = { ...(structuredClone(def.defaults || {})), type: def.type, id: 'wdg-a' };
    const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], F);
    assert.deepEqual(formSchemaProblems(schema), [], def.type);
    const layout = schema.tabs.find((t) => t.id === 'layout').fields;
    const p = placementOf(def);
    const expected = [
      ...(def.size !== false ? [['/size', 'Size'], ['/layout', 'Position']] : []),
      ['widget-link', undefined],
      ['detach-widget', undefined],
      ...layoutOptions(def).map((c) => ['/config/' + c.key, c.label ?? labelOf(c.key)]),
      ...(p?.box ? [['/box', 'Content box']] : []),
      ...(p ? [['/place', 'Placement']] : []),
      ['bring-forward', undefined],
      ['send-backward', undefined],
      ['/showOn', 'Show on'],
    ];
    assert.deepEqual(
      layout.map((f) => [f.info || f.action || f.pointer, f.label]),
      expected,
      def.type,
    );
  }
});

test('widgetFormSchema leaves out Size and Position when a widget type has size: false', () => {
  const type = 'nosize-test-309';
  registerWidgets([{ type, label: 'No size', size: false, renderOnChange: [], render: () => '' }], 'test');
  try {
    const schema = widgetFormSchema({ id: 'wdg-ns', type }, ['sections', 0, 'widgets', 0], F);
    const layout = schema.tabs.find((t) => t.id === 'layout').fields;
    assert.deepEqual(
      layout.map((f) => f.info || f.action || f.pointer),
      ['widget-link', 'detach-widget', 'bring-forward', 'send-backward', '/showOn'],
    );
  } finally {
    delete WIDGET_TYPES[type];
  }
});

test('a list widget with arrangement carousel shows the carousel settings and hides Click to enlarge and Viewer background', () => {
  const { target, done } = mountListLayout({ arrangement: 'carousel' });
  try {
    const labels = renderedLabels(target);
    for (const label of CAROUSEL_LABELS) assert.ok(labels.includes(label), label);
    assert.ok(!labels.includes('Click to enlarge'));
    assert.ok(!labels.includes('Viewer background'));
  } finally {
    done();
  }
});

test('a non-carousel list widget shows Click to enlarge, and shows Viewer background only when Click to enlarge is on', () => {
  const { store, target, done } = mountListLayout({ arrangement: 'grid' });
  try {
    let labels = renderedLabels(target);
    assert.ok(labels.includes('Click to enlarge'));
    assert.ok(!labels.includes('Viewer background'));
    for (const label of CAROUSEL_LABELS) assert.ok(!labels.includes(label), label);

    store.set(F, '/sections/0/widgets/0/config/enlarge', true, { source: 'panel' });
    flushSync();
    labels = renderedLabels(target);
    assert.ok(labels.includes('Click to enlarge'));
    assert.ok(labels.includes('Viewer background'));

    store.set(F, '/sections/0/widgets/0/config/arrangement', 'carousel', { source: 'panel' });
    flushSync();
    labels = renderedLabels(target);
    assert.ok(!labels.includes('Click to enlarge'));
    assert.ok(!labels.includes('Viewer background'));
    for (const label of CAROUSEL_LABELS) assert.ok(labels.includes(label), label);
  } finally {
    done();
  }
});
