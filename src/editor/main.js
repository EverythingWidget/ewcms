import './site-widgets.js';
import './styles/editor.scss';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import { mount } from 'svelte';
import { readyFlag } from './lib/page-ready.js';
import App from './svelte/shell/App.svelte';
import { ui, hooks, previewClicks, setMode } from './svelte/state/ui.svelte.js';
import { toast } from './svelte/state/toasts.svelte.js';
import { createLive } from './svelte/state/live.svelte.js';
import { connectMedia } from './svelte/state/media.svelte.js';
import { connectEditorName } from './lib/editor-name.js';
import { createStore } from './store.js';
import * as source from './lib/source.js';
import { dataLayer } from './data/index.js';
import { createBridge } from './preview/preview-runtime.js';
import { labelFor } from './svelte/fields/content-groups.js';
import { createOverlay } from './overlay/overlay.js';
import { createPointer } from './preview/preview-pointer.js';
import { createKeys, watchMod } from './keys.js';
import { restoreUi } from './svelte/state/persist.js';
import editorConfig from 'virtual:editor-config';
import { setContentDir } from '../render/content/files.js';
import { keepUnsaved, restoreUnsaved } from './keep-unsaved.js';
import { conflictToast } from './lib/conflict-toast.js';
import { createSaveFlow } from './save-flow.js';
import { createTargetNav } from './target-nav.js';
import { createLanguageSwitch, languagesOfFiles } from './lib/language-switch.js';
import { languageOfPath } from './lib/languages.js';
import { openMissingTranslation, openSwitchUnsaved } from './svelte/dialogs/dialogs.svelte.js';
import { createPreviewSync } from './preview/preview-sync.js';
import { createOverlayWiring } from './overlay/overlay-wiring.js';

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
const wiring = createOverlayWiring({ store, ui, bridge });
const { widgetAt } = wiring;
const overlay = createOverlay({ clicks: previewClicks, ui, ...wiring.overlay });
const pointer = createPointer({
  bridge,
  overlay,
  clicks: previewClicks,
  widget: () => ui.widget,
  store,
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
const { save, refreshStatus, loadSite } = saveFlow;
const askUnsaved = () =>
  new Promise((resolve) => {
    openSwitchUnsaved({
      onsave: () => resolve('save'),
      ondiscard: () => resolve('discard'),
      oncancel: () => resolve('cancel'),
    });
  });
const askCreate = (lang) =>
  new Promise((resolve) => {
    openMissingTranslation({
      lang,
      oncreate: () => resolve(true),
      oncancel: () => resolve(false),
    });
  });
const languages = createLanguageSwitch({
  store,
  live,
  bridge,
  data: { load: (lang) => dataLayer.load(lang), pagesOp: source.pagesOp },
  save,
  loadSite,
});
async function languagesOp(body) {
  const res = await dataLayer.languages(body);
  const loaded = await loadSite(ui.lang);
  store.replace(loaded.files);
  return res;
}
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
      switchLanguage: (lang) => languages.switchLanguage(lang, { askUnsaved, askCreate }),
      languagesOp,
    },
  },
});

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
    loaded = await saveFlow.loadSite('');
    const listed = languagesOfFiles(loaded.files);
    const lang = languageOfPath(location.pathname, listed) || listed[0];
    ui.lang = lang;
    if (lang && lang !== listed[0]) loaded = await saveFlow.loadSite(lang);
  } catch (err) {
    ui.loadError = err.message;
    ready.failed(`Could not load content: ${err.message}`);
    return;
  }
  store.load(loaded.files);
  const { touched: kept, conflicts } = restoreUnsaved(store, sessionStorage);
  saveFlow.offerDraft(kept, { afterRestore: nav.updatePages });
  sync.markSeen();
  if (kept.length)
    toast('Unsaved edits kept', { files: kept, note: 'the dev server reloaded the editor' });
  if (conflicts.length) toast(...conflictToast(conflicts));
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
