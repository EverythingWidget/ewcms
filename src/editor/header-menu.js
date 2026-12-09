import { placeOf } from '../render/layout/index.js';
import { menuStored } from '../render/header-menu.js';
import { HEADER } from '../render/files.js';

export const MENU_ID = 'menu';
export const HEADER_MENU = '[data-header-menu], [data-phone-menu]';

export const headerOpen = (ui) => ui.target?.kind === 'part' && ui.target.id === 'header';

export const layerOf = (doc) => doc?.querySelector?.('[data-header-grid]') || null;

export function menuElOf(doc) {
  const el = layerOf(doc)?.querySelector(':scope > [data-header-menu]');
  return el?.getClientRects().length ? el : null;
}

export const headerRowsOf = (doc) => {
  const layer = layerOf(doc);
  const rows = layer ? doc.defaultView.getComputedStyle(layer).gridTemplateRows : '';
  return rows && rows !== 'none' ? rows.split(' ').length : 0;
};

export const menuWidget = () => ({ id: MENU_ID, type: 'menu', size: 'rows', layout: { base: {} } });

export function placeMenu(store, pos, bottom, key) {
  const p = placeOf(pos);
  const row = bottom ? Math.min(p.row, bottom) : p.row;
  const rows = bottom ? Math.min(p.rows, bottom - row + 1) : p.rows;
  return store.set(HEADER, '/menu', menuStored({ ...p, row, rows }, bottom), {
    source: 'panel',
    key,
  });
}
