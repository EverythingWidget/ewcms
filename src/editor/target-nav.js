import { tick } from 'svelte';
import {
  ui,
  selectWidgets,
  previewClicks,
  clearPick,
  clearSelection,
  openPopup,
  closePopup,
  closeWidgetPopup,
  clearAnim,
  setMode,
  deselect,
  setForm,
} from './svelte/state/ui.svelte.js';
import { widgetTabOf } from './forms/widget-tabs.js';
import { popOrigin, pushOrigin } from './lib/template-origin.js';
import { toast } from './svelte/state/toasts.svelte.js';
import * as source from './lib/source.js';
import { oneAtATime } from './lib/one-at-a-time.js';
import { pageMenu } from './lib/page-entries.js';
import { pageShowing } from './lib/pages.js';
import { pathOfId } from '../render/content/routes.js';
import { pageFileOf, isPattern, slugOfPage, sourceFile, templateFile } from '../render/content/files.js';
import { blankItemSection, itemPageOf, setItemEdit } from './lib/item-section.js';
import { isObject } from '../render/is.js';
import { closeDialog } from './svelte/dialogs/dialogs.svelte.js';
import { fits } from '../render/content/redirects.js';
import { setPartOpen } from './overlay/layout-sync.js';
import { syncedOfPath } from '../render/synced-preview.js';
import { templateOfPath } from '../widgets/list/template-preview.js';
import { TYPE_SPECIMEN, isTypeSpecimen } from '../render/layout/type-specimen.js';
import { EDIT_PANEL, panelForTarget, partOf } from './areas.js';

export function createTargetNav({
  store,
  live,
  bridge,
  overlay,
  saveFlow,
  startPath,
  api = source,
}) {
  const { loadSite, refreshStatus, movedToast } = saveFlow;

  function updatePages() {
    const path = bridge.path() || startPath();
    ui.pages = pageMenu(store.current, live.routes);
    if (ui.target?.kind !== 'part') ui.target = shownPage(path, ui.target);
  }

  const createSource = oneAtATime(async (name) => {
    try {
      const res = await api.sourcesOp({ op: 'add', name });
      store.files(res.files);
      refreshStatus();
      return res.id;
    } catch (err) {
      toast(err.message, { kind: 'error' });
      return null;
    }
  });
  ui.createSource = createSource;

  ui.openTemplate = (id, { back = false } = {}) => {
    const entry = ui.pages.find((i) => i.kind === 'item-template' && i.id === id);
    if (!entry) return void toast('That template no longer exists.', { kind: 'error' });
    const stack = back ? pushOrigin(ui.originStack, originHere()) : [];
    closeWidgetPopup();
    if (ui.panel !== EDIT_PANEL) setPanel(EDIT_PANEL);
    setMode('edit');
    pickTarget(entry);
    ui.originStack = stack;
  };

  ui.openItemSection = (source, itemId, property) => {
    const route = itemPageOf(live.routes, source, itemId);
    if (!route) return void toast('That item page no longer exists.', { kind: 'error' });
    const file = sourceFile(source);
    const list = store.current[file]?.items;
    const index = Array.isArray(list) ? list.findIndex((it) => it?.id === itemId) : -1;
    if (index < 0) return void toast('That item no longer exists.', { kind: 'error' });
    if (!isObject(list[index]?.[property])) {
      const taken = new Set(
        (store.current[pageFileOf(route.pid)]?.sections || []).map((s) => s?.id).filter(Boolean),
      );
      store.set(file, `/items/${index}/${property}`, blankItemSection(taken), {
        source: 'panel',
        structure: true,
      });
    }
    closeDialog('sources');
    const entry = ui.pages.find((p) => p.kind === 'page' && p.template === route.pid);
    if (!entry) return void toast('That item page no longer exists.', { kind: 'error' });
    closeWidgetPopup();
    if (ui.panel !== EDIT_PANEL) setPanel(EDIT_PANEL);
    setMode('edit');
    ui.editFrom = property;
    setItemEdit({ path: route.path, editFrom: property });
    pickTarget(entry, route.path);
    ui.editFrom = property;
    setItemEdit({ path: route.path, editFrom: property });
    bridge.reload();
  };

  ui.doneFrom = () => {
    ui.editFrom = '';
    setItemEdit({ editFrom: '' });
    bridge.reload();
  };

  ui.openSynced = (id) => {
    const entry = ui.pages.find((i) => i.kind === 'synced' && i.id === id);
    if (!entry) return void toast('That synced section no longer exists.', { kind: 'error' });
    const stack = ui.target?.kind === 'page' ? pushOrigin([], originHere()) : [];
    closeWidgetPopup();
    if (ui.panel !== EDIT_PANEL) setPanel(EDIT_PANEL);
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
      widgetTab: widgetTabOf(ui.form),
      panelY: document.querySelector('.app__panel .app__body')?.scrollTop || 0,
      popupY: (document.querySelector('.settings-popup .settings-popup__panel:not([aria-hidden="true"])') || document.querySelector('.settings-popup .settings-popup__body'))?.scrollTop || 0,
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
                i.kind === 'page' && (target.pid ? i.pid === target.pid : i.path === target.path),
            );
    if (!entry) {
      ui.originStack = [];
      return false;
    }
    closeWidgetPopup();
    if (ui.panel !== panelForTarget(entry)) setPanel(panelForTarget(entry));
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
    if (!o.widget) return;
    if (o.widgetTab) setForm(o.widget + '/' + o.widgetTab);
    selectWidgets([o.widget]);
    await tick();
    await new Promise((r) => requestAnimationFrame(() => r()));
    const panel = document.querySelector('.app__panel .app__body');
    if (panel) panel.scrollTop = o.panelY;
    if (o.popup === false) return;
    openPopup();
    await tick();
    await new Promise((r) => requestAnimationFrame(() => r()));
    const body = document.querySelector('.settings-popup .settings-popup__panel:not([aria-hidden="true"])') || document.querySelector('.settings-popup .settings-popup__body');
    if (body) body.scrollTop = o.popupY;
  }

  function shownPage(path = bridge.path() || '/', was = null) {
    const tpl = templateOfPath(path);
    const own = tpl && ui.pages.find((i) => i.kind === 'item-template' && i.id === tpl);
    if (own) return own;
    const sy = syncedOfPath(path);
    const synced = sy && ui.pages.find((i) => i.kind === 'synced' && i.id === sy);
    if (synced) return synced;
    return pageShowing(ui.pages, path, was);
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

  let landing = null;
  bridge.on('navigate', (path) => {
    if (landing?.path === path) landing.done(true);
  });
  function landOn(path) {
    landing?.done(false);
    return new Promise((resolve) => {
      const wait = {
        path,
        done: (ok) => {
          if (landing === wait) landing = null;
          resolve(ok);
        },
      };
      landing = wait;
    });
  }

  function pickTarget(item, path) {
    landing?.done(false);
    if (!item) return;
    ui.originStack = [];
    if (!ui.editFrom) setItemEdit({ editFrom: '' });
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
    ui.target = route ? { ...item, file: pageFileOf(route.pid) } : item;
    applyPart();
    if (!to) {
      toast(`${item.path} has no pages to show`, { kind: 'error' });
      return;
    }
    const shown = landOn(to);
    bridge.navigate(to);
    return shown;
  }

  function pagesOp(body) {
    return pagesQueued(body);
  }
  const pagesQueued = oneAtATime(async (body) => {
    const dirty = store.dirtyFiles().filter((f) => body.id && f === pageFileOf(body.id));
    if (dirty.length && ['slug', 'delete', 'duplicate'].includes(body.op)) {
      toast('Save or undo the unsaved changes first', { kind: 'error', files: dirty });
      return null;
    }
    const slugPath = (pid) => {
      const slug = slugOfPage(store.current, pid);
      return slug === null ? undefined : pathOfId(slug);
    };
    const oldPath = body.id && slugPath(body.id);
    let res;
    try {
      res = await api.pagesOp(body);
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
    const showsIt =
      !!oldPath && (shown === oldPath || (isPattern(oldPath) && fits(oldPath, shown)));
    const pathOf = (pid) => live.routes.find((r) => r.pid === pid)?.path ?? slugPath(pid);
    let to = null;
    if (body.op === 'add' || body.op === 'duplicate') to = pathOf(res.id);
    else if (body.op === 'slug' && showsIt && slugPath(res.id) !== oldPath) to = pathOf(res.id);
    else if (body.op === 'home') to = '/';
    else if (body.op === 'delete' && showsIt) to = '/';
    if (to) bridge.navigate(to);
    return res;
  });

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
    const part = partOf(panel);
    if (panel !== EDIT_PANEL) ui.originStack = [];
    if (part) {
      pickTarget(ui.pages.find((i) => i.kind === 'part' && i.id === part));
      setMode('edit');
      applyClicks(before);
    } else if (panel !== EDIT_PANEL && ui.mode !== 'browse') setMode('browse');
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

  return {
    updatePages,
    shownPage,
    pickTarget,
    applyPart,
    lockPart,
    applyClicks,
    setPanel,
    setPageTab,
    modeChanged,
    showSpecimen,
    returnToOrigin,
    restoreOrigin,
    returning: () => returning,
    pagesOp,
    createSource,
  };
}
