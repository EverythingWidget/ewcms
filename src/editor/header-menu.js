/**
 * The header's menu as a widget-like item of the Header (overlay.js: selected, moved and resized
 * with the widgets' handles and size tag, on the header's own grid layer; header.json "menu":
 * src/render/header-menu.js). It is no widget of a page: it has the one id MENU_ID, the nav
 * element [data-header-menu] and a Rows-sized stand-in the overlay asks for (menuWidget).
 */
import { placeOf } from '../render/layout/index.js';
import { menuStored } from '../render/header-menu.js';
import { HEADER } from '../render/files.js';

/** The id the overlay and ui.widget use for the menu (a page's widgets are wdg-…: no clash). */
export const MENU_ID = 'menu';
/**
 * The header's menu in the preview: the desktop nav ([data-header-menu], the one widget the
 * overlay arranges) and the phone menu ([data-phone-menu]). A click on a menu item anywhere in
 * them selects this one widget, never the item (preview-pointer.js, preview-runtime.js).
 */
export const HEADER_MENU = '[data-header-menu], [data-phone-menu]';

/** Is the Header open in the Pages area (its menu can be arranged)? */
export const headerOpen = (ui) => ui.target?.kind === 'part' && ui.target.id === 'header';

/** The header's grid layer in the preview (null: none yet, or a published page's without a menu). */
export const layerOf = (doc) => doc?.querySelector?.('[data-header-grid]') || null;

/** The menu's nav in the preview, only while it is shown (the phone has the Menu button: none). */
export function menuElOf(doc) {
  const el = layerOf(doc)?.querySelector(':scope > [data-header-menu]');
  return el?.getClientRects().length ? el : null;
}

/** The header's rows: how many the layer's grid holds (the menu's last possible row). */
export const headerRowsOf = (doc) => {
  const layer = layerOf(doc);
  const rows = layer ? doc.defaultView.getComputedStyle(layer).gridTemplateRows : '';
  return rows && rows !== 'none' ? rows.split(' ').length : 0;
};

/** What the overlay asks of a widget (its size: a Rows one, so every handle works and the tag counts rows). */
export const menuWidget = () => ({ id: MENU_ID, type: 'menu', size: 'rows', layout: { base: {} } });

/**
 * The menu placed at `pos` { col, span, row, rows }, kept in the grid and the header's `bottom`
 * rows: header.json's menu written as a drag or a nudge leaves it (the defaults left out; the
 * whole header: `menu` removed). One undo step.
 */
export function placeMenu(store, pos, bottom, key) {
  const p = placeOf(pos);
  const row = bottom ? Math.min(p.row, bottom) : p.row;
  const rows = bottom ? Math.min(p.rows, bottom - row + 1) : p.rows;
  return store.set(HEADER, '/menu', menuStored({ ...p, row, rows }, bottom), {
    source: 'panel',
    key,
  });
}
