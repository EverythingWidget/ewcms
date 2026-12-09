/**
 * Visual editor (any page with ?edit: /?edit, /about/?edit&tab=site-settings): the real site in an iframe + a side panel.
 *
 * The side panel shows an area (ui.panel; the names are explained in svelte/ui.svelte.js and
 * areas.js), opened from the areas' list:
 *   Pages         - the pages list, or a page with its tabs: Sections (arrange: pick and move
 *                   widgets, double click a text to type it; animations paused; the widgets'
 *                   and elements' motion in the same tree), Page motion, SEO
 *   Templates     - the item templates
 *   Theme         - the look, content/theme.json: color, typography and layout
 *   Animations    - the default timing, the Animations library, the page entrance
 *   Site settings - site-wide values: site name and meta, forms, redirects
 *   Preview  - the toolbar's toggle: the site as visitors see it (links work); the panel
 *              shows the unsaved and unpublished changes
 *
 * Edits only touch in-memory copies of content/*.json (see store.js).
 *   Save    - writes the changed files to content/ on disk (a draft: the preview and
 *             Preview show it, nothing leaves this machine)
 *   Publish - commits every saved content change in one commit and pushes it
 *             (svelte/PublishModal.svelte)
 * Both go through the dev server (src/editor/server/editor-server.mjs). The editor only exists
 * under `bun run dev`.
 *
 * The whole UI is Svelte: svelte/App.svelte shows `ui` (svelte/ui.svelte.js); the keyboard
 * shortcuts are keys.js. This file mounts it and holds the glue: the preview (preview-runtime.js) and
 * store (store.js) events, saving and loading the content.
 */
// the site's own widgets join the registry first (before any module reads it)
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

// the site's content folder (ewcms.config.mjs), for the paths the editor shows
setContentDir(editorConfig.contentDir);

/** The page to open: the URL's path (/about/?edit). */
const startPath = () => location.pathname;

const store = createStore();
const live = createLive(store);
connectMedia(live); // image URLs read site.json's mediaUrl from it
connectEditorName(live); // editor names of files (lib/editor-name.js)
// the bridge reports picks and hovers ('pick', 'hover' below); ui holds them, the bridge draws them
const bridge = createBridge({
  store,
  labelFor: (p) => labelFor(store, p),
  picked: () => ui.picked,
  hovered: () => ui.hoverEl,
  clicks: previewClicks,
  wake: () => overlay.wake(), // its boxes drawn in the overlay's frame (one draw loop)
});
// the preview's layout overlay (arranging in the Sections tab, Grid; overlay.js): widgetAt and
// placeWidget below
const overlay = createOverlay({
  clicks: previewClicks,
  ui,
  draw: () => bridge.drawBoxes(), // the preview's hover and selected boxes, in its frame
  boxed: (node) => bridge.boxed(node), // what those boxes are on (a style written there moves them)
  afterFrame: () => bridge.framed(), // what follows the page from the editor (WidgetToolbar)
  onpick(id) {
    selectWidgets(id ? [id] : []);
  },
  // a double click on a widget in the preview: its pop-up (as its row's double click)
  // a click on a section's empty space in the preview: that section selected (alone)
  onsectionpick(id) {
    selectSection(id);
  },
  onopen(id) {
    selectWidgets([id]);
    if (id !== MENU_ID) openPopup(); // (the header's menu has no pop-up)
  },
  // several widgets (Ctrl/Cmd+click, a selection box): selectWidgets; never the pop-up (a box
  // touching its first widget selects it, nothing opens)
  onselect(ids) {
    closePopup();
    selectWidgets(ids);
  },
  // the selected widgets dragged (or nudged) by whole cells: one undo step
  ongroupmove(ids, dc, dr, { phone = false, flow = {}, rows = 0 } = {}) {
    if (ids[0] === MENU_ID) return nudgeMenu(dc, dr, flow[MENU_ID]);
    const found = widgetAt(ids[0]);
    if (found) moveWidgets(store, found.file, found.at, ids, dc, dr, { phone, flow, rows });
  },
  onplace(id, pos, { phone = false, flow = {}, rows = 0, size } = {}) {
    // the header's menu: header.json "menu" (header-menu.js), the desktop's only
    if (id === MENU_ID) return void (!phone && placeMenu(store, pos, headerRowsOf(bridge.doc)));
    const found = widgetAt(id);
    if (!found) return;
    if (phone) placePhone(store, found.file, found.at, found.j, pos, { flow, rows });
    else placeWidget(store, found.file, found.at, found.j, pos, undefined, { flow, rows, size });
    // its height dragged: Auto height is off now; said, with Undo (F58)
    if (size === 'rows') undoToast(store, `Auto height off: ${pos.rows} rows tall`);
  },
  // the preview tag's Auto toggle: Size Auto ↔ Rows (keeping the rows it shows), one undo step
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
  // a widget linked to another (its top circle dropped on that one's bottom circle) or freed
  onlink(id, to, gap, { phone = false, row } = {}) {
    const found = widgetAt(id);
    if (!found) return;
    if (linkWidget(store, found.file, found.at, found.j, to, gap, { phone, row }) === null)
      toast("Can't link those widgets (another section's, or a loop)", { kind: 'error' });
  },
  // a Custom section's bottom edge dragged: its rows (one undo step)
  // (an item template's: its one section, the overlay's 'item')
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
  // a section's name for its tag in the preview: as its card's title (SectionsList.svelte)
  secNameOf(id) {
    const list = store.current[targetFile(ui.target, bridge.doc)]?.sections || [];
    const at = list.findIndex((s) => s?.id === id);
    if (at < 0) return '';
    const name = list[at].name;
    return (typeof name === 'string' && name.trim()) || `Section ${at + 1}`;
  },
});
/** The header's menu moved by whole cells (the arrows), kept inside the grid and the header's rows. */
function nudgeMenu(dc, dr, from) {
  const bottom = headerRowsOf(bridge.doc);
  if (!from || !bottom) return;
  const col = Math.min(Math.max(1, from.col + dc), COLS - from.span + 1);
  const row = Math.min(Math.max(1, from.row + dr), bottom - from.rows + 1);
  placeMenu(store, { ...from, col, row }, bottom);
}
// the preview's clicks, double clicks and presses, to the editing and the overlay (in that order)
const pointer = createPointer({
  bridge,
  overlay,
  clicks: previewClicks,
  widget: () => ui.widget,
});
// the panels change what the overlay shows (a row picked or hovered, a key): its loop runs
// for a moment, then idles again
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'input', 'wheel'])
  document.addEventListener(t, () => overlay.kick(), { capture: true, passive: true });

restoreUi(bridge, live); // the tab, sections, ...: from the URL and sessionStorage (svelte/persist.js)

const root = document.getElementById('editor');
root.textContent = '';
// the ready flag screenshots wait for (lib/page-ready.js, #30)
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

// ---------------------------------------------------------------- ui
/** The preview's router gets the draft per-page curtains: they apply to the next page change. */
function pushCurtains() {
  bridge.api?.setPageCurtains?.(curtainOverrides(live.routes));
}

/** The page entries (ui.pages: the pages list's edit and the page head pick from them): lib/page-entries.js pageMenu. */
function updatePages() {
  const path = bridge.path() || startPath();
  ui.pages = pageMenu(store.current, live.routes);
  // Header / Footer stay picked; otherwise follow the page (or template) shown in the preview.
  if (ui.target?.kind !== 'part') ui.target = shownPage(path);
}

/**
 * Open item template `id` (the List pop-up's Edit template): its editor, the pages list closed.
 * back: the place it was opened from (the page or template, the List selected, its pop-up's tab,
 * the scroll) goes on ui.originStack, so Back returns there (returnToOrigin).
 */
ui.openTemplate = (id, { back = false } = {}) => {
  const entry = ui.pages.find((i) => i.kind === 'item-template' && i.id === id);
  if (!entry)
    return void toast('That template no longer exists.', { kind: 'error' });
  const stack = back ? pushOrigin(ui.originStack, originHere()) : [];
  closeWidgetPopup();
  if (ui.panel !== 'pages') setPanel('pages');
  setMode('edit');
  pickTarget(entry);
  ui.originStack = stack; // (pickTarget cleared it)
};

/**
 * Open synced section `id` in its own view (a synced section card's Edit on a page, its row in
 * the pages list): its one section edited there, ← Done back to where it was opened (the
 * page: ui.originStack, as Edit template).
 */
ui.openSynced = (id) => {
  const entry = ui.pages.find((i) => i.kind === 'synced' && i.id === id);
  if (!entry) return void toast('That synced section no longer exists.', { kind: 'error' });
  const stack = ui.target?.kind === 'page' ? pushOrigin([], originHere()) : [];
  closeWidgetPopup();
  if (ui.panel !== 'pages') setPanel('pages');
  setMode('edit');
  pickTarget(entry);
  ui.originStack = stack; // (pickTarget cleared it)
};

/** Where the editor is now, to come back to (ui.originStack: lib/template-origin.js). */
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

/**
 * Back in a template opened by Edit template: the top of ui.originStack popped, its page (or
 * template) open in edit again, the List selected, its pop-up open on the same tab, the panel
 * and pop-up scrolled as they were. False when there is none (Back goes to the pages list).
 */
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
  // a site part (no navigation) or the same page: put it back now
  if (entry.kind === 'part' || bridge.path() === path) restoreOrigin();
  return true;
}

/** The List of the origin returned to selected, its pop-up open on its tab, the scroll back. */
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

/** The page entry of the page shown (a template page: the template's entry). */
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

/**
 * The site parts in the preview follow the target: the Header or Footer picked is open (its
 * texts, and the footer's sections and widgets, can be picked; the page's can't), the other
 * locked. Switching drops the widget picked in the other one.
 */
let partShown = '';
function applyPart() {
  const open = ui.target?.kind === 'part' ? ui.target.id : '';
  setPartOpen(bridge.doc, open);
  if (open === partShown) return;
  partShown = open;
  clearSelection();
  overlay.refresh();
}

/** Done (toBrowse): the site part locks again, the page shown is the target. */
function lockPart() {
  if (ui.target?.kind !== 'part') return false;
  ui.target = shownPage();
  applyPart();
  return true;
}

/**
 * A page entry picked (the pages list, the page head's Preview line): a page (navigate the
 * preview), a template (one of its item pages: `path`, else the one it showed last
 * (ui.previewAt), else the one shown, else its first) or a site part (Header, Footer).
 */
function pickTarget(item, path) {
  if (!item) return;
  ui.originStack = []; // somewhere else (openTemplate, returnToOrigin put theirs back)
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
  // the panel shows the page picked at once, its own file (layout-sync.js targetFile), not
  // the one the preview still shows behind its curtain; the preview's page is the target
  // again once it got there (bridge 'navigate': updatePages)
  const route = to && live.routeOf(to);
  ui.target = route ? { ...item, file: pageFile(route.id) } : item;
  applyPart();
  if (to) bridge.navigate(to);
  else toast(`${item.path} has no pages to show`, { kind: 'error' });
}

/**
 * The pages list, Add page and the Settings tab's Address: add, rename, move or delete pages on
 * disk (source.pagesOp), then take the new and removed files into the store, update the page
 * entries and show the page. Moving or deleting a page with unsaved edits needs a Save or
 * Discard first. One op at a time: one asked while another runs waits for it (each reads the
 * files the one before wrote). Resolves to the server's answer ({ id, created, removed }), or
 * null when nothing happened. A declaration (hoisted: App gets it before this line runs).
 */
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
  // (a duplicate copies the file on disk: its unsaved edits wouldn't go with it)
  if (dirty.length && ['rename', 'move', 'delete', 'duplicate'].includes(body.op)) {
    toast('Save or undo the unsaved changes first', { kind: 'error', files: dirty });
    return null;
  }
  let res;
  try {
    res = await source.pagesOp(body);
    const { files } = await loadSite();
    store.files(Object.fromEntries(res.created.map((f) => [f, files[f]])), res.removed);
    // links and redirects.json the op kept up to date: unsaved edits there stay on top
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
  // Show the new page, follow a renamed one, leave a deleted one.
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
    // a [param] page: from one of its pages (at its depth or deeper) to the same outer page
    const depth = oldPath.split('/').filter(Boolean).length;
    const parts = shown.split('/').filter(Boolean);
    const at = new RegExp(`^${oldPath.replace(/:[a-z][a-z0-9-]*/g, '[^/]+')}`);
    if (at.test(shown)) to = `/${parts.slice(0, depth - 1).join('/')}/`.replace('//', '/');
  }
  if (to) bridge.navigate(to);
  return res;
});

/**
 * What a page op or Save did to links and redirects (src/render/redirects.js): links updated,
 * redirects added, links left pointing at a deleted page, redirects removed because their
 * path is a page (again).
 */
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

/** The site's files from the data layer; takes its media and image lists. */
async function loadSite() {
  const loaded = await dataLayer.load();
  media.manifest = loaded.media || {};
  media.images = loaded.images || {};
  media.r2 = !!loaded.r2;
  return loaded;
}

/** Saved-but-unpublished changes (ui.pub), from the data layer's status(). */
async function refreshStatus() {
  try {
    ui.pub = await dataLayer.status();
  } catch (err) {
    ui.pub = { error: err.message, files: [], ahead: 0 };
  }
}

/** Tell the preview what a click does now (previewClicks). */
function applyClicks() {
  const clicks = previewClicks();
  bridge.clicksChanged();
  clearPick();
  // an element's motion editor lives in the Sections tab's tree: closed anywhere else
  if (clicks !== 'arrange' || ui.pageTab !== 'sections') clearAnim();
  overlay.refresh();
}

/**
 * Show an area: ui.panel (ui.svelte.js, ../areas.js). Leaving Theme closes the type
 * specimen. Only Pages edits: another area is browse (ui.mode).
 */
function setPanel(panel) {
  if (panel !== 'theme') showSpecimen(false);
  const before = previewClicks();
  ui.panel = panel;
  if (panel !== 'pages') ui.originStack = [];
  if (panel !== 'pages' && ui.mode !== 'browse') setMode('browse');
  else applyClicks(before);
}

/**
 * Browse or edit changed (ui.svelte.js setMode): back in browse nothing stays selected and a
 * site part open locks again (the page in the preview is the target); the preview's clicks
 * follow.
 */
function modeChanged(before) {
  if (ui.mode === 'browse') toBrowse();
  applyClicks(before);
}

/** Browse: no selection (no widget, section, pop-up), no site part open. */
function toBrowse() {
  ui.originStack = [];
  closePopup();
  deselect();
  lockPart();
}

/**
 * Theme › Typography's Preview: the type specimen (/__type/, render/layout/type-specimen.js) in
 * the preview (on), or the page it replaced back (off: Close preview, another area).
 */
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

/** The open page's tab: 'sections' | 'page-motion' | 'style' | 'page-settings', or null (no page open). */
function setPageTab(tab) {
  const before = previewClicks();
  ui.pageTab = tab;
  applyClicks(before);
}

// ---------------------------------------------------------------- layout overlay
/** Where widget `id` is in the preview's page file: { file, at, j }, or null. */
function widgetAt(id) {
  const file = targetFile(ui.target, bridge.doc);
  const list = store.current[file]?.sections || [];
  for (const [at, s] of list.entries()) {
    const j = (s.widgets || []).findIndex((widget) => widget.id === id);
    if (j >= 0) return { file, at, j };
  }
  return null;
}

// ---------------------------------------------------------------- preview events
bridge.on('connect', () => {
  ready.reset(); // a new preview page: drawn once it is mounted (navigate, below)
  bridge.clicksChanged();
  clearPick();
  overlay.attach(bridge.doc.defaultView);
  pointer.attach(bridge.doc.defaultView);
  watchMod(bridge.doc.defaultView);
  applyPart();
  pushCurtains();
  // the theme's unsaved values (a page the preview loads renders the saved or drafted ones)
  applyTheme(bridge.doc, store.current[THEME], editorConfig.fonts);
  applyLook();
  headerSeen = headerKey(store.current); // the preview shows this header (a rows edit: no reload)
  siteSeen = siteKey(store.current); // ...and this site (its name typed: no reload)
  ui.previewVersion++;
});

/**
 * Keep the preview's sections in step with the page file after an edit: their order and
 * layout at once, and the sections a structure edit changed rendered again by the dev server
 * and swapped in (src/editor/layout-sync.js). One render at a time, in order.
 */
let rendering = Promise.resolve();
function syncSections(
  { structure = false, only = null } = {},
  root = bridge.doc?.querySelector('[data-router-view]'),
) {
  const stale = syncLayout(bridge.doc, store, { structure, root, href: linkHref });
  if (stale.remount && !stale.length) bridge.api?.remountView();
  // a widget's motion changed: its animation plays again (the whole page's when it lost it)
  else if (!stale.length) for (const el of stale.motion) bridge.replayOne(el);
  // the rows the widgets need now (src/client/modules/rows.js) and the scroll triggers' positions:
  // only when the layout changed. (A refresh with nothing changed, e.g. a section's name typed,
  // could put the preview back at a stale scroll position: it jumped to the top.)
  if (stale.layout) {
    bridge.api?.reflow?.();
    bridge.api?.refresh?.();
  }
  renderSections(stale, root, { only });
}

/**
 * The page's backdrop (src/render/backdrop.js) after an edit: rendered by the dev server and put
 * in place in the preview (its script mounted again, the scroll kept), only when it changed.
 */
let backdropShown = null; // { file, path, json } the preview shows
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

/**
 * The preview's sections that show edited item templates or sources rendered again in place
 * (after their draft reached the dev server, see pushDraft): those whose Lists use the template
 * (widgets/list/template-uses.js; the template editor's preview: its one List), and, for a
 * source, those that list it or show bound values (src/render/layout/bindings.js).
 */
function renderUses({ templates = [], sources = [] }) {
  const content = contentFromFiles(store.current);
  const tpl = templateOfPath(bridge.path() || '');
  for (const root of syncRoots(bridge.doc)) {
    const file = root.dataset.pageFile;
    // the template editor's preview: its page isn't a file (template-preview.js)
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

/**
 * The URL a link (a Button's config.link: a page, an item or an address) has on the preview, as
 * the render writes it (src/render/hrefs.js hrefOf, with the editor's routes and sources): a link
 * edited is set on its element in place, no render (widget-fields.js configStep).
 */
const linkHref = (link) => hrefOf({ ...live.content, routes: live.routes }, link, 'a link');

/** A config value patched in as a CSS variable (patchTexts): the rows and scroll positions again. */
function relayout() {
  bridge.api?.reflow?.();
  bridge.api?.refresh?.();
}

/**
 * Sections `ids` of `root` (the previewed page's view, or the footer) rendered by the dev
 * server and swapped in, in turn. Changes while one waits join it (render-jobs.js).
 */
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
    // the preview between two pages (reloading: no window yet) loads
    // the drafts itself; nothing to swap (else: "null is not a page of …")
    if (!path || !file || !root.isConnected) return;
    try {
      const { html } = await source.render({ path, file, data: store.current[file], ids });
      if (!root.isConnected || bridge.path() !== path) return;
      // the preview stays where it is scrolled (layout-sync.js holdScroll)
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

bridge.on('reload', () => ready.reset()); // the preview page loads again
bridge.on('navigate', (path) => {
  ready.drawn(); // the preview mounted its page
  ui.path = path;
  // a [param] page's page shown: picked again when it is opened (editor state only)
  const shown = live.routeOf(path);
  if (shown?.template && !shown.unbuilt) ui.previewAt[shown.id] = path;
  backdropShown = null;
  syncBackdrop(); // what the page was rendered with (the drafts)
  for (const root of syncRoots(bridge.doc)) {
    markRendered(bridge.doc, store, root);
    syncSections({}, root);
  }
  const url = new URL(location.href);
  url.pathname = path; // the editor's URL is the previewed page's (src/editor/lib/editor-url.js)
  history.replaceState(null, '', editorHref(url));
  // Keep Header/Footer selection; only sync target when browsing pages.
  if (!isTypeSpecimen(path)) ui.specimenFrom = ''; // (left by a link: nothing to go back to)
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
  // Back from a template (returnToOrigin): the List, its pop-up and the scroll put back; any
  // other page than a template's: the way back is gone
  if (returning && path === returning.path) restoreOrigin();
  else if (!templateOfPath(path) && !syncedOfPath(path)) ui.originStack = [];
});
// one way: what was clicked or hovered in the preview goes to ui (quiet: the selection put back
// after a save's reload: kept, but nothing opens for it)
bridge.on('pick', pickElement);
bridge.on('hover', hoverElement);
bridge.on('textPick', selectText);
// the Text widget editor (preview-edit.js, rich.js): its state for the toolbar; an edit ended: its
// section rendered again (the fields' values, the animations' markup)
bridge.on('rich', (state) => (ui.rich = state));
bridge.on('richDone', (edit) => {
  // only its widget swapped in when its section is all that changed (G3: not the section, its
  // images and animations, rendered and played again)
  const [, file, ptr] = /^(.*?)#(\/sections\/\d+\/widgets\/\d+)\//.exec(String(edit || '')) || [];
  const only = file ? store.get(file, ptr)?.id : null;
  for (const root of syncRoots(bridge.doc)) syncSections({ structure: true, only }, root);
  // a template Text: Lists that use it (the template preview too) render once the edit ends
  const id = templateIdOf(String(edit || '').split('#')[0]);
  if (id) pushDraft({ templates: [id] });
});
// After the handlers above: the selection and scroll from before a reload.
bridge.on('navigate', restorePlace);

// ---------------------------------------------------------------- store events
// Typing in one field is one undo step (store.js: same key, no pause of a second); leaving
// the field or Enter ends that step, so the next edit of it is a new one.
document.addEventListener('focusout', () => store.seal(), true);
document.addEventListener(
  'keydown',
  (e) => e.key === 'Enter' && e.target.matches?.('input') && store.seal(),
  true,
);
// every shortcut (keys.js): pressed here, or in the preview (the bridge forwards its keys: 'key')
const onKey = createKeys({ store, bridge, overlay, save, widgetAt });
window.addEventListener('keydown', onKey);
bridge.on('key', onKey);
watchMod(window); // Ctrl/Cmd held: the other sections show blocked (multi-select.js)
// The preview renders the unsaved edits: the dev server gets them after every change
// (POST /__editor/draft; {} once saved), so pages the preview loads show them. Everything
// updates in place: one of the page's own (or the footer's) sections is swapped in
// (syncSections), the sections showing an edited item template or source are rendered again
// (renderUses). Only an edit that changes the routes or the menu (lib/needs-reload.js) loads the
// preview again (bridge.reload), at the same scroll and selection.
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

/**
 * The page's own palette, the header's rows and its menu's place, unsaved, on the preview (theme-vars.js): a page
 * the preview loads renders the saved or drafted ones.
 */
function applyLook() {
  const page = previewFile(bridge.doc);
  if (page) applyPagePalette(bridge.doc, store.current[page]);
  applyHeaderRows(bridge.doc, store.current[HEADER]);
  applyHeaderMenu(bridge.doc, store.current[HEADER]);
}

/** Whether header.json changed beyond its rows (lib/needs-reload.js headerKey) since last looked at. */
let headerSeen = null;
function headerMoved() {
  const key = headerKey(store.current);
  const moved = headerSeen === null || key !== headerSeen;
  headerSeen = key;
  return moved;
}

/** Whether site.json changed (lib/needs-reload.js siteKey) since last looked at. */
let siteSeen = null;
function siteMoved() {
  const key = siteKey(store.current);
  const moved = siteSeen === null || key !== siteSeen;
  siteSeen = key;
  return moved;
}

/**
 * Whether the site's routes (lib/needs-reload.js routesKey) changed since they were last
 * looked at: an item or page added, removed or moved, a slug, a menu's item.
 */
let routesSeen = null;
function routesMoved() {
  const key = routesKey(store.current);
  const moved = routesSeen !== null && key !== routesSeen;
  routesSeen = key;
  return moved;
}

/**
 * A [param] page edited so the page of it shown is gone (its main widget's rules changed):
 * the preview goes to the one it showed last, else its first (pickTarget). True when it went.
 */
function followTemplate() {
  const path = bridge.path();
  const template = ui.target?.template;
  if (!template || !path || live.routeOf(path)) return false;
  updatePages(); // (the target falls back to another page: the path is gone)
  const entry = ui.pages.find((e) => e.template === template);
  if (!entry?.items?.length) return false;
  pickTarget(entry);
  return true;
}

let animTimer = 0;
store.on(({ files, source: src, structure: _structure, edits }) => {
  const page = previewFile(bridge.doc);
  // the files whose sections the preview swaps in place: the page's and the footer's
  const roots = syncRoots(bridge.doc);
  const routes = files.some(routesFile) && routesMoved();
  const site = files.includes(SITE) && siteMoved();
  const header = files.includes(HEADER) && headerMoved();
  // saved: the files on disk caught up (Save reloads when it needs to); from disk: the
  // preview reloads itself (onDiskChange)
  // a Text widget typed into in place: the preview shows it already (its section renders
  // again when the edit ends: richDone); an undo or redo while it is edited ends the edit
  const typed = src?.nodeType === 1 && src.isContentEditable;
  // theme.json: role colors, CSS variables and the color-scheme meta, put on the preview at once (theme-vars.js)
  if (files.includes(THEME)) applyTheme(bridge.doc, store.current[THEME], editorConfig.fonts);
  // a page's own palette, the header's rows: the same, in place (theme-vars.js)
  if (files.includes(page) || files.includes(HEADER)) applyLook();
  // the site's name (site.json): the logo and what falls back to it, in place (shell-sync.js)
  if (files.includes(SITE)) applySiteName(bridge.doc, store, live.content, bridge.patchText);
  if (src === 'saved' || src === 'rebase') pushDraft();
  else if (files.some((f) => f !== ANIMATIONS))
    pushDraft({
      reload: needsReload(files, { routes, site, header }),
      // an item template: every List using it renders again (the template editor's preview too)
      // not while its Text is being typed: that would swap the List and end the edit
      templates: typed ? [] : files.map(templateIdOf).filter(Boolean),
      sources: typed ? [] : files.map((f) => sourceIdOf(f) || schemaIdOf(f)).filter(Boolean),
    });
  // theme.json alone (a Theme field, a color picker dragged): only the look, put in above;
  // no text, section or page row of the preview changed, so nothing more to look at
  if (files.every((f) => f === THEME)) return;
  // a template's or synced section's name: its row in the pages list
  if (files.some((f) => templateIdOf(f) || syncedIdOf(f))) updatePages();
  // After a save the files on disk caught up with us: nothing changes in the preview.
  if (src === 'saved') return;
  const textChanged = files.some((f) => f !== ANIMATIONS);
  if ((src === 'undo' || src === 'redo') && bridge.richEditing) bridge.endRich();
  // a text typed in a widget's field (a button's label, a hero's name, an emptied eyebrow) or
  // a config value shown as a CSS variable (a List's gap): put into its elements in the
  // preview, and its section counts as rendered (layout-sync.js patchTexts): nothing to render
  const patched =
    !typed &&
    !!edits?.length &&
    roots.some((root) =>
      patchTexts(root, store, edits, bridge.patchText, { layout: relayout, href: linkHref }),
    );
  // patched: the sections show the file already (the layout is the same), nothing to look at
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
    // every [data-edit] of the page looked at again: an undo, a redo, a rebase or anything the
    // targeted patch didn't cover (a header label, a source's item, an image)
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

// ---------------------------------------------------------------- saving
/**
 * Before a Save: item pages whose path changed (a slug or name edited in a source) get a
 * redirect from the old path, and links to it follow. One undo step. Returns what changed.
 */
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

/**
 * Write the changed files to content/ (a draft). quiet: no toast (the Publish modal saves
 * first and shows its own result). Returns false when it failed.
 */
async function save({ quiet = false } = {}) {
  // an edit still on its way (a widget just picked in Add widget) is saved with the rest (F103)
  await editsLanded();
  const followed = ui.saving ? null : followItems();
  const dirty = store.dirtyFiles();
  if (!dirty.length) return true;
  if (ui.saving) return false;
  ui.saving = true;
  try {
    // what is sent is what becomes saved: an edit made while the request runs stays unsaved
    const sent = Object.fromEntries(dirty.map((f) => [f, structuredClone(store.current[f])]));
    // the preview shows the edits already (in place, or reloaded when they needed it); it loads
    // again only when what was saved changed the routes or the menu (lib/needs-reload.js)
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
    flushDraft(); // nothing unsaved: the copy goes
    // the preview's item page moved (its slug changed): show it at its new path; else only
    // the preview reloads (when it needs to), at the same scroll and selection
    const moved = followed?.moves.get(ui.path);
    if (moved) bridge.navigate(moved);
    else if (reload && bridge.path()) bridge.reload();
    if (!quiet) toast('Saved', { kind: 'ok', files: dirty, note: '(draft, not published)' });
    if (followed) movedToast(followed);
    ui.status = `Saved ${plural(dirty.length, 'file')} · ${new Date().toLocaleTimeString()}`;
    return true;
  } catch (err) {
    // loud: a window that stays until it is dismissed, naming what wasn't saved (F80); the
    // edits stay, and so does their copy in localStorage (draft-copy.js)
    openSaveFailed({ message: err.message, files: dirty });
    flushDraft();
    return false;
  } finally {
    ui.saving = false;
    refreshStatus();
  }
}

// ---------------------------------------------------------------- changes on disk
/**
 * The dev server reports content/, media and template changes as "site:changed"
 * (src/cli/vite-plugin-static-site.mjs) instead of reloading the editor. Our own saves
 * already reloaded the preview. Anything else (the IDE, a git checkout, new media):
 * content files on disk become the base with unsaved edits kept on top (store.rebase),
 * then the preview reloads. A burst of changes is handled once.
 */
let diskTimer = 0;
// Saves done: a disk load that started before one finished read the files before it wrote
// them; rebasing on that would make the saved edits look unsaved again (or undo them)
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
// the dev server reloads the editor itself (its code changed, not content): the unsaved edits
// are kept and put back (keep-unsaved.js)
import.meta.hot?.on('vite:beforeFullReload', () => keepUnsaved(store, sessionStorage));

// ---------------------------------------------------------------- unsaved copy (F80)
/** The localStorage key of this site's unsaved copy (draft-copy.js); set at boot. */
let draftAt = '';
let offering = false; // kept edits offered back: the copy waits for Restore or Discard
let copyTimer = 0;
/** The unsaved edits copied now (none: the copy goes); not while one is offered back. */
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
/** Restore: the kept edits on top of the files, one undo step; files changed since are said. */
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
/** Discard: the kept edits thrown away. */
function discardDraft() {
  offering = false;
  clearDraft(localStorage, draftAt);
  flushDraft();
}

// ---------------------------------------------------------------- boot
async function boot() {
  ui.status = 'Loading content…';
  let loaded;
  try {
    loaded = await loadSite();
  } catch (err) {
    ui.loadError = err.message; // App shows it instead of the editor
    ready.failed(`Could not load content: ${err.message}`);
    return;
  }
  store.load(loaded.files);
  const kept = restoreUnsaved(store, sessionStorage);
  draftAt = draftKey(location.origin, store.base[SITE]?.name);
  // edits kept from an earlier visit (a reload, a closed tab): offered back, not put back
  // unasked. The dev server's own reload (kept, above) has them back already.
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
  routesSeen = routesKey(store.current); // what the preview's first load shows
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
// a widget row clicked: it scrolls into view in the preview when out of it (overlay.js)
hooks.reveal = (id) => overlay.reveal(id);
// the preview caught up with the edits: the renders queued (an Auto size, typed text) swapped in,
// then its rows flowed (rows.js) on the next frame. Never forever: a background tab paints no
// frames, a render may not answer (lib/settle.js; G1, F104)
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
