import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';

let mount;
let unmount;
let flushSync;
let Form;
let createLive;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});
after(cleanup);

const FILE = 'pages/pag-home.json';
const SECTION = 'sec-t338';
const bridge = { doc: null, editFields: () => [] };

function pageStore(widgets) {
  const store = createStore();
  store.load({
    [FILE]: { version: 1, kind: 'page', id: 'pag-t338', sections: [{ id: SECTION, widgets }] },
    'theme.json': { version: 1 },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  return store;
}

function mountWidget(store, widget) {
  const live = createLive(store);
  const schema = widgetFormSchema(widget, ['sections', SECTION, 'widgets', widget.id], FILE);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, bridge, sourceIds: [], tab: 'content', transient: true },
  });
  flushSync();
  return {
    target,
    live,
    done: () => {
      unmount(app);
      target.remove();
    },
  };
}

const labelsOf = (root) =>
  [...root.querySelectorAll('.field__label')].map((el) => el.textContent.trim());

const fieldByLabel = (root, label) =>
  [...root.querySelectorAll('.field')].find(
    (f) => f.querySelector('.field__label')?.textContent.trim() === label,
  );

test('#338: Form renders and edits button content settings from the widget schema', () => {
  const widget = { id: 'wdg-bt338', type: 'button', label: 'Go', config: {} };
  const store = pageStore([structuredClone(widget)]);
  const m = mountWidget(store, widget);
  try {
    assert.deepEqual(labelsOf(m.target), ['Source', 'Link', 'Style', 'Icon', 'Label']);
    const styleField = fieldByLabel(m.target, 'Style');
    const radio = [...styleField.querySelectorAll('[role="radio"]')].find(
      (b) => b.textContent.trim() === 'Secondary',
    );
    assert.ok(radio, 'Secondary option exists');
    radio.click();
    flushSync();
    assert.equal(store.current[FILE].sections[0].widgets[0].config.style, 'secondary');
  } finally {
    m.done();
  }
});

test('#338: Form honors when visibility on content settings', () => {
  const widget = { id: 'wdg-w338', type: 'divider', config: {} };
  const store = pageStore([widget]);
  const m = mountWidget(store, widget);
  try {
    assert.ok(labelsOf(m.target).includes('Direction'));
    assert.ok(labelsOf(m.target).includes('Color'));
  } finally {
    m.done();
  }
});

test('Icon and Divider Color options show role swatches', () => {
  for (const type of ['icon', 'divider']) {
    const widget = { id: `wdg-${type}`, type, config: {} };
    const store = pageStore([widget]);
    const m = mountWidget(store, widget);
    try {
      const color = fieldByLabel(m.target, 'Color');
      assert.ok(color, `${type} Color field`);
      const swatches = color.querySelectorAll('.segmented-control__swatch');
      assert.ok(swatches.length >= 2, `${type} Color options show swatches`);
    } finally {
      m.done();
    }
  }
});
