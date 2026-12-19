import {
  ui,
  previewClicks,
  pickElement,
  selectLink,
  selectWidgets,
  deselect,
  setMod,
} from './svelte/state/ui.svelte.js';
import { closeDialog, topDialog } from './svelte/dialogs/dialogs.svelte.js';
import { undoToast } from './svelte/state/toasts.svelte.js';
import { layerWidget, removeWidgets } from './overlay/layout-ops.js';
import { shownRowsBoth } from './overlay/shown-rows.js';
import { targetFile } from './overlay/layout-sync.js';
import { nudgeStep, selectedIds } from './overlay/multi-select.js';
import { widgetType } from '../widgets/index.js';

export const typing = (t) => !!t?.closest?.('input, textarea, select, [contenteditable]');

export const isShortcut = (e) =>
  ((e.metaKey || e.ctrlKey) && /^[sezyk]$/i.test(e.key)) ||
  ((e.key === 'Enter' || e.key.length === 1) &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !typing(e.target)) ||
  e.key === 'Escape' ||
  ((e.key === '[' || e.key === ']') && !typing(e.target)) ||
  (/^(Arrow(Left|Right|Up|Down)|Delete|Backspace)$/.test(e.key) && !typing(e.target));

export function watchMod(win) {
  const track = (e) => setMod(e.ctrlKey || e.metaKey);
  win.document.addEventListener('keydown', track, true);
  win.document.addEventListener('keyup', track, true);
  win.addEventListener('blur', () => setMod(false));
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function createKeys({ store, bridge, overlay, save, widgetAt }) {
  function linkKey(e) {
    if (!['Delete', 'Backspace'].includes(e.key) || !ui.link) return;
    if (typing(e.target)) return;
    e.preventDefault();
    overlay.deleteLink();
  }

  function selectionKey(e) {
    if (e.defaultPrevented || previewClicks() !== 'arrange' || e.altKey || e.ctrlKey || e.metaKey)
      return;
    if (
      e.target.closest?.('input, textarea, select, [contenteditable], dialog, .settings-popup, [role="menu"]')
    )
      return;
    if (ARROWS[e.key] && selectedIds(ui).length) {
      const [x, y] = ARROWS[e.key];
      const n = nudgeStep(e.shiftKey);
      if (overlay.nudge(x * n, y * n)) e.preventDefault();
    } else if (
      (e.key === 'Enter' || (e.key.length === 1 && !'[]'.includes(e.key))) &&
      selectedIds(ui).length === 1 &&
      !e.target.closest?.('button, a, [role="button"]')
    ) {
      const typed = e.key === 'Enter' || e.key === ' ' ? '' : e.key;
      if (bridge.editWidget(selectedIds(ui)[0], typed)) e.preventDefault();
    } else if (['Delete', 'Backspace'].includes(e.key) && selectedIds(ui).length && !ui.link) {
      const selected = selectedIds(ui);
      const found = widgetAt(selected[0]);
      if (!found) return;
      e.preventDefault();
      const widgets = store.get(found.file, '/sections')?.[found.at]?.widgets || [];
      const ids = widgets.map((w) => w?.id);
      const only = selected.length === 1 && widgets.find((w) => w?.id === selected[0]);
      const deleted = only
        ? `${widgetType(only.type)?.label || only.type || 'Widget'} deleted`
        : `${selected.length} widgets deleted`;
      shownRowsBoth(bridge.doc, ids).then((shown) => {
        if (!removeWidgets(store, found.file, found.at, selected, shown)) return;
        selectWidgets([]);
        undoToast(store, deleted);
      });
    }
  }

  function appKey(e) {
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const inField =
      e.target instanceof Element &&
      e.target.matches?.('textarea, input:not([type="checkbox"], [type="range"])') &&
      e.target.ownerDocument === document;
    if (mod && k === 's') {
      e.preventDefault();
      save();
    } else if (mod && k === 'e' && e.shiftKey) {
      e.preventDefault();
      location.href = bridge.path() || '/';
    } else if (mod && (k === 'z' || k === 'y') && !inField) {
      e.preventDefault();
      if (k === 'y' || e.shiftKey) store.redo();
      else store.undo();
    } else if ((e.key === '[' || e.key === ']') && !e.metaKey && (!e.ctrlKey || e.altKey)) {
      const inText =
        e.target instanceof Element &&
        e.target.closest?.('input, textarea, select, [contenteditable]');
      if (inText || previewClicks() !== 'arrange' || !ui.widget || ui.viewport === 'phone') return;
      const file = targetFile(ui.target, bridge.doc);
      const list = store.get(file, '/sections') || [];
      for (const [at, s] of list.entries()) {
        const j = (s?.widgets || []).findIndex((widget) => widget?.id === ui.widget);
        if (j < 0) continue;
        e.preventDefault();
        layerWidget(store, file, at, j, e.key === ']' ? 1 : -1);
        break;
      }
    } else if (e.key === 'Escape') {
      if (e.target instanceof Element && e.target.closest('.settings-popup')) return;
      if (topDialog()) {
        e.preventDefault();
        closeDialog();
      } else {
        if (ui.picked) pickElement(null);
        if (previewClicks() === 'arrange' && !inField) {
          if (ui.link) selectLink(null);
          else if (ui.widget || ui.section || ui.multi.length || ui.selSection) deselect();
        }
      }
    }
  }

  return function onKey(e) {
    linkKey(e);
    selectionKey(e);
    appKey(e);
  };
}
