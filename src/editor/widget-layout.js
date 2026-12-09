import { WIDGET_TYPES } from '../widgets/index.js';
import { placementOf } from '../render/layout/place.js';
import { hasScaleToFit } from '../render/layout/type.js';
import { baseOf } from '../render/layout/index.js';

export const WIDGET_TABS = [
  ['content', 'Content'],
  ['layout', 'Layout'],
];

export const WIDGET_TAB_KEY = 'widgettab';

export function widgetTabOf(sections) {
  const v = sections?.[WIDGET_TAB_KEY];
  return WIDGET_TABS.some(([t]) => t === v) ? v : 'content';
}

export function layoutOptions(type) {
  const def = typeof type === 'string' ? WIDGET_TYPES[type] : type;
  return (def?.config || []).filter((c) => c.tab === 'layout');
}

export const choiceValue = (c, v) => (c.type === 'seg' && v === c.default ? undefined : v);

export const MISSING_OPTIONS = [
  ['hide', 'Hide'],
  ['show', 'Show empty'],
];

export function layoutParts(type) {
  const def = typeof type === 'string' ? WIDGET_TYPES[type] : type;
  const p = placementOf(def);
  return [
    ...(def?.size === false ? [] : ['size']),
    'layer',
    'link',
    ...(layoutOptions(def).length ? ['options'] : []),
    ...(p?.box ? ['box'] : []),
    ...(p ? ['placement'] : []),
    ...(hasScaleToFit(def) ? ['scale'] : []),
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

export const scalePatch = (on) => ({ scale: on ? true : undefined });

export const scaleHint = (on) =>
  on
    ? 'On: the whole text shrinks to fit the widget.'
    : 'Off: each style keeps its own size at any width.';
