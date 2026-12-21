import { placeOf } from '../../render/layout/index.js';
import { HEADER_AREAS, areaStored } from '../../render/shell/header-menu.js';
import { HEADER } from '../../render/content/files.js';

export const MENU_ID = 'menu';
export const HEADER_ITEM_IDS = Object.keys(HEADER_AREAS);
export const HEADER_MENU = '[data-header-item], [data-header-menu], [data-phone-menu]';

export const headerOpen = (ui) => ui.target?.kind === 'part' && ui.target.id === 'header';

export const layerOf = (doc) => doc?.querySelector?.('[data-header-grid]') || null;

export function headerItemElOf(doc, id) {
  const layer = layerOf(doc);
  const el =
    layer?.querySelector(`:scope > [data-header-item="${id}"]`) ||
    (id === MENU_ID ? layer?.querySelector(':scope > [data-header-menu]') : null);
  return el?.getClientRects().length ? el : null;
}

export const menuElOf = (doc) => headerItemElOf(doc, MENU_ID);

export const headerItemOf = (el) => {
  const item = el?.closest?.('[data-header-item]');
  if (item) return item;
  return el?.closest?.('[data-header-menu]') || null;
};

export const headerIdOf = (el) => el?.dataset?.headerItem || (el?.matches?.('[data-header-menu]') ? MENU_ID : undefined);

export const headerRowsOf = (doc) => {
  const layer = layerOf(doc);
  const rows = layer ? doc.defaultView.getComputedStyle(layer).gridTemplateRows : '';
  return rows && rows !== 'none' ? rows.split(' ').length : 0;
};

export const headerItemWidget = (id) => ({ id, type: id, size: 'rows', layout: { base: {} } });

export const menuWidget = () => headerItemWidget(MENU_ID);

export function placeHeaderItem(store, id, pos, bottom, key) {
  const p = placeOf(pos);
  const row = bottom ? Math.min(p.row, bottom) : p.row;
  const rows = bottom ? Math.min(p.rows, bottom - row + 1) : p.rows;
  return store.set(HEADER, '/menu' === '/' + HEADER_AREAS[id] ? '/menu' : `/${HEADER_AREAS[id]}`, areaStored({ ...p, row, rows, align: id === MENU_ID ? store.get(HEADER, '/menu')?.align : undefined }, bottom), {
    source: 'panel',
    key,
  });
}

export const placeMenu = (store, pos, bottom, key) => placeHeaderItem(store, MENU_ID, pos, bottom, key);
