import { esc } from '../../render/helpers.js';
import {
  minRowsOf,
  phoneRowsOf,
  rowsOf,
  widgetClass,
  widgetLinks,
  widgetVars,
} from '../../render/layout/index.js';
import { withRootAttrs } from '../../render/layout/root-attrs.js';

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

function rowsFromOwnPhoneAreas(widgets) {
  return phoneRowsOf({ widgets: widgets.filter((w) => w?.layout?.phone) });
}

export function itemGridVars(widgets, section = {}) {
  const { rows, mrows, min, mmin } = itemRows(widgets || [], section);
  const mins = (min ? `;--minrows:${min}` : '') + (mmin ? `;--mminrows:${mmin}` : '');
  return `--rows:${rows};--mrows:${mrows}${mins}`;
}

export function itemGridBody(widgets, parts) {
  const ws = widgets || [];
  return ws
    .map((w, i) => {
      if (!parts[i]) return '';
      const links = Object.entries(widgetLinks(w))
        .filter(([, v]) => v !== null)
        .map(([k, v]) => ` ${k}="${esc(v)}"`)
        .join('');
      const id = typeof w.id === 'string' ? ` data-tw="${esc(w.id)}"` : '';
      const hidden = w.config?.enabled === false ? ' hidden' : '';
      return withRootAttrs(parts[i], {
        cls: widgetClass(w),
        style: widgetVars(w, ws, false),
        attrs: `${id}${links}${hidden}`,
      });
    })
    .join('');
}

export function itemGridHtml(widgets, parts, section = {}, cls = '') {
  return `<div class="sec sec--item${cls}" style="${itemGridVars(widgets, section)}">${itemGridBody(widgets, parts)}</div>`;
}
