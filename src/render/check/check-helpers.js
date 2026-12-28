import { AREA_KEYS, isVerticalDivider, storesRows } from '../layout/grid.js';
import { TEMPLATE_WIDGETS, WIDGET_TYPES, widgetType } from '../../widgets/index.js';
import { COLS, MCOLS, SIZES, ratioOf } from '../layout/index.js';
import { checkScale } from '../layout/type.js';
import { checkPlacement } from '../layout/place.js';
import { NAME } from '../layout/segments.js';
import { isObject } from '../is.js';
import { nearestKey, unknownKeyProblems } from './unknown-keys.js';

export const whole = (v, min) => Number.isInteger(v) && v >= min;

const MAX_ROWS = 999;
const MAX_RATIO = 20;

function checkArea(
  p,
  key,
  cols = COLS,
  rows = true,
  defaults = false,
  optionalRows = false,
  stacked = false,
) {
  const out = [];
  const follows = (isObject(p.link) && p.row === undefined) || (stacked && p.row === undefined);
  for (const k of ['col', 'span', 'row'])
    if (!(defaults && p[k] === undefined) && !(follows && k === 'row') && !whole(p[k], 1))
      out.push(`"${key}.${k}" must be a whole number from 1`);
  if (whole(p.row, 1) && p.row > MAX_ROWS) out.push(`"${key}.row" must be ${MAX_ROWS} or less`);
  const checkRows = rows || (optionalRows && p.rows !== undefined);
  if (checkRows && !whole(p.rows, 1))
    out.push(
      `"${key}.rows" must be a whole number from 1: a widget with "size": "aspect" or "rows" stores its height in rows`,
    );
  else if (checkRows && p.rows > MAX_ROWS) out.push(`"${key}.rows" must be ${MAX_ROWS} or less`);
  if (!rows && !optionalRows && p.rows !== undefined)
    out.push(`"${key}.rows" must be left out: an auto widget's rows are measured on the page`);
  const col = p.col ?? 1;
  if (!out.length && p.span !== undefined && col + p.span - 1 > cols)
    out.push(`"${key}" must end by column ${cols} (col ${col} + span ${p.span})`);
  return out;
}

function checkWidgetLayout(widget, stacked = false) {
  const out = [];
  for (const k of ['pos', 'phone', 'link', 'mobile'])
    if (widget[k] !== undefined)
      out.push(
        k === 'link' && isLinkLike(widget.link)
          ? '"link" is not where a widget\'s link goes: write "config.link": { "page" }, { "item" }, { "href" } or { "file" }'
          : `"${k}" must be left out: it is in "layout" ({ base, phone })`,
      );
  const l = widget.layout;
  if (l === undefined) return out; // omitted layout is full width on row 1
  if (!isObject(l) || Object.keys(l).some((k) => k !== 'base' && k !== 'phone'))
    return [...out, '"layout" must be an object { base, phone? }'];
  const rows = storesRows(widget);
  const optionalRows = !rows && isVerticalDivider(widget);
  const part = (o, key, cols, whole, stack) => {
    if (!isObject(o)) return [`"${key}" must be an object { col, span, row, rows?, link? }`];
    const res = [];
    const extra = Object.keys(o).filter((k) => !AREA_KEYS.includes(k) && k !== 'link');
    if (extra.length) res.push(`"${key}.${extra[0]}" must be left out (area and link only)`);
    const need = rows && (whole || o.rows !== undefined);
    if (whole || AREA_KEYS.some((k) => o[k] !== undefined))
      res.push(...checkArea(o, key, cols, need, whole, optionalRows, stack));
    return res;
  };
  out.push(...part(l.base, 'layout.base', COLS, true, stacked));
  if (l.phone !== undefined && l.phone !== null)
    out.push(...part(l.phone, 'layout.phone', MCOLS, false, false));
  return out;
}

const isRatio = (v) => typeof v === 'string' && ratioOf(v) !== null;
const ratioInRange = (v) => {
  const [w, h] = ratioOf(v);
  return w / h <= MAX_RATIO && h / w <= MAX_RATIO;
};

export const warnings = [];

export const checkProblems = [];

export const unknownType = (at, type, inTemplate = false) => {
  const types = Object.keys(WIDGET_TYPES);
  const templateOnly = TEMPLATE_WIDGETS.map((d) => d.type);
  const lower = String(type).toLowerCase();
  const near = [...types, ...(inTemplate ? templateOnly : [])].find((x) => x === lower);
  const why = templateOnly.includes(type)
    ? `"${type}" is only for an item template (content/templates), not for a page`
    : `"${type}" is not a widget type, so it is not shown`;
  checkProblems.push(
    `${at}: ${why}: use ${near ? `"${near}" (lower case) or ` : ''}one of ${[...types, ...(inTemplate ? templateOnly : [])].join(', ')}`,
  );
};

export const unfinishedProblems = (w) =>
  w.aspect !== undefined && w.size !== 'aspect'
    ? ['"aspect" is only used with "size": "aspect": add it, or remove "aspect"']
    : [];

export const checkOnly = (at, list) => checkProblems.push(...list.map((p) => `${at}: ${p}`));

export function gridProblems(w, stacked = false) {
  const out = [...checkWidgetLayout(w, stacked)];
  if (w.size !== undefined && !SIZES.includes(w.size))
    out.push(`"size" must be ${SIZES.join(', ')}`);
  if ((w.size === 'aspect' || w.aspect !== undefined) && !isRatio(w.aspect))
    out.push('"aspect" must be a ratio like "4:5"');
  else if (w.aspect !== undefined && !ratioInRange(w.aspect))
    out.push(`"aspect" can be at most ${MAX_RATIO} times wider than tall, or taller than wide`);
  if (w.layer !== undefined && !Number.isInteger(w.layer))
    out.push('"layer" must be a whole number');
  if (w.showOn !== undefined && !['desktop', 'phone'].includes(w.showOn))
    out.push('"showOn" must be "desktop" or "phone"');
  out.push(...checkScale(w), ...checkPlacement(w));
  const enabled = isObject(w.config) ? w.config.enabled : undefined;
  if (enabled !== undefined && typeof enabled !== 'boolean')
    out.push('"config.enabled" must be true or false');
  return out;
}

export function needsProblem(v) {
  if (v === undefined) return null;
  if (!Array.isArray(v) || !v.every((k) => typeof k === 'string' && NAME.test(k)))
    return 'a list of property names (["placeholder"])';
  return null;
}

export { unknownKeyProblems };

const SHARED_WIDGET_KEYS = [
  'id',
  'type',
  'layout',
  'config',
  'motion',
  'source',
  'size',
  'aspect',
  'layer',
  'showOn',
  'box',
  'place',
];
const RETIRED_WIDGET_KEYS = ['pos', 'phone', 'link', 'mobile', 'scale', 'fit', 'item'];
const isLinkLike = (v) =>
  typeof v === 'string' ||
  (isObject(v) && ['page', 'item', 'href'].some((k) => v[k] !== undefined));

export function widgetKeyProblems(w, template = false) {
  const t = widgetType(w?.type);
  if (!t || !isObject(w)) return [];
  const label = t.label + ' setting';
  let known;
  if (t.templateOnly) known = t.inTemplate?.keys || [];
  else {
    known = [
      ...SHARED_WIDGET_KEYS,
      ...RETIRED_WIDGET_KEYS,
      ...(t.settings || []).map((f) => f.key),
    ];
    if (template) known.push('role', 'join', 'itemLink', 'sub');
  }
  const listed = [...new Set(known.filter((k) => !RETIRED_WIDGET_KEYS.includes(k)))].join(', ');
  const out = unknownKeyProblems(w, known, label).map((m) => {
    const k = /^"([^"]+)"/.exec(m)[1];
    const retiredNear = RETIRED_WIDGET_KEYS.find((r) => m.includes('did you mean "' + r + '"'));
    if (retiredNear) {
      const near = nearestKey(k, listed.split(', '));
      m = near
        ? m.replace('did you mean "' + retiredNear + '"', 'did you mean "' + near + '"')
        : m.replace(
            'did you mean "' + retiredNear + '"? Otherwise remove it',
            'remove it, or rename it to one of those',
          );
    }
    return m.replace('(' + [...new Set(known)].join(', ') + ')', '(' + listed + ')');
  });
  if (isObject(w.config)) {
    const cfg = ['enabled', 'missing', 'needs'];
    for (const c of t.config || []) {
      cfg.push(c.key);
      if (c.phone) cfg.push(c.phone.key);
    }
    for (const k of t.renderOnChange || []) if (k.startsWith('config.')) cfg.push(k.slice(7));
    for (const f of t.inTemplate?.fields || [])
      if (typeof f?.key === 'string' && f.key.startsWith('config/')) cfg.push(f.key.slice(7));
    out.push(
      ...unknownKeyProblems(w.config, cfg, label).map((m) =>
        m.replace(/^"([^"]+)"/, '"config.$1"'),
      ),
    );
  }
  return out;
}
