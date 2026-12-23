import { WIDGET_TYPES } from '../../widgets/index.js';
import { placementOf } from '../../render/layout/place.js';
import { baseOf, COLS, MCOLS } from '../../render/layout/index.js';
import { shownRows as shownRowsIn } from '../overlay/shown-rows.js';
import { WIDGET_TABS, GAP_TAB, widgetTabOf } from '../forms/widget-tabs.js';

export { WIDGET_TABS, GAP_TAB, widgetTabOf };

export function layoutOptions(type) {
  const def = typeof type === 'string' ? WIDGET_TYPES[type] : type;
  return (def?.config || []).filter((c) => c.tab === 'layout');
}


export function layoutParts(type) {
  const def = typeof type === 'string' ? WIDGET_TYPES[type] : type;
  const p = placementOf(def);
  return [
    ...(def?.size === false ? [] : ['size']),
    'position',
    'link',
    ...(layoutOptions(def).length ? ['options'] : []),
    ...(p?.box ? ['box'] : []),
    ...(p ? ['placement'] : []),
    'layer',
  ];
}

export function boxLabels(placement) {
  return placement?.media
    ? [
        ['fit', 'Contain', 'Contain: the whole image shows in the widget'],
        ['fill', 'Cover', 'Cover: the image covers the whole widget (its edges cropped)'],
      ]
    : [
        ['fit', 'Fit', 'Fit: as big as its content'],
        ['fill', 'Fill', 'Fill: over the whole widget'],
      ];
}

export function shownPlace(doc, id, phone, layoutShown) {
  const cols = phone ? MCOLS : COLS;
  if (!layoutShown) return { col: 1, span: 1, row: 1, cols };
  const el =
    doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`) ||
    doc?.querySelector(`.sec--item > [data-tw="${CSS.escape(id)}"]`);
  const st = el && doc.defaultView.getComputedStyle(el);
  const col = st ? parseInt(st.getPropertyValue(phone ? '--mc' : '--c'), 10) : NaN;
  const span = st ? parseInt(st.getPropertyValue(phone ? '--ms' : '--s'), 10) : NaN;
  const row = shownRowsIn(doc, [id], { phone })[id]?.row;
  return {
    col: Number.isInteger(col) && col > 0 ? col : 1,
    span: Number.isInteger(span) && span > 0 ? span : 1,
    row: row || 1,
    cols,
  };
}

export function shownRows(doc, id, widget, phone, fallback) {
  const el =
    doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`) ||
    doc?.querySelector(`.sec--item > [data-tw="${CSS.escape(id)}"]`);
  const n = parseInt(el?.style.getPropertyValue('--frs') ?? '', 10);
  if (Number.isInteger(n) && n > 0) return phone ? n * 2 : n;
  return baseOf(widget).rows || fallback;
}

export function sizePatch(next, { rows, ratio }) {
  return {
    size: next === 'auto' ? undefined : next,
    aspect: next === 'aspect' ? ratio : undefined,
    rows: next === 'auto' ? undefined : rows,
  };
}

export const autoPatch = (on, rows) => sizePatch(on ? 'auto' : 'rows', { rows });
