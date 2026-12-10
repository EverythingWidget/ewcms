import './site-widgets.js';
import './styles/editor.scss';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import { mount } from 'svelte';
import { readyFlag } from './lib/page-ready.js';
import App from './svelte/App.svelte';
import {
  ui,
  selectWidgets,
  selectSection,
  hooks,
  previewClicks,
  closePopup,
  openPopup,
  setMode,
} from './svelte/ui.svelte.js';
import { undoToast, toast } from './svelte/toasts.svelte.js';
import { createLive } from './svelte/live.svelte.js';
import { connectMedia } from './svelte/media.svelte.js';
import { connectEditorName } from './lib/editor-name.js';
import { createStore } from './store.js';
import * as source from './source.js';
import { dataLayer } from './data/index.js';
import { createBridge } from './preview-runtime.js';
import { labelFor } from './svelte/content-groups.js';
import { COLS } from '../render/layout/grid.js';
import { MENU_ID, headerRowsOf, placeMenu } from './header-menu.js';
import { targetFile } from './layout-sync.js';
import {
  linkWidget,
  moveWidgets,
  placeWidget,
  setWidget,
  placePhone,
  setSectionRows,
} from './layout-ops.js';
import { createOverlay } from './overlay.js';
import { createPointer } from './preview-pointer.js';
import { createKeys, watchMod } from './keys.js';
import { restoreUi } from './svelte/persist.js';
import editorConfig from 'virtual:editor-config';
import { setContentDir } from '../render/files.js';
import { keepUnsaved, restoreUnsaved } from './keep-unsaved.js';
import { createSaveFlow } from './save-flow.js';
import { createTargetNav } from './target-nav.js';
import { createPreviewSync } from './preview-sync.js';

setContentDir(editorConfig.contentDir);

const startPath = () => location.pathname;

const store = createStore();
const live = createLive(store);
connectMedia(live);
connectEditorName(live);
const bridge = createBridge({
  store,
  labelFor: (p) => labelFor(store, p),
  picked: () => ui.picked,
  hovered: () => ui.hoverEl,
  clicks: previewClicks,
  wake: () => overlay.wake(),
});
const overlay = createOverlay({
  clicks: previewClicks,
  ui,
  draw: () => bridge.drawBoxes(),
  boxed: (node) => bridge.boxed(node),
  afterFrame: () => bridge.framed(),
  onpick(id) {
    selectWidgets(id ? [id] : []);
  },
  onsectionpick(id) {
    selectSection(id);
  },
  onopen(id) {
    selectWidgets([id]);
    if (id !== MENU_ID) openPopup();
  },
  onselect(ids) {
    closePopup();
    selectWidgets(ids);
  },
  ongroupmove(ids, dc, dr, { phone = false, flow = {}, rows = 0 } = {}) {
    if (ids[0] === MENU_ID) return nudgeMenu(dc, dr, flow[MENU_ID]);
    const found = widgetAt(ids[0]);
    if (found) moveWidgets(store, found.file, found.at, ids, dc, dr, { phone, flow, rows });
  },
  onplace(id, pos, { phone = false, flow = {}, rows = 0, size } = {}) {
    if (id === MENU_ID) return void (!phone && placeMenu(store, pos, headerRowsOf(bridge.doc)));
    const found = widgetAt(id);
    if (!found) return;
    if (phone) placePhone(store, found.file, found.at, found.j, pos, { flow, rows });
    else placeWidget(store, found.file, found.at, found.j, pos, undefined, { flow, rows, size });
    if (size === 'rows') undoToast(store, `Auto height off: ${pos.rows} rows tall`);
  },
  onsize(id, size, rows) {
    const found = widgetAt(id);
    if (!found) return;
    const auto = size === 'auto';
    setWidget(store, found.file, found.at, found.j, {
      size: auto ? undefined : 'rows',
      aspect: undefined,
      rows: auto ? undefined : rows,
    });
  },
  onlink(id, to, gap, { phone = false, row } = {}) {
    const found = widgetAt(id);
    if (!found) return;
    if (linkWidget(store, found.file, found.at, found.j, to, gap, { phone, row }) === null)
      toast("Can't link those widgets (another section's, or a loop)", { kind: 'error' });
  },
  onrows(id, rows, { phone = false } = {}) {
    const file = targetFile(ui.target, bridge.doc);
    const at =
      ui.target?.kind === 'item-template'
        ? 0
        : (store.current[file]?.sections || []).findIndex((s) => s?.id === id);
    if (at >= 0) setSectionRows(store, file, at, rows, { phone });
  },
  widgetOf(id) {
    const found = widgetAt(id);
    return found && store.current[found.file].sections[found.at].widgets[found.j];
  },
  secNameOf(id) {
    const list = store.current[targetFile(ui.target, bridge.doc)]?.sections || [];
    const at = list.findIndex((s) => s?.id === id);
    if (at < 0) return '';
    const name = list[at].name;
    return (typeof name === 'string' && name.trim()) || `Section ${at + 1}`;
  },
});
function nudgeMenu(dc, dr, from) {
  const bottom = headerRowsOf(bridge.doc);
  if (!from || !bottom) return;
  const col = Math.min(Math.max(1, from.col + dc), COLS - from.span + 1);
  const row = Math.min(Math.max(1, from.row + dr), bottom - from.rows + 1);
  placeMenu(store, { ...from, col, row }, bottom);
}
const pointer = createPointer({
  bridge,
  overlay,
  clicks: previewClicks,
  widget: () => ui.widget,
});
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'input', 'wheel'])
  document.addEventListener(t, () => overlay.kick(), { capture: true, passive: true });

restoreUi(bridge, live);

const root = document.getElementById('editor');
root.textContent = '';
const ready = readyFlag(root);

const saveFlow = createSaveFlow({
  store,
  bridge,
  data: dataLayer,
  storage: localStorage,
  win: window,
  origin: location.origin,
});
const nav = createTargetNav({ store, live, bridge, overlay, saveFlow, startPath });
const { save, refreshStatus } = saveFlow;
mount(App, {
  target: root,
  props: {
    live,
    bridge,
    actions: {
      setPanel: nav.setPanel,
      setPageTab: nav.setPageTab,
      setMode,
      showSpecimen: nav.showSpecimen,
      pickTarget: nav.pickTarget,
      returnToOrigin: nav.returnToOrigin,
      save,
      refreshStatus,
      pagesOp: nav.pagesOp,
    },
  },
});

function widgetAt(id) {
  const file = targetFile(ui.target, bridge.doc);
  const list = store.current[file]?.sections || [];
  for (const [at, s] of list.entries()) {
    const j = (s.widgets || []).findIndex((widget) => widget.id === id);
    if (j >= 0) return { file, at, j };
  }
  return null;
}

const sync = createPreviewSync({
  store,
  live,
  bridge,
  overlay,
  pointer,
  ready,
  nav,
  fonts: editorConfig.fonts,
  sendDraft: source.draft,
});
saveFlow.keepCopy();

document.addEventListener('focusout', () => store.seal(), true);
document.addEventListener(
  'keydown',
  (e) => e.key === 'Enter' && e.target.matches?.('input') && store.seal(),
  true,
);
const onKey = createKeys({ store, bridge, overlay, save, widgetAt });
window.addEventListener('keydown', onKey);
bridge.on('key', onKey);
watchMod(window);
import.meta.hot?.on('site:changed', saveFlow.onDiskChange);
import.meta.hot?.on('vite:beforeFullReload', () => keepUnsaved(store, sessionStorage));

async function boot() {
  ui.status = 'Loading content…';
  let loaded;
  try {
    loaded = await saveFlow.loadSite();
  } catch (err) {
    ui.loadError = err.message;
    ready.failed(`Could not load content: ${err.message}`);
    return;
  }
  store.load(loaded.files);
  const kept = restoreUnsaved(store, sessionStorage);
  saveFlow.offerDraft(kept, { afterRestore: nav.updatePages });
  sync.markSeen();
  if (kept.length)
    toast('Unsaved edits kept', { files: kept, note: 'the dev server reloaded the editor' });
  ui.status = `Content: ${loaded.from}`;
  nav.updatePages();
  refreshStatus();
  window.addEventListener('focus', () => !ui.publishing && refreshStatus());
  bridge.load(startPath());
}

boot();

hooks.clicks = nav.modeChanged;
hooks.reveal = (id) => overlay.reveal(id);
hooks.settled = sync.settled;
