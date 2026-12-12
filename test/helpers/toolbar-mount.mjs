// Mounts the real widget toolbar (src/editor/svelte/widgets/WidgetToolbar.svelte) in linkedom on
// fixture site-b, for the behaviour tests of its menus and buttons: the Property menu (#97, #99)
// and the text toolbar (#103). Edits to the text go to `edits`: the toolbar hands them to the
// preview (bridge.richApply); here they are run on the widget's body, as the preview would.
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

/**
 * The toolbar of widget `id` on the page at `path`. `files` change the site's files first;
 * `rich` is the text edit state (the toolbar's buttons that need an open text).
 */
// the sandbox page of the toolbar tests: the widget's file, the store and the preview bridge
async function site({ path, id, files }) {
  const store = createStore();
  store.load({ ...readContentDir(SITE_B), ...files });
  const { createLive } = await loadModule('state/live.svelte.js');
  return { store, live: createLive(store), file: fileOf(store, id), bridge: fakeBridge({ path }) };
}

export async function mountToolbar({ path, id, files = {}, rich = null }) {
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
      disconnect() {}
    },
    CSS: { escape: (s) => s },
    // the Property button's title has `{name}` in it: Svelte reads it as the browser's window.name
    name: '',
  });
  Object.assign(ui, {
    mode: 'edit',
    path,
    widget: id,
    target: { kind: 'page', path, file },
    rich: rich && { widget: id, line: 0, style: 'paragraph', ...rich },
  });
  const bridge = fakeBridge({ path });
  const edits = [];
  Object.assign(bridge, {
    onFrame: () => () => {},
    toolbarSide: () => {},
    holdRich: () => {},
    releaseRich: () => {},
    selectLink: () => {},
    editWidget: () => {},
    // the preview applies the edit to the text and shows the result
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

/** The widget's settings (the Content tab and the Layout tab) of widget `id`, as the popup shows them. */
export async function mountInspector({ path, id, files = {} }) {
  const { store, live, file, bridge } = await site({ path, id, files });
  const { ui } = await loadModule('state/ui.svelte.js');
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
    name: '',
  });
  Object.assign(ui, { mode: 'edit', path, widget: id, target: { kind: 'page', path, file } });
  const { contentGroups } = await import('../../src/editor/svelte/fields/content-groups.js');
  const g = contentGroups(store, { editFields: () => [] }, ui.target).find((x) => x.id === id);
  const { Component, mount, flushSync } = await load('widgets/WidgetInspector.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { bare: true, g, live, bridge, sourceIds: [], onsource: () => {}, onback: () => {} } });
  flushSync();
  return { target, store, live, ui, flushSync };
}
