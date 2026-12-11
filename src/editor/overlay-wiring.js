// The overlay's wiring: what the overlay asks the editor to do (pick, open, select, place, size,
// link, rows) becomes a change in the store, and where the overlay reads the preview from the
// bridge (draw, boxed, afterFrame).
import {
  ui as uiState,
  selectWidgets,
  selectSection,
  closePopup,
  openPopup,
} from './svelte/state/ui.svelte.js';
import { undoToast, toast } from './svelte/state/toasts.svelte.js';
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

/**
 * Takes the store, the editor ui and the preview bridge; returns `overlay`: the callbacks for
 * createOverlay (overlay.js); and `widgetAt(id)`: where a widget is in the target's
 * file ({ file, at, j }), for the keys too.
 */
export function createOverlayWiring({ store, ui = uiState, bridge }) {
  function widgetAt(id) {
    const file = targetFile(ui.target, bridge.doc);
    const list = store.current[file]?.sections || [];
    for (const [at, s] of list.entries()) {
      const j = (s.widgets || []).findIndex((widget) => widget.id === id);
      if (j >= 0) return { file, at, j };
    }
    return null;
  }

  function nudgeMenu(dc, dr, from) {
    const bottom = headerRowsOf(bridge.doc);
    if (!from || !bottom) return;
    const col = Math.min(Math.max(1, from.col + dc), COLS - from.span + 1);
    const row = Math.min(Math.max(1, from.row + dr), bottom - from.rows + 1);
    placeMenu(store, { ...from, col, row }, bottom);
  }

  const overlay = {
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
        toast("Can’t link those widgets (another section’s, or a loop)", { kind: 'error' });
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
  };
  return { overlay, widgetAt };
}
