import './site-widgets.js';
import './styles/editor.scss';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import { mount, tick } from 'svelte';
import { readyFlag } from './lib/page-ready.js';
import App from './svelte/App.svelte';
import {
  ui,
  selectWidgets,
  selectSection,
  hooks,
  editsLanded,
  previewClicks,
  pickElement,
  selectText,
  hoverElement,
  clearPick,
  clearSelection,
  openPopup,
  closePopup,
  closeWidgetPopup,
  clearAnim,
  setMode,
  deselect,
} from './svelte/ui.svelte.js';
import { WIDGET_TAB_KEY, widgetTabOf } from './widget-layout.js';
import { popOrigin, pushOrigin } from './lib/template-origin.js';
import { toast, undoToast } from './svelte/toasts.svelte.js';
import { frameOr, within } from './lib/settle.js';
import { createLive } from './svelte/live.svelte.js';
import { connectMedia, media } from './svelte/media.svelte.js';
import { connectEditorName } from './lib/editor-name.js';
import { createStore } from './store.js';
import * as source from './source.js';
import { dataLayer } from './data/index.js';
import { createBridge } from './preview-runtime.js';
import { labelFor } from './svelte/content-groups.js';
import { plural } from './lib/format.js';
import { oneAtATime } from './lib/one-at-a-time.js';
import { pageMenu } from './lib/page-entries.js';
import { curtainOverrides, pathOfId } from '../render/routes.js';
import { BACKDROP } from '../render/backdrop.js';
import {
  ANIMATIONS,
  HEADER,
  REDIRECTS,
  SITE,
  THEME,
  pageFile,
  schemaIdOf,
  sourceIdOf,
} from '../render/files.js';
import { COLS } from '../render/layout/grid.js';
import { MENU_ID, headerRowsOf, placeMenu } from './header-menu.js';
import { applyHeaderMenu, applyHeaderRows, applyPagePalette, applyTheme } from './theme-vars.js';
import {
  itemMoves,
  moveLinks,
  moveRedirects,
  pruneRedirects,
  redirectsOf,
  sitePaths,
} from '../render/redirects.js';
import { compile } from './lib/pointer.js';
import {
  holdScroll,
  markRendered,
  patchTexts,
  previewFile,
  setPartOpen,
  swapSections,
  swapWidget,
  syncLayout,
  syncRoots,
  targetFile,
} from './layout-sync.js';
import { createRenderJobs } from './render-jobs.js';
import { applySiteName } from './shell-sync.js';
import { hrefOf } from '../render/hrefs.js';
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
import { restoreUi, restorePlace } from './svelte/persist.js';
import { editorHref } from './lib/editor-url.js';
import editorConfig from 'virtual:editor-config';
import {
  contentFromFiles,
  setContentDir,
  syncedIdOf,
  templateFile,
  templateIdOf,
} from '../render/files.js';
import { syncedOfPath } from '../render/synced-preview.js';
import { PREVIEW_PAGE, templateOfPath, templatePreview } from '../widgets/list/template-preview.js';
import { sectionsUsing } from '../widgets/list/template-uses.js';
import { headerKey, needsReload, routesFile, routesKey, siteKey } from './lib/needs-reload.js';
import { TYPE_SPECIMEN, isTypeSpecimen } from '../render/layout/type-specimen.js';
import { keepUnsaved, restoreUnsaved } from './keep-unsaved.js';
import { applyDraft, clearDraft, draftKey, readDraft, writeDraft } from './draft-copy.js';
import { closeModal, isOpen, openSaveFailed, openUnsavedEdits } from './svelte/modals.svelte.js';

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
mount(App, {
  target: root,
  props: {
    live,
    bridge,
    actions: {
      setPanel,
      setPageTab,
      setMode,
      showSpecimen,
      pickTarget,
      returnToOrigin,
      save,
      refreshStatus,
      pagesOp,
    },
  },
});

function pushCurtains() {
  bridge.api?.setPageCurtains?.(curtainOverrides(live.routes));
}

function updatePages() {
  const path = bridge.path() || startPath();
  ui.pages = pageMenu(store.current, live.routes);
  if (ui.target?.kind !== 'part') ui.target = shownPage(path);
}

ui.openTemplate = (id, { back = false } = {}) => {
  const entry = ui.pages.find((i) => i.kind === 'item-template' && i.id === id);
  if (!entry)
    return void toast('That template no longer exists.', { kind: 'error' });
  const stack = back ? pushOrigin(ui.originStack, originHere()) : [];
  closeWidgetPopup();
  if (ui.panel !== 'pages') setPanel('pages');
  setMode('edit');
  pickTarget(entry);
  ui.originStack = stack;
};

ui.openSynced = (id) => {
  const entry = ui.pages.find((i) => i.kind === 'synced' && i.id === id);
  if (!entry) return void toast('That synced section no longer exists.', { kind: 'error' });
  const stack = ui.target?.kind === 'page' ? pushOrigin([], originHere()) : [];
  closeWidgetPopup();
  if (ui.panel !== 'pages') setPanel('pages');
  setMode('edit');
  pickTarget(entry);
  ui.originStack = stack;
};

function originHere() {
  const t = ui.target;
  if (!t) return null;
  const title =
    t.kind === 'item-template' ? store.current[templateFile(t.id)]?.name || t.title : t.title;
  return {
    target: JSON.parse(JSON.stringify(t)),
    title: title || '',
    widget: ui.widget,
    popup: ui.popup,
    widgetTab: widgetTabOf(ui.sections),
    panelY: document.querySelector('.ed-panel .ed-body')?.scrollTop || 0,
    popupY: document.querySelector('.spop .spop__body')?.scrollTop || 0,
    path: bridge.path() || ui.path,
  };
}

let returning = null;
function returnToOrigin() {
  const { origin, stack } = popOrigin(ui.originStack);
  if (!origin) return false;
  const { target, path } = origin;
  const entry =
    target.kind === 'item-template' || target.kind === 'synced'
      ? ui.pages.find((i) => i.kind === target.kind && i.id === target.id)
      : target.kind === 'part'
        ? ui.pages.find((i) => i.kind === 'part' && i.id === target.id)
        : ui.pages.find(
            (i) =>
              i.kind === 'page' &&
              (target.template ? i.template === target.template : i.path === target.path),
          );
  if (!entry) {
    ui.originStack = [];
    return false;
  }
  closeWidgetPopup();
  if (ui.panel !== 'pages') setPanel('pages');
  setMode('edit');
  returning = origin;
  pickTarget(entry, path);
  ui.originStack = stack;
  if (entry.kind === 'part' || bridge.path() === path) restoreOrigin();
  return true;
}

async function restoreOrigin() {
  const o = returning;
  returning = null;
  if (!o) return;
  if (o.widgetTab) ui.sections[WIDGET_TAB_KEY] = o.widgetTab;
  if (!o.widget) return;
  selectWidgets([o.widget]);
  await tick();
  await new Promise((r) => requestAnimationFrame(() => r()));
  const panel = document.querySelector('.ed-panel .ed-body');
  if (panel) panel.scrollTop = o.panelY;
  if (o.popup === false) return;
  openPopup();
  await tick();
  await new Promise((r) => requestAnimationFrame(() => r()));
  const body = document.querySelector('.spop .spop__body');
  if (body) body.scrollTop = o.popupY;
}

function shownPage(path = bridge.path() || '/') {
  const tpl = templateOfPath(path);
  const own = tpl && ui.pages.find((i) => i.kind === 'item-template' && i.id === tpl);
  if (own) return own;
  const sy = syncedOfPath(path);
  const synced = sy && ui.pages.find((i) => i.kind === 'synced' && i.id === sy);
  if (synced) return synced;
  const shows = (i) => i.path === path || i.items?.some((it) => it.path === path);
  return (
    ui.pages.find((i) => i.kind === 'page' && shows(i)) || ui.pages.find((i) => i.kind === 'page')
  );
}

let partShown = '';
function applyPart() {
  const open = ui.target?.kind === 'part' ? ui.target.id : '';
  setPartOpen(bridge.doc, open);
  if (open === partShown) return;
  partShown = open;
  clearSelection();
  overlay.refresh();
}

function lockPart() {
  if (ui.target?.kind !== 'part') return false;
  ui.target = shownPage();
  applyPart();
  return true;
}

function pickTarget(item, path) {
  if (!item) return;
  ui.originStack = [];
  if (item.kind !== 'page') {
    ui.target = item;
    applyPart();
    if (item.kind === 'item-template' || item.kind === 'synced') bridge.navigate(item.path);
    return;
  }
  const items = item.items;
  const has = (p) => !!p && items.some((i) => i.path === p);
  const to = !items
    ? item.path
    : [path, ui.previewAt[item.template], ui.path].find(has) || items[0]?.path;
  const route = to && live.routeOf(to);
  ui.target = route ? { ...item, file: pageFile(route.id) } : item;
  applyPart();
  if (to) bridge.navigate(to);
  else toast(`${item.path} has no pages to show`, { kind: 'error' });
}

function pagesOp(body) {
  return pagesQueued(body);
}
const pagesQueued = oneAtATime(async (body) => {
  const touched = body.id
    ? Object.keys(store.current).filter(
        (f) => f === pageFile(body.id) || f.startsWith(`pages/${body.id}/`),
      )
    : [];
  const dirty = store.dirtyFiles().filter((f) => touched.includes(f));
  if (dirty.length && ['rename', 'move', 'delete', 'duplicate'].includes(body.op)) {
    toast('Save or undo the unsaved changes first', { kind: 'error', files: dirty });
    return null;
  }
  let res;
  try {
    res = await source.pagesOp(body);
    const { files } = await loadSite();
    store.files(Object.fromEntries(res.created.map((f) => [f, files[f]])), res.removed);
    const dirty = store.dirtyFiles();
    const changed = (res.changed || []).filter((f) => !res.created.includes(f));
    store.files(
      Object.fromEntries(changed.filter((f) => !dirty.includes(f)).map((f) => [f, files[f]])),
    );
    store.rebase(
      Object.fromEntries(changed.filter((f) => dirty.includes(f)).map((f) => [f, files[f]])),
    );
  } catch (err) {
    toast(err.message, { kind: 'error' });
    return null;
  }
  refreshStatus();
  movedToast(res);
  const shown = ui.path;
  const oldPath = body.id && pathOfId(body.id);
  const routes = live.routes;
  let to = null;
  if (body.op === 'add' || body.op === 'duplicate') to = pathOfId(res.id);
  else if (body.op === 'template') to = routes.find((r) => r.id === res.id)?.path;
  else if (['rename', 'move'].includes(body.op) && shown.startsWith(oldPath))
    to = pathOfId(res.id) + shown.slice(oldPath.length);
  else if (body.op === 'delete' && shown.startsWith(oldPath))
    to = pathOfId(res.id).replace(/[^/]+\/$/, '');
  else if (body.op === 'delete' && oldPath?.includes(':')) {
    const depth = oldPath.split('/').filter(Boolean).length;
    const parts = shown.split('/').filter(Boolean);
    const at = new RegExp(`^${oldPath.replace(/:[a-z][a-z0-9-]*/g, '[^/]+')}`);
    if (at.test(shown)) to = `/${parts.slice(0, depth - 1).join('/')}/`.replace('//', '/');
  }
  if (to) bridge.navigate(to);
  return res;
});

function movedToast({ links = 0, added = [], broken = 0, pruned = [] }) {
  const done = [
    links && `${plural(links, 'link')} updated`,
    added.length && `${plural(added.length, 'redirect')} added (Site settings > Redirects)`,
  ].filter(Boolean);
  if (done.length) toast(done.join(', '), { kind: 'ok', files: added.length ? [REDIRECTS] : [] });
  if (broken)
    toast(`${plural(broken, 'link')} still point at the deleted page`, {
      kind: 'info',
      timeout: 10000,
    });
  if (pruned.length)
    toast(
      `Removed ${plural(pruned.length, 'redirect')} from a page that exists: ${pruned.map((r) => r.from).join(', ')}`,
      { kind: 'info', timeout: 10000, files: [REDIRECTS] },
    );
}

async function loadSite() {
  const loaded = await dataLayer.load();
  media.manifest = loaded.media || {};
  media.images = loaded.images || {};
  media.r2 = !!loaded.r2;
  return loaded;
}

async function refreshStatus() {
  try {
    ui.pub = await dataLayer.status();
  } catch (err) {
    ui.pub = { error: err.message, files: [], ahead: 0 };
  }
}

function applyClicks() {
  const clicks = previewClicks();
  bridge.clicksChanged();
  clearPick();
  if (clicks !== 'arrange' || ui.pageTab !== 'sections') clearAnim();
  overlay.refresh();
}

function setPanel(panel) {
  if (panel !== 'theme') showSpecimen(false);
  const before = previewClicks();
  ui.panel = panel;
  if (panel !== 'pages') ui.originStack = [];
  if (panel !== 'pages' && ui.mode !== 'browse') setMode('browse');
  else applyClicks(before);
}

function modeChanged(before) {
  if (ui.mode === 'browse') toBrowse();
  applyClicks(before);
}

function toBrowse() {
  ui.originStack = [];
  closePopup();
  deselect();
  lockPart();
}

function showSpecimen(on) {
  const shown = isTypeSpecimen(bridge.path() || ui.path);
  if (on && !shown) {
    ui.specimenFrom = bridge.path() || ui.path;
    bridge.navigate(TYPE_SPECIMEN);
  } else if (!on && shown) {
    const back = ui.specimenFrom && !isTypeSpecimen(ui.specimenFrom) ? ui.specimenFrom : '/';
    ui.specimenFrom = '';
    bridge.navigate(back);
  }
}

function setPageTab(tab) {
  const before = previewClicks();
  ui.pageTab = tab;
  applyClicks(before);
}

function widgetAt(id) {
  const file = targetFile(ui.target, bridge.doc);
  const list = store.current[file]?.sections || [];
  for (const [at, s] of list.entries()) {
    const j = (s.widgets || []).findIndex((widget) => widget.id === id);
    if (j >= 0) return { file, at, j };
  }
  return null;
}

bridge.on('connect', () => {
  ready.reset();
  bridge.clicksChanged();
  clearPick();
  overlay.attach(bridge.doc.defaultView);
  pointer.attach(bridge.doc.defaultView);
  watchMod(bridge.doc.defaultView);
  applyPart();
  pushCurtains();
  applyTheme(bridge.doc, store.current[THEME], editorConfig.fonts);
  applyLook();
  headerSeen = headerKey(store.current);
  siteSeen = siteKey(store.current);
  ui.previewVersion++;
});

let rendering = Promise.resolve();
function syncSections(
  { structure = false, only = null } = {},
  root = bridge.doc?.querySelector('[data-router-view]'),
) {
  const stale = syncLayout(bridge.doc, store, { structure, root, href: linkHref });
  if (stale.remount && !stale.length) bridge.api?.remountView();
  else if (!stale.length) for (const el of stale.motion) bridge.replayOne(el);
  if (stale.layout) {
    bridge.api?.reflow?.();
    bridge.api?.refresh?.();
  }
  renderSections(stale, root, { only });
}

let backdropShown = null;
function syncBackdrop() {
  const file = previewFile(bridge.doc);
  const path = bridge.path();
  if (!file || !path) return;
  const json = JSON.stringify(store.current[file]?.backdrop ?? null);
  const shown = backdropShown;
  backdropShown = { file, path, json };
  if (!shown || shown.file !== file || shown.path !== path || shown.json === json) return;
  rendering = rendering.then(async () => {
    try {
      const { html } = await source.render({
        path,
        file,
        data: store.current[file],
        ids: [BACKDROP],
      });
      if (previewFile(bridge.doc) !== file || bridge.path() !== path) return;
      bridge.api?.setBackdrop?.(html[BACKDROP]);
    } catch (err) {
      toast(`Preview: ${err.message}`, { kind: 'error' });
    }
  });
}

function renderUses({ templates = [], sources = [] }) {
  const content = contentFromFiles(store.current);
  const tpl = templateOfPath(bridge.path() || '');
  for (const root of syncRoots(bridge.doc)) {
    const file = root.dataset.pageFile;
    const doc =
      store.current[file] ??
      (tpl ? templatePreview(content, tpl)?.content.pages[PREVIEW_PAGE] : null);
    const ids = new Set(sectionsUsing(doc, { templates, sources }, content.templates));
    if (sources.length)
      for (const s of root.querySelectorAll('[data-sec]'))
        if (s.querySelector('[data-bound], [data-property]')) ids.add(s.dataset.sec);
    renderSections([...ids], root);
  }
}

const linkHref = (link) => hrefOf({ ...live.content, routes: live.routes }, link, 'a link');

function relayout() {
  bridge.api?.reflow?.();
  bridge.api?.refresh?.();
}

const renderJobs = createRenderJobs();
function renderSections(
  stale,
  root = bridge.doc?.querySelector('[data-router-view]'),
  { only = null } = {},
) {
  if (!stale.length || !root) return;
  const job = renderJobs.add(root, stale, only);
  if (!job) return;
  rendering = rendering.then(async () => {
    const ids = renderJobs.start(root, job);
    const file = root.dataset.pageFile;
    const path = bridge.path();
    if (!path || !file || !root.isConnected) return;
    try {
      const { html } = await source.render({ path, file, data: store.current[file], ids });
      if (!root.isConnected || bridge.path() !== path) return;
      const release = holdScroll(bridge.doc);
      try {
        if (job.only && swapWidget(bridge.doc, store, html, root, job.only)) bridge.api?.reflow?.();
        else {
          swapSections(bridge.doc, store, html, root);
          bridge.api?.remountView();
        }
      } finally {
        release();
      }
    } catch (err) {
      toast(`Preview: ${err.message}`, { kind: 'error' });
    }
  });
}

bridge.on('reload', () => ready.reset());
bridge.on('navigate', (path) => {
  ready.drawn();
  ui.path = path;
  const shown = live.routeOf(path);
  if (shown?.template && !shown.unbuilt) ui.previewAt[shown.id] = path;
  backdropShown = null;
  syncBackdrop();
  for (const root of syncRoots(bridge.doc)) {
    markRendered(bridge.doc, store, root);
    syncSections({}, root);
  }
  const url = new URL(location.href);
  url.pathname = path;
  history.replaceState(null, '', editorHref(url));
  if (!isTypeSpecimen(path)) ui.specimenFrom = '';
  if (
    ui.target?.kind !== 'part' &&
    !templateOfPath(path) &&
    !syncedOfPath(path) &&
    !isTypeSpecimen(path)
  ) {
    ui.target = { kind: 'page', path, title: path === '/' ? 'Home' : path };
  }
  updatePages();
  applyPart();
  ui.previewVersion++;
  clearAnim();
  if (returning && path === returning.path) restoreOrigin();
  else if (!templateOfPath(path) && !syncedOfPath(path)) ui.originStack = [];
});
bridge.on('pick', pickElement);
bridge.on('hover', hoverElement);
bridge.on('textPick', selectText);
bridge.on('rich', (state) => (ui.rich = state));
bridge.on('richDone', (edit) => {
  const [, file, ptr] = /^(.*?)#(\/sections\/\d+\/widgets\/\d+)\//.exec(String(edit || '')) || [];
  const only = file ? store.get(file, ptr)?.id : null;
  for (const root of syncRoots(bridge.doc)) syncSections({ structure: true, only }, root);
  const id = templateIdOf(String(edit || '').split('#')[0]);
  if (id) pushDraft({ templates: [id] });
});
bridge.on('navigate', restorePlace);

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
let draftTimer = 0;
let reloadPending = false;
const usesPending = { templates: new Set(), sources: new Set() };
function pushDraft({ reload = false, templates = [], sources = [] } = {}) {
  reloadPending ||= reload;
  for (const t of templates) usesPending.templates.add(t);
  for (const s of sources) usesPending.sources.add(s);
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    const again = reloadPending;
    const uses = { templates: [...usesPending.templates], sources: [...usesPending.sources] };
    reloadPending = false;
    usesPending.templates.clear();
    usesPending.sources.clear();
    try {
      await source.draft(Object.fromEntries(store.dirtyFiles().map((f) => [f, store.current[f]])));
    } catch (err) {
      toast(`Preview: ${err.message}`, { kind: 'error' });
    }
    if (followTemplate()) return;
    if (again && bridge.path()) bridge.reload();
    else if (uses.templates.length || uses.sources.length) renderUses(uses);
  }, 250);
}

function applyLook() {
  const page = previewFile(bridge.doc);
  if (page) applyPagePalette(bridge.doc, store.current[page]);
  applyHeaderRows(bridge.doc, store.current[HEADER]);
  applyHeaderMenu(bridge.doc, store.current[HEADER]);
}

let headerSeen = null;
function headerMoved() {
  const key = headerKey(store.current);
  const moved = headerSeen === null || key !== headerSeen;
  headerSeen = key;
  return moved;
}

let siteSeen = null;
function siteMoved() {
  const key = siteKey(store.current);
  const moved = siteSeen === null || key !== siteSeen;
  siteSeen = key;
  return moved;
}

let routesSeen = null;
function routesMoved() {
  const key = routesKey(store.current);
  const moved = routesSeen !== null && key !== routesSeen;
  routesSeen = key;
  return moved;
}

function followTemplate() {
  const path = bridge.path();
  const template = ui.target?.template;
  if (!template || !path || live.routeOf(path)) return false;
  updatePages();
  const entry = ui.pages.find((e) => e.template === template);
  if (!entry?.items?.length) return false;
  pickTarget(entry);
  return true;
}

let animTimer = 0;
store.on(({ files, source: src, structure: _structure, edits }) => {
  const page = previewFile(bridge.doc);
  const roots = syncRoots(bridge.doc);
  const routes = files.some(routesFile) && routesMoved();
  const site = files.includes(SITE) && siteMoved();
  const header = files.includes(HEADER) && headerMoved();
  const typed = src?.nodeType === 1 && src.isContentEditable;
  if (files.includes(THEME)) applyTheme(bridge.doc, store.current[THEME], editorConfig.fonts);
  if (files.includes(page) || files.includes(HEADER)) applyLook();
  if (files.includes(SITE)) applySiteName(bridge.doc, store, live.content, bridge.patchText);
  if (src === 'saved' || src === 'rebase') pushDraft();
  else if (files.some((f) => f !== ANIMATIONS))
    pushDraft({
      reload: needsReload(files, { routes, site, header }),
      templates: typed ? [] : files.map(templateIdOf).filter(Boolean),
      sources: typed ? [] : files.map((f) => sourceIdOf(f) || schemaIdOf(f)).filter(Boolean),
    });
  if (files.every((f) => f === THEME)) return;
  if (files.some((f) => templateIdOf(f) || syncedIdOf(f))) updatePages();
  if (src === 'saved') return;
  const textChanged = files.some((f) => f !== ANIMATIONS);
  if ((src === 'undo' || src === 'redo') && bridge.richEditing) bridge.endRich();
  const patched =
    !typed &&
    !!edits?.length &&
    roots.some((root) =>
      patchTexts(root, store, edits, bridge.patchText, { layout: relayout, href: linkHref }),
    );
  if (!patched)
    for (const root of roots)
      if (files.includes(root.dataset.pageFile))
        // content or config too (keyOf), not only a flagged structure edit: else the preview
        // can stay stale until a reload (G13). Not while a Text is being typed (that would end it).
        syncSections({ structure: !typed }, root);
  if (files.includes(page)) syncBackdrop();
  if (textChanged) {
    pushCurtains();
    const fromPreview = src && src.nodeType === 1;
    if (patched) bridge.applyCurtain();
    else
      bridge.applyTexts({
        skip: fromPreview ? src : null,
        force: ['undo', 'redo', 'rebase', 'restore'].includes(src),
      });
  }
  if (files.includes(ANIMATIONS)) {
    clearTimeout(animTimer);
    animTimer = setTimeout(() => bridge.updateAnimations(store.current[ANIMATIONS]), 180);
  }
  if (textChanged && src !== 'panel' && !(src && src.nodeType === 1)) updatePages();
});

function followItems() {
  if (!store.dirtyFiles().some(sourceIdOf) || !store.current[REDIRECTS]) return null;
  const moves = itemMoves(store.base, store.current);
  if (!moves.size) return null;
  const { edits } = moveLinks(store.current, moves);
  const moved = moveRedirects(redirectsOf(store.current), moves);
  const { list, pruned } = pruneRedirects(moved.list, sitePaths(store.current));
  store.batch(
    () => {
      for (const e of edits) store.set(e.file, compile(e.parts), e.value);
      store.set(REDIRECTS, '/redirects', list);
    },
    { source: 'panel' },
  );
  return { links: edits.length, added: moved.added, pruned, moves };
}

async function save({ quiet = false } = {}) {
  await editsLanded();
  const followed = ui.saving ? null : followItems();
  const dirty = store.dirtyFiles();
  if (!dirty.length) return true;
  if (ui.saving) return false;
  ui.saving = true;
  try {
    const sent = Object.fromEntries(dirty.map((f) => [f, structuredClone(store.current[f])]));
    const reload = needsReload(dirty, {
      routes:
        dirty.some(routesFile) && routesKey(store.base) !== routesKey({ ...store.base, ...sent }),
      site: dirty.includes(SITE) && siteKey(store.base) !== siteKey({ ...store.base, ...sent }),
    });
    await dataLayer.save(sent);
    // Saved first: markSaved emits, and the badge must not flash "Unsaved changes" (G16)
    ui.saved = true;
    store.markSaved(dirty, sent);
    saves++;
    ui.saved = !store.dirtyFiles().length;
    if (isOpen('saveFailed')) closeModal('saveFailed');
    flushDraft();
    const moved = followed?.moves.get(ui.path);
    if (moved) bridge.navigate(moved);
    else if (reload && bridge.path()) bridge.reload();
    if (!quiet) toast('Saved', { kind: 'ok', files: dirty, note: '(draft, not published)' });
    if (followed) movedToast(followed);
    ui.status = `Saved ${plural(dirty.length, 'file')} · ${new Date().toLocaleTimeString()}`;
    return true;
  } catch (err) {
    openSaveFailed({ message: err.message, files: dirty });
    flushDraft();
    return false;
  } finally {
    ui.saving = false;
    refreshStatus();
  }
}

let diskTimer = 0;
let saves = 0;
let diskContent = false;
function onDiskChange({ content, external }) {
  if (!external) return;
  diskContent ||= content;
  clearTimeout(diskTimer);
  diskTimer = setTimeout(async () => {
    const reloadStore = diskContent;
    diskContent = false;
    if (reloadStore) {
      try {
        let files;
        for (let tries = 0; tries < 3 && !files; tries++) {
          const before = saves;
          const loaded = (await loadSite()).files;
          if (before === saves && !ui.saving) files = loaded;
          else await new Promise((r) => setTimeout(r, 300));
        }
        const moved = files ? store.rebase(files) : [];
        if (moved.length)
          toast('Changed on disk', { files: moved, note: 'unsaved edits kept on top' });
        refreshStatus();
      } catch (err) {
        toast(`Could not reload content: ${err.message}`, { kind: 'error' });
      }
    }
    if (bridge.path()) bridge.reload();
  }, 200);
}
import.meta.hot?.on('site:changed', onDiskChange);
import.meta.hot?.on('vite:beforeFullReload', () => keepUnsaved(store, sessionStorage));

let draftAt = '';
let offering = false;
let copyTimer = 0;
function flushDraft() {
  clearTimeout(copyTimer);
  if (!draftAt || offering) return;
  writeDraft(store, localStorage, draftAt, { page: ui.path || '' });
}
store.on(() => {
  clearTimeout(copyTimer);
  copyTimer = setTimeout(flushDraft, 400);
});
window.addEventListener('pagehide', flushDraft);
function restoreDraft() {
  const draft = readDraft(localStorage, draftAt);
  offering = false;
  if (!draft) return;
  const { restored, skipped } = applyDraft(store, draft);
  flushDraft();
  refreshStatus();
  updatePages();
  if (restored.length)
    toast('Unsaved edits restored', { files: restored, note: 'Ctrl+S saves them' });
  if (skipped.length)
    toast('Not restored: changed since', { kind: 'error', timeout: 0, files: skipped });
}
function discardDraft() {
  offering = false;
  clearDraft(localStorage, draftAt);
  flushDraft();
}

async function boot() {
  ui.status = 'Loading content…';
  let loaded;
  try {
    loaded = await loadSite();
  } catch (err) {
    ui.loadError = err.message;
    ready.failed(`Could not load content: ${err.message}`);
    return;
  }
  store.load(loaded.files);
  const kept = restoreUnsaved(store, sessionStorage);
  draftAt = draftKey(location.origin, store.base[SITE]?.name);
  const draft = kept.length ? null : readDraft(localStorage, draftAt);
  if (draft) {
    offering = true;
    openUnsavedEdits({
      t: draft.t,
      page: draft.page || '',
      files: Object.keys(draft.files),
      onrestore: restoreDraft,
      ondiscard: discardDraft,
    });
  }
  routesSeen = routesKey(store.current);
  siteSeen = siteKey(store.current);
  if (kept.length)
    toast('Unsaved edits kept', { files: kept, note: 'the dev server reloaded the editor' });
  ui.status = `Content: ${loaded.from}`;
  updatePages();
  refreshStatus();
  window.addEventListener('focus', () => !ui.publishing && refreshStatus());
  bridge.load(startPath());
}

boot();

hooks.clicks = modeChanged;
hooks.reveal = (id) => overlay.reveal(id);
hooks.settled = async () => {
  await within(
    (async () => {
      for (let last; last !== rendering;) await (last = rendering);
    })(),
    3000,
  );
  const win = bridge.doc?.defaultView;
  if (win) await frameOr(win);
  bridge.api?.reflow?.();
};
