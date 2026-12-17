import { WIDGET_TYPES } from '../widgets/index.js';
import { placementOf } from '../render/layout/place.js';
import { baseOf } from '../render/layout/index.js';

export const WIDGET_TABS = [
  ['content', 'Content'],
  ['layout', 'Layout'],
];

/** The open tab of a widget's form, read from the open form path (ui.form: wdg-ab7l/layout[/field]); Content when it names none (#174). */
export function widgetTabOf(form) {
  const [id, tab] = String(form || '').split('/');
  return id.startsWith('wdg-') && WIDGET_TABS.some(([t]) => t === tab) ? tab : 'content';
}

export function layoutOptions(type) {
  const def = typeof type === 'string' ? WIDGET_TYPES[type] : type;
  return (def?.config || []).filter((c) => c.tab === 'layout');
}

export const choiceValue = (c, v) => (c.type === 'seg' && v === c.default ? undefined : v);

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
