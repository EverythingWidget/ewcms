import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';

let mount;
let unmount;
let flushSync;
let Form;
let ContentPanel;
let createLive;
let uiModule;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({ mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ Component: Form } = await load('fields/Form.svelte'));
  ({ Component: ContentPanel } = await load('content/ContentPanel.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  uiModule = await loadModule('ui.svelte.js');
});
after(cleanup);

const F = 'pages/pag-home.json';

function pageStore(widgets) {
  const store = createStore();
  store.load({
    [F]: { version: 1, kind: 'page', id: 'pag-t224', sections: [{ id: 'sec-t224', widgets }] },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  return store;
}

const bridge = { doc: null, editFields: () => [] };

function mountGroup(store, id) {
  const live = createLive(store);
  const widget = store.current[F].sections[0].widgets.find((w) => w.id === id);
  const schema = widgetFormSchema(widget, ['sections', 'sec-t224', 'widgets', id], F);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, bridge, sourceIds: [], tab: 'content', transient: true },
  });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      target.remove();
    },
  };
}

const fieldOf = (root, label) =>
  [...root.querySelectorAll('.field')].find(
    (f) => f.querySelector('.field__label')?.textContent.trim() === label,
  );

for (const [type, id, label, fallback, other] of [
  ['divider', 'wdg-dv224', 'Weight', 'Thin', 'Thick'],
  ['button', 'wdg-bt224', 'Style', 'Primary', 'Secondary'],
]) {
  test(`#224: ${type} ${label} on the Content tab is a segmented control showing its default when unset`, () => {
    const store = pageStore([{ id, type, config: {} }]);
    const m = mountGroup(store, id);
    const field = fieldOf(m.target, label);
    assert.ok(field, `${label} field`);
    assert.equal(field.querySelector('select'), null, 'not a dropdown');
    const group = field.querySelector('[role="radiogroup"]');
    assert.ok(group, 'segmented control');
    const checked = [...group.querySelectorAll('[role="radio"]')].filter(
      (b) => b.getAttribute('aria-checked') === 'true',
    );
    assert.deepEqual(
      checked.map((b) => b.textContent.trim()),
      [fallback],
    );
    const pick = [...group.querySelectorAll('[role="radio"]')].find(
      (b) => b.textContent.trim() === other,
    );
    pick.click();
    flushSync();
    assert.equal(pick.getAttribute('aria-checked'), 'true');
    m.done();
  });
}

test('#224: adding a widget scrolls the preview to the new widget after the preview settles', async () => {
  const { ui, hooks } = uiModule;
  const store = pageStore([]);
  const live = createLive(store);
  ui.target = { kind: 'page', file: F, id: 'pag-t224' };
  ui.mode = 'edit';
  ui.popupShut = true;
  document.defaultView.focus ??= () => {};
  const calls = [];
  let settle;
  const prev = { reveal: hooks.reveal, settled: hooks.settled };
  hooks.reveal = (id) => calls.push(['reveal', id]);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ContentPanel, {
    target,
    props: { live, bridge: { ...bridge, doc: document }, actions: { setPanel() {}, setPageTab() {} } },
  });
  flushSync();
  try {
    const add = target.querySelector('.empty-add');
    assert.ok(add, 'Add widget button');
    add.click();
    flushSync();
    const { argsOf } = await loadModule('dialogs/dialogs.svelte.js');
    const args = argsOf('widgets');
    assert.ok(args?.onpick, 'widget picker opened');
    let settles = 0;
    hooks.settled = () => {
      settles += 1;
      return settles === 1 ? Promise.resolve() : new Promise((r) => (settle = r));
    };
    const picked = args.onpick('divider', args.at);
    await new Promise((r) => setTimeout(r, 0));
    await Promise.resolve();
    const widgets = store.current[F].sections[0].widgets;
    assert.equal(widgets.length, 1, 'divider added');
    assert.deepEqual(
      calls.filter(([k]) => k === 'reveal'),
      [],
      'no reveal before the preview settled',
    );
    assert.equal(typeof settle, 'function', 'waits for the preview to settle after adding');
    settle();
    await picked;
    assert.deepEqual(calls, [['reveal', widgets[0].id]]);
  } finally {
    hooks.reveal = prev.reveal;
    hooks.settled = prev.settled;
    unmount(app);
    target.remove();
  }
});
