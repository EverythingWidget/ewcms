import {
  ui,
  clearAnim,
  clearPick,
  pickElement,
  selectText,
  hoverElement,
} from '../svelte/state/ui.svelte.js';
import { headerLookOf } from '../../render/theme/header-look.js';
import { restorePlace } from '../svelte/state/persist.js';
import { toast } from '../svelte/state/toasts.svelte.js';
import { media, onSized } from '../svelte/state/media.svelte.js';
import { frameOr } from '../lib/settle.js';
import { editorHref } from '../lib/editor-url.js';
import { curtainOverrides } from '../../render/content/routes.js';
import { pathKey } from '../../render/content/redirects.js';
import { BACKDROP } from '../../render/backdrop.js';
import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  THEME,
  CUSTOM_CSS,
  contentFromFiles,
  schemaIdOf,
  sourceIdOf,
  syncedIdOf,
  templateIdOf,
} from '../../render/content/files.js';
import {
  applyHeaderMenu,
  applyHeaderRoleColors,
  applyHeaderRows,
  applyHeaderSurface,
  applyPagePalette,
  applyTheme,
} from '../theme-vars.js';
import { markRendered, patchTexts, previewFile, syncLayout, syncRoots } from '../overlay/layout-sync.js';
import { previewHtml, renderPreview } from './preview-render.js';
import { applySiteName } from './shell-sync.js';
import { applyCustomCss } from '../../client/custom-css.js';
import { hrefOf } from '../../render/hrefs.js';
import { watchMod } from '../keys.js';
import { syncedOfPath } from '../../render/synced-preview.js';
import { PREVIEW_PAGE, templateOfPath, templatePreview } from '../../widgets/list/template-preview.js';
import { sectionsUsing } from '../../widgets/list/template-uses.js';
import {
  headerFile,
  headerKey,
  needsReload,
  routesFile,
  routesKey,
  siteFile,
  siteKey,
} from '../lib/needs-reload.js';
import { isTypeSpecimen } from '../../render/layout/type-specimen.js';
import { itemEdit, setItemEdit } from '../lib/item-section.js';
import { isFromRef } from '../../render/content/files.js';

export function createPreviewSync({
  store,
  live,
  bridge,
  overlay,
  pointer,
  ready,
  nav,
  fonts,
  sendDraft,
  draftDelay = 250,
}) {
  const { updatePages, applyPart, pickTarget, restoreOrigin } = nav;

  function pushCurtains() {
    bridge.api?.setPageCurtains?.(curtainOverrides(live.routes));
  }

  // a text typed into a widget or a field (a string, or a rich text body: lines of runs) can't
  // change a page's transition or its route, so the curtains stay as they were pushed
  const isText = (v) =>
    typeof v === 'string' ||
    (Array.isArray(v) &&
      v.every(
        (line) =>
          typeof line === 'string' ||
          (line && typeof line === 'object' && ('text' in line || 't' in line)),
      ));
  const textOnlyEdit = (files, edits) =>
    Array.isArray(edits) &&
    edits.length > 0 &&
    !files.some((f) => f === 'routes.json' || sourceIdOf(f) || schemaIdOf(f)) &&
    edits.every(
      (e) =>
        e.ptr !== '' &&
        !/^\/(transition|sections)$/.test(e.ptr) &&
        (isText(e.after) || (e.after === undefined && isText(e.before))),
    );

  bridge.on('connect', () => {
    ready.reset();
    bridge.clicksChanged();
    clearPick();
    overlay.attach(bridge.doc.defaultView);
    pointer.attach(bridge.doc.defaultView);
    watchMod(bridge.doc.defaultView);
    applyPart();
    pushCurtains();
    applyTheme(bridge.doc, store.current[THEME], fonts);
    applyCustomCss(bridge.doc, store.current[CUSTOM_CSS]);
    applyLook();
    headerSeen = headerKey(store.current);
    siteSeen = siteKey(store.current);
    ui.previewVersion++;
  });

  function syncSections(
    { structure = false, only = null, force = null } = {},
    root = bridge.doc?.querySelector('[data-router-view]'),
  ) {
    const stale = syncLayout(bridge.doc, store, { structure, root, href: linkHref, force });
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
    const { html, error } = previewHtml(store, media, { path, file, ids: [BACKDROP] });
    if (error) toast(`Preview: ${error}`, { kind: 'error' });
    else bridge.api?.setBackdrop?.(html[BACKDROP]);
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
          if (s.querySelector('[data-bound], [data-property]') || s.hasAttribute('data-from'))
            ids.add(s.dataset.sec);
      renderSections([...ids], root);
    }
  }

  const linkHref = (link) => hrefOf(live.ctx, link, 'a link');

  function relayout() {
    bridge.api?.reflow?.();
    bridge.api?.refresh?.();
  }

  const held = new Map();
  function renderSections(
    stale,
    root = bridge.doc?.querySelector('[data-router-view]'),
    { only = null } = {},
  ) {
    const path = bridge.path();
    if (!stale.length || !root?.isConnected || !root.dataset.pageFile || !path) return;
    const done = renderPreview({
      doc: bridge.doc,
      store,
      media,
      root,
      path,
      ids: stale,
      only,
      swapped: (kind) => (kind === 'widget' ? bridge.api?.reflow?.() : bridge.api?.remountView()),
    });
    if (done.error) toast(`Preview: ${done.error}`, { kind: 'error' });
    else if (done.held) held.set(root, new Set([...(held.get(root) || []), ...stale]));
  }
  onSized(() => {
    for (const [root, ids] of held) {
      held.delete(root);
      renderSections([...ids], root);
    }
  });

  bridge.on('reload', () => ready.reset());
  bridge.on('navigate', (path) => {
    ready.drawn();
    ui.path = pathKey(path);
    if (ui.editFrom && path !== itemEdit().path) ui.editFrom = '';
    setItemEdit({ path });
    const shown = live.routeOf(path);
    if (shown?.template && !shown.unbuilt) ui.previewAt[shown.pid] = path;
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
      ui.target = { kind: 'page', pid: shown?.pid, path, title: path === '/' ? 'Home' : path };
    }
    updatePages();
    applyPart();
    ui.previewVersion++;
    clearAnim();
    const back = nav.returning();
    if (back && path === back.path) restoreOrigin();
    else if (!templateOfPath(path) && !syncedOfPath(path)) ui.originStack = [];
  });
  bridge.on('pick', pickElement);
  bridge.on('hover', hoverElement);
  bridge.on('textPick', selectText);
  bridge.on('rich', (state) => (ui.rich = state));
  bridge.on('richDone', (edit) => {
    const [, file, ptr] =
      /^(.*?)#(\/(?:sections\/[^/]+|items\/\d+\/[^/]+)\/widgets\/[^/]+)\//.exec(String(edit || '')) ||
      [];
    const only = file ? store.get(file, ptr)?.id : null;
    for (const root of syncRoots(bridge.doc)) syncSections({ structure: true, only }, root);
    const id = templateIdOf(String(edit || '').split('#')[0]);
    if (id) pushDraft({ templates: [id] });
  });
  bridge.on('navigate', restorePlace);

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
        await sendDraft(Object.fromEntries(store.dirtyFiles().map((f) => [f, store.current[f]])));
      } catch (err) {
        toast(`Preview: ${err.message}`, { kind: 'error' });
      }
      if (followTemplate()) return;
      if (again && bridge.path()) bridge.reload();
      else if (uses.templates.length || uses.sources.length) renderUses(uses);
    }, draftDelay);
  }

  function applyLook() {
    const page = previewFile(bridge.doc);
    if (page) applyPagePalette(bridge.doc, store.current[page]);
    const header = headerLookOf(store.current[THEME], store.current[HEADER]);
    applyHeaderRows(bridge.doc, header);
    applyHeaderMenu(bridge.doc, header);
    applyHeaderRoleColors(bridge.doc, header);
    applyHeaderSurface(bridge.doc, header);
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
    const routes = files.some(routesFile) && !textOnlyEdit(files, edits) && routesMoved();
    const site = files.some(siteFile) && siteMoved();
    const header = files.some(headerFile) && headerMoved();
    const typed = src?.nodeType === 1 && src.isContentEditable;
    if (files.includes(THEME)) applyTheme(bridge.doc, store.current[THEME], fonts);
    if (files.includes(CUSTOM_CSS) || src === 'load' || src === 'rebase' || src === 'saved')
      applyCustomCss(bridge.doc, store.current[CUSTOM_CSS]);
    if (files.includes(page) || files.includes(HEADER) || files.includes(THEME)) applyLook();
    if (files.some(siteFile)) applySiteName(bridge.doc, store, live.content, bridge.patchText);
    if (src === 'saved' || src === 'rebase') pushDraft();
    // the boot load is no edit: nothing to send, and a draft push would reload the preview for nothing
    else if (src !== 'load' && files.some((f) => f !== ANIMATIONS))
      pushDraft({
        reload: needsReload(files, { routes, site, header }),
        templates: typed ? [] : files.map(templateIdOf).filter(Boolean),
        sources: typed ? [] : files.map((f) => sourceIdOf(f) || schemaIdOf(f)).filter(Boolean),
      });
    if (files.every((f) => f === THEME || f === CUSTOM_CSS)) return;
    if (files.some((f) => templateIdOf(f) || syncedIdOf(f))) updatePages();
    if (src === 'saved') return;
    const textChanged = files.some((f) => f !== ANIMATIONS);
    // an undo, redo, rebase or restore while a Text is being typed: what the Text shows was typed,
    // and the snapshot still has the text from before typing, so the Text is redrawn from the content
    const redraw =
      ['undo', 'redo', 'rebase', 'restore'].includes(src) && bridge.richEditing
        ? bridge.rich?.widget || null
        : null;
    if ((src === 'undo' || src === 'redo') && bridge.richEditing) bridge.endRich();
    const patched =
      !typed &&
      !!edits?.length &&
      roots.some((root) =>
        patchTexts(root, store, edits, bridge.patchText, { layout: relayout, href: linkHref }),
      );
    if (!patched)
      for (const root of roots)
        if (
          files.includes(root.dataset.pageFile) ||
          (root.dataset.pageFile === FOOTER && files.includes(page)) ||
          (files.some((f) => sourceIdOf(f)) &&
            (store.current[root.dataset.pageFile]?.sections || []).some(isFromRef))
        )
          // content or config too (keyOf), not only a flagged structure edit: else the preview
          // can stay stale until a reload. Not while a Text is being typed (that would end it).
          syncSections({ structure: !typed, force: redraw }, root);
    if (files.includes(page)) syncBackdrop();
    if (textChanged) {
      if (!textOnlyEdit(files, edits)) pushCurtains();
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

  async function settled() {
    const win = bridge.doc?.defaultView;
    if (win) await frameOr(win);
    bridge.api?.reflow?.();
  }

  function markSeen() {
    routesSeen = routesKey(store.current);
    siteSeen = siteKey(store.current);
  }

  return { pushDraft, pushCurtains, settled, markSeen };
}
