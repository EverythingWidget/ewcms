// Tests: a template's widgets placed on its grid (src/widgets/list/item-grid.js), each
// full width below the one before (as Duplicate from a preset does).
import { stackToGrid } from '../../src/widgets/list/item-grid.js';

/** `widgets` on the template grid: ids "wdg-g001" … by place, each following the one before. */
export function onGrid(widgets, style) {
  let n = 0;
  return stackToGrid(widgets, style, () => `wdg-g${String(++n).padStart(3, '0')}`);
}

/**
 * An item template file's data (content/templates/tpl-….json): `widgets` its one section's
 * (id "sec-item"), `section` more of that section's keys (height, rows), the rest top-level
 * keys (name, clickable, preview, style, basedOn).
 */
export const template = ({ widgets, section = {}, ...rest }) => ({
  version: 1,
  kind: 'template',
  ...rest,
  sections: [{ id: 'sec-item', ...section, widgets }],
});
