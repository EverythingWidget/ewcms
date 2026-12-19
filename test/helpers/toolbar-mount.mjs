import { fileURLToPath } from 'node:url';
import { readContentDir } from '../../src/cli/content.mjs';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from './dom.mjs';
import { fakeBridge } from './editor-fakes.mjs';

export const SITE_B = fileURLToPath(new URL('../fixtures/site-b', import.meta.url));
export { cleanup };

const fileOf = (store, id) =>
  Object.keys(store.current).find((f) =>
    store.current[f]?.sections?.some((s) => s.widgets?.some((w) => w.id === id)),
  );

async function site({ path, id, files }) {
  const store = createStore();
  store.load({ ...readContentDir(SITE_B), ...files });
  const { createLive } = await loadModule('state/live.svelte.js');
  return { store, live: createLive(store), file: fileOf(store, id), bridge: fakeBridge({ path }) };
}

export async function mountToolbar({ path, id, files = {}, rich = null, doc = null }) {
  const store = createStore();
  store.load({ ...readContentDir(SITE_B), ...files });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { ui } = await loadModule('state/ui.svelte.js');
  const file = fileOf(store, id);
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
  Object.assign(ui, {
    mode: 'edit',
    path,
    widget: id,
    target: { kind: 'page', path, file },
    rich: rich && { widget: id, line: 0, style: 'paragraph', ...rich },
  });
  const bridge = fakeBridge({ path });
  bridge.doc = doc;
  const edits = [];
  Object.assign(bridge, {
    onFrame: () => () => {},
    toolbarSide: () => {},
    holdRich: () => {},
    releaseRich: () => {},
    selectLink: () => {},
    editWidget: () => {},
    richApply(fn, ref) {
      const body = structuredClone(store.get(ref.file, ref.ptr));
      const sel = rich?.range ?? { from: { line: 0, at: 0 }, to: { line: 0, at: 0 } };
      const out = fn(body, sel);
      if (out?.body) {
        store.set(ref.file, ref.ptr, out.body, { source: 'preview' });
        edits.push(out);
      }
    },
  });
  const { Component, mount, flushSync } = await load('widgets/WidgetToolbar.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, bridge } });
  flushSync();
  const q = (sel) => target.querySelector(sel);
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  const bodyOf = () => {
    const sections = store.current[file].sections;
    const at = sections.findIndex((s) => s.widgets?.some((w) => w.id === id));
    return sections[at].widgets.find((w) => w.id === id).body;
  };
  return { target, store, live, ui, file, edits, q, click, flushSync, bodyOf };
}

export async function mountInspector({ path, id, files = {}, doc = null }) {
  const { store, live, file, bridge } = await site({ path, id, files });
  bridge.doc = doc;
  const { ui } = await loadModule('state/ui.svelte.js');
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
  Object.assign(ui, { mode: 'edit', path, widget: id, target: { kind: 'page', path, file } });
  const { contentGroups } = await import('../../src/editor/svelte/fields/content-groups.js');
  const g = contentGroups(store, { editFields: () => [] }, ui.target).find((x) => x.id === id);
  const { Component, mount, flushSync } = await load('widgets/WidgetInspector.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: { bare: true, g, live, bridge, sourceIds: [], onsource: () => {}, onback: () => {} },
  });
  flushSync();
  return { target, store, live, ui, bridge, flushSync };
}
