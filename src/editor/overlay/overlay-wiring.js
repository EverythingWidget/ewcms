import {
  ui as uiState,
  selectWidgets,
  selectSection,
  closePopup,
  openPopup,
} from '../svelte/state/ui.svelte.js';
import { undoToast, toast } from '../svelte/state/toasts.svelte.js';
import { COLS } from '../../render/layout/grid.js';
import { HEADER_ITEM_IDS, headerRowsOf, placeHeaderItem } from './header-menu.js';
import { targetFile } from './layout-sync.js';
import { fromHost, shownSection } from '../lib/item-section.js';
import {
  linkWidget,
  moveWidgets,
  placeWidget,
  setWidget,
  placePhone,
  setSectionRows,
} from './layout-ops.js';

export function createOverlayWiring({ store, ui = uiState, bridge }) {
  function widgetAt(id) {
    const file = targetFile(ui.target, bridge.doc);
    const list = store.current[file]?.sections || [];
    for (const [at] of list.entries()) {
      const s = shownSection(store, file, at);
      const j = (s?.widgets || []).findIndex((widget) => widget.id === id);
      if (j >= 0) return { file, at, j };
    }
    return null;
  }

  function nudgeMenu(id, dc, dr, from) {
    const bottom = headerRowsOf(bridge.doc);
    if (!from || !bottom) return;
    const col = Math.min(Math.max(1, from.col + dc), COLS - from.span + 1);
    const row = Math.min(Math.max(1, from.row + dr), bottom - from.rows + 1);
    placeHeaderItem(store, id, { ...from, col, row }, bottom);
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
      if (!HEADER_ITEM_IDS.includes(id)) openPopup();
    },
    onselect(ids) {
      closePopup();
      selectWidgets(ids);
    },
    ongroupmove(ids, dc, dr, { phone = false, places = {}, rows = 0 } = {}) {
      if (HEADER_ITEM_IDS.includes(ids[0])) return nudgeMenu(ids[0], dc, dr, places[ids[0]]);
      const found = widgetAt(ids[0]);
      if (found) moveWidgets(store, found.file, found.at, ids, dc, dr, { phone, places, rows });
    },
    onplace(id, pos, { phone = false, places = {}, rows = 0, size } = {}) {
      if (HEADER_ITEM_IDS.includes(id)) return void (!phone && placeHeaderItem(store, id, pos, headerRowsOf(bridge.doc)));
      const found = widgetAt(id);
      if (!found) return;
      if (phone) placePhone(store, found.file, found.at, found.j, pos, { places, rows });
      else placeWidget(store, found.file, found.at, found.j, pos, undefined, { places, rows, size });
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
    ontable(id, rows) {
      const found = widgetAt(id);
      if (!found) return;
      const host = fromHost(store, found.file, found.at);
      const file = host ? host.file : found.file;
      const ptr = host
        ? `${host.ptr}/widgets/${found.j}/rows`
        : `/sections/${found.at}/widgets/${found.j}/rows`;
      store.set(file, ptr, rows, { source: 'preview', structure: true });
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
