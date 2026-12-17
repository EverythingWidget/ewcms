import { esc } from '../../render/helpers.js';
import {
  minRowsOf,
  phoneRowsOf,
  rowsOf,
  widgetClass,
  widgetLinks,
  widgetVars,
} from '../../render/layout/index.js';

export function itemRows(widgets, section = {}) {
  const s = { widgets: widgets || [] };
  const min = minRowsOf(section);
  const mmin = Math.ceil(min / 2);
  return {
    rows: Math.max(rowsOf(s), min),
    mrows: Math.max(Math.ceil(rowsOf(s) / 2), rowsFromOwnPhoneAreas(s.widgets), mmin),
    min,
    mmin,
  };
}

// Widgets with their own phone area only. The rest use the desktop rows, halved, not the page's phone stack.
function rowsFromOwnPhoneAreas(widgets) {
  return phoneRowsOf({ widgets: widgets.filter((w) => w?.layout?.phone) });
}

export function itemGridHtml(widgets, parts, section = {}, cls = '') {
  const ws = widgets || [];
  const { rows, mrows, min, mmin } = itemRows(ws, section);
  const body = ws
    .map((w, i) => {
      if (!parts[i]) return '';
      const links = Object.entries(widgetLinks(w))
        .filter(([, v]) => v !== null)
        .map(([k, v]) => ` ${k}="${esc(v)}"`)
        .join('');
      const id = typeof w.id === 'string' ? ` data-tw="${esc(w.id)}"` : '';
      const hidden = w.config?.enabled === false ? ' hidden' : '';
      return `<div class="${widgetClass(w)}" style="${widgetVars(w, ws, false)}"${id}${links}${hidden}>${parts[i]}</div>`;
    })
    .join('');
  const mins = (min ? `;--minrows:${min}` : '') + (mmin ? `;--mminrows:${mmin}` : '');
  return `<div class="sec sec--item${cls}" style="--rows:${rows};--mrows:${mrows}${mins}">${body}</div>`;
}
