import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';

let mount;
let unmount;
let flushSync;
let GroupFields;
let createLive;
let contentGroups;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({ mount, unmount, flushSync } = await load('fields/GroupFields.svelte'));
  ({ Component: GroupFields } = await load('fields/GroupFields.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ contentGroups } = await loadModule('fields/content-groups.js'));
});
after(cleanup);

const FILE = 'pages/pag-home.json';
const SECTION = 'sec-t338';
const bridge = { doc: null, editFields: () => [] };

function pageStore(widgets) {
  const store = createStore();
  store.load({
    [FILE]: { version: 1, kind: 'page', id: 'pag-t338', sections: [{ id: SECTION, widgets }] },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  return store;
}

function schemaGroup(store, widget) {
  const base = `/sections/${SECTION}/widgets/${widget.id}`;
  const schema = widgetFormSchema(widget, ['sections', SECTION, 'widgets', widget.id], FILE);
  const content = schema.tabs.find((t) => t.id === 'content')?.fields || [];
  const fields = content.map((f) => {
    const ptr = base + (f.pointer === '/' ? '' : f.pointer || '');
    return { ...f, file: FILE, ptr, edit: `${FILE}#${ptr}` };
  });
  return { id: widget.id, type: widget.type, file: FILE, base, fields };
}

function mountGroup(store, g) {
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(GroupFields, { target, props: { g, live, bridge, sourceIds: [] } });
  flushSync();
  return {
    target,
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

test('#338: GroupFields renders and edits button settings identically for g.config and g.fields', () => {
  const widget = { id: 'wdg-bt338', type: 'button', label: 'Go', config: {} };

  const configStore = pageStore([structuredClone(widget)]);
  const configGroup = contentGroups(configStore, bridge, { kind: 'page', file: FILE }).find(
    (x) => x.id === widget.id,
  );
  const mConfig = mountGroup(configStore, configGroup);

  const fieldsStore = pageStore([structuredClone(widget)]);
  const fieldsGroup = schemaGroup(fieldsStore, widget);
  const mFields = mountGroup(fieldsStore, fieldsGroup);

  try {
    assert.deepEqual(labelsOf(mConfig.target), ['Link', 'Style', 'Icon', 'Label']);
    assert.deepEqual(labelsOf(mFields.target), ['Source', 'Link', 'Style', 'Icon', 'Label']);

    const pickSecondary = (root) => {
      const styleField = fieldByLabel(root, 'Style');
      const radio = [...styleField.querySelectorAll('[role="radio"]')].find(
        (b) => b.textContent.trim() === 'Secondary',
      );
      assert.ok(radio, 'Secondary option exists');
      radio.click();
      flushSync();
    };

    pickSecondary(mConfig.target);
    pickSecondary(mFields.target);

    assert.equal(configStore.current[FILE].sections[0].widgets[0].config.style, 'secondary');
    assert.equal(fieldsStore.current[FILE].sections[0].widgets[0].config.style, 'secondary');
  } finally {
    mConfig.done();
    mFields.done();
  }
});

test('#338: GroupFields filters non-content config entries and honors when visibility in both paths', () => {
  const base = `/sections/${SECTION}/widgets/wdg-w338`;
  const ptrToggle = `${base}/config/enabledFlag`;
  const ptrConditional = `${base}/config/extraMode`;
  const ptrLayout = `${base}/config/layoutOnly`;
  const ptrGap = `${base}/config/gapOnly`;

  const makeStore = () => pageStore([{ id: 'wdg-w338', type: 'divider', config: {} }]);

  const configStore = makeStore();
  const mConfig = mountGroup(configStore, {
    id: 'wdg-w338',
    file: FILE,
    base,
    fields: [],
    config: [
      { key: 'enabledFlag', label: 'Enable extra', type: 'boolean', ptr: ptrToggle },
      {
        key: 'extraMode',
        label: 'Extra mode',
        type: 'seg',
        default: 'a',
        options: [
          ['a', 'Alpha'],
          ['b', 'Beta'],
        ],
        when: { pointer: '/config/enabledFlag', is: true },
        ptr: ptrConditional,
      },
      { key: 'layoutOnly', label: 'Layout only', type: 'boolean', tab: 'layout', ptr: ptrLayout },
      { key: 'gapOnly', label: 'Gap only', type: 'boolean', tab: 'gap', ptr: ptrGap },
    ],
  });

  const fieldsStore = makeStore();
  const mFields = mountGroup(fieldsStore, {
    id: 'wdg-w338',
    file: FILE,
    base,
    fields: [
      {
        label: 'Enable extra',
        type: 'boolean',
        setting: true,
        file: FILE,
        ptr: ptrToggle,
        edit: `${FILE}#${ptrToggle}`,
      },
      {
        label: 'Extra mode',
        type: 'seg',
        default: 'a',
        options: [
          ['a', 'Alpha'],
          ['b', 'Beta'],
        ],
        when: { pointer: '/config/enabledFlag', is: true },
        setting: true,
        file: FILE,
        ptr: ptrConditional,
        edit: `${FILE}#${ptrConditional}`,
      },
    ],
  });

  try {
    assert.deepEqual(labelsOf(mConfig.target), ['Enable extra']);
    assert.deepEqual(labelsOf(mFields.target), ['Enable extra']);

    for (const [m, store] of [
      [mConfig, configStore],
      [mFields, fieldsStore],
    ]) {
      const toggle = fieldByLabel(m.target, 'Enable extra').querySelector('input[role="switch"]');
      assert.ok(toggle, 'boolean toggle exists');
      toggle.checked = true;
      toggle.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      assert.deepEqual(labelsOf(m.target), ['Enable extra', 'Extra mode']);

      const beta = [...fieldByLabel(m.target, 'Extra mode').querySelectorAll('[role="radio"]')].find(
        (b) => b.textContent.trim() === 'Beta',
      );
      assert.ok(beta, 'Beta option exists');
      beta.click();
      flushSync();
      assert.equal(store.current[FILE].sections[0].widgets[0].config.enabledFlag, true);
      assert.equal(store.current[FILE].sections[0].widgets[0].config.extraMode, 'b');
    }
  } finally {
    mConfig.done();
    mFields.done();
  }
});
