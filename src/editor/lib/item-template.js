import { isObject } from '../../render/is.js';
import { widgetType } from '../../widgets/index.js';
import { isPropertyElement } from '../../render/layout/elements.js';
import { newId } from '../../render/layout/ids.js';
import { STACK_ROWS_GAP } from '../../widgets/list/item-grid.js';

export const STACK_TYPES = [
  ['text', 'Text'],
  ['image', 'Image'],
  ['button', 'Button'],
  ['list', 'List'],
  ['details', 'Summary and details'],
];
export const typeLabel = (type) => widgetType(type)?.label || STACK_TYPES.find(([t]) => t === type)?.[1] || type;

export function newStackWidget(type, property = 'title', open = 'View', listProperty = 'images') {
  if (type === 'list')
    return {
      type: 'list',
      role: 'list',
      source: { mode: 'property', property: listProperty },
      config: { template: 'preset:card', columns: '4', gap: 1 },
    };
  if (type === 'details') return { type: 'details', config: { several: false, icon: 'plus' } };
  if (type === 'image') return { type: 'image', src: [{ property }] };
  if (type === 'button') return { type: 'button', label: open, itemLink: true, config: {} };
  return { type: 'text', body: [{ style: 'paragraph', text: [{ property }] }] };
}

export const stackName = (w) => [typeLabel(w?.type), w?.role].filter(Boolean).join(' · ');

const walk = (v, fn) =>
  Array.isArray(v)
    ? v.map((x) => walk(x, fn))
    : isPropertyElement(v)
      ? fn(v)
      : isObject(v)
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, fn)]))
        : v;

export function templateProperties(widgets) {
  const out = [];
  walk(widgets, (p) => {
    if (!out.includes(p.property)) out.push(p.property);
    return p;
  });
  return out;
}
export const runsOf = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? [{ t: v }] : []);

export function moveStack(widgets, from, to) {
  const next = [...widgets];
  const [w] = next.splice(from, 1);
  next.splice(to, 0, w);
  return next;
}

const attrsOf = (run) => {
  const { t: _t, property: _p, format: _f, ...rest } = run; // eslint-disable-line no-unused-vars
  return rest;
};
const tokensOf = (runs) =>
  runs.flatMap((r) =>
    isPropertyElement(r)
      ? [{ key: `\u0000${r.property}\u0000${r.format ?? ''}`, run: r, attrs: attrsOf(r) }]
      : [...String(r.t ?? '')].map((c) => ({ key: c, c, attrs: attrsOf(r) })),
  );
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function keepMarks(prev, next) {
  const a = tokensOf(Array.isArray(prev) ? prev : []);
  const b = tokensOf(next);
  let s = 0;
  while (s < a.length && s < b.length && a[s].key === b[s].key) s++;
  let e = 0;
  while (
    e < a.length - s &&
    e < b.length - s &&
    a[a.length - 1 - e].key === b[b.length - 1 - e].key
  )
    e++;
  const near = a[s - 1]?.attrs ?? a[a.length - e]?.attrs ?? {};
  const out = [];
  b.forEach((tok, i) => {
    const attrs =
      i < s ? a[i].attrs : i >= b.length - e ? a[a.length - (b.length - i)].attrs : near;
    if (!tok.c) return out.push({ ...tok.run, ...attrs });
    const z = out.at(-1);
    if (z && 't' in z && same(attrsOf(z), attrs)) z.t += tok.c;
    else out.push({ t: tok.c, ...attrs });
  });
  return out;
}

export const ITEMS_FROM = [
  ['property', 'A property of this item'],
  ['all', 'A source'],
  ['match', 'A source, matched to this item'],
];

export function innerSourceFor(
  mode,
  prev = {},
  { listProperty = 'images', source = '', own = 'slug', theirs = '' } = {},
) {
  const from = prev.from || source;
  if (mode === 'property') return { mode, property: prev.property || listProperty };
  if (mode === 'all') return { mode, from };
  return {
    mode: 'match',
    from,
    where: prev.where || { op: 'and', rules: [{ property: theirs || own, parent: own }] },
  };
}

export function addAt(widgets, w, shown = {}) {
  const taken = new Set(widgets.map((x) => x?.id));
  const at = widgets.length;
  const bottom = (x) => {
    const s = shown[x?.id];
    return Number.isInteger(s?.row) && Number.isInteger(s?.rows) ? s.row + s.rows : -1;
  };
  const prev = widgets.reduce(
    (best, x) => (x?.id && bottom(x) >= 0 && bottom(x) >= bottom(best) ? x : best),
    widgets[at - 1],
  )?.id;
  const placed = {
    id: newId('wdg', taken),
    ...w,
    layout:
      w.type === 'details'
        ? { base: { col: 113, span: 8, row: 1 } }
        : {
            base: {
              col: 1,
              span: 120,
              row: 1,
              ...(prev ? { link: { to: prev, gap: STACK_ROWS_GAP } } : {}),
            },
          },
  };
  return [...widgets.slice(0, at), placed, ...widgets.slice(at)];
}

export function removeWidget(widgets, i) {
  const gone = widgets[i];
  const to = gone?.layout?.base?.link;
  return widgets
    .filter((_, k) => k !== i)
    .map((w) => {
      const l = w?.layout?.base?.link;
      if (!gone?.id || l?.to !== gone.id) return w;
      const { link: _l, ...base } = w.layout.base; // eslint-disable-line no-unused-vars
      return {
        ...w,
        layout: { ...w.layout, base: to ? { ...base, link: { to: to.to, gap: l.gap } } : base },
      };
    });
}

export const TEMPLATE_MISSING = [
  ['', 'Inherit'],
  ['hide', 'Hide'],
  ['show', 'Show empty'],
];
