/** Checks shared by validate.js and the List's item-template check (widgets/list/template-check.js). */
import { AREA_KEYS, storesRows } from './layout/grid.js';
import { TEMPLATE_WIDGETS, WIDGET_TYPES, widgetType } from '../widgets/index.js';
import { COLS, MCOLS, SIZES, ratioOf } from './layout/index.js';
import { checkScale } from './layout/type.js';
import { checkPlacement } from './layout/place.js';
import { NAME } from './layout/segments.js';
import { isObject } from './is.js';
import { nearestKey, unknownKeyProblems } from './unknown-keys.js';

export const whole = (v, min) => Number.isInteger(v) && v >= min;

/** The largest row and rows count a widget may have (the same 999 as a section's min rows). */
export const MAX_ROWS = 999;
/** An aspect ratio may be at most this many times wider than tall, or taller than wide. */
export const MAX_RATIO = 20;

/**
 * A grid area { col, span, row, rows? } of a widget (its base, or its phone area); rows: does
 * the widget store its rows (size aspect / rows: required; auto: left out).
 */
function checkArea(p, key, cols = COLS, rows = true, defaults = false) {
  const out = [];
  // a widget that follows another has no row of its own (its leader's bottom plus the gap)
  const follows = isObject(p.link) && p.row === undefined;
  for (const k of ['col', 'span', 'row'])
    if (!(defaults && p[k] === undefined) && !(follows && k === 'row') && !whole(p[k], 1))
      out.push(`"${key}.${k}" must be a whole number from 1`);
  if (whole(p.row, 1) && p.row > MAX_ROWS) out.push(`"${key}.row" must be ${MAX_ROWS} or less`);
  if (rows && !whole(p.rows, 1)) out.push(`"${key}.rows" must be a whole number from 1: a widget with "size": "aspect" or "rows" stores its height in rows`);
  else if (rows && p.rows > MAX_ROWS) out.push(`"${key}.rows" must be ${MAX_ROWS} or less`);
  if (!rows && p.rows !== undefined)
    out.push(`"${key}.rows" must be left out: an auto widget's rows are measured on the page`);
  const col = p.col ?? 1;
  if (!out.length && p.span !== undefined && col + p.span - 1 > cols)
    out.push(`"${key}" must end by column ${cols} (col ${col} + span ${p.span})`);
  return out;
}

/**
 * A widget's "layout": { base: { col, span, row, rows?, link? }, phone?: the same keys
 * on the phone grid, or null (hidden on phones) }. Links are checked with their section.
 */
function checkWidgetLayout(widget) {
  const out = [];
  for (const k of ['pos', 'phone', 'link', 'mobile'])
    if (widget[k] !== undefined)
      // a link written beside the widget: a Button's link is its config.link
      out.push(
        k === 'link' && isLinkLike(widget.link)
          ? '"link" is not where a widget\'s link goes: write "config.link": { "page" }, { "item" } or { "href" }'
          : `"${k}" must be left out: it is in "layout" ({ base, phone })`,
      );
  const l = widget.layout;
  if (l === undefined) return out; // full width at row 1
  if (!isObject(l) || Object.keys(l).some((k) => k !== 'base' && k !== 'phone'))
    return [...out, '"layout" must be an object { base, phone? }'];
  const rows = storesRows(widget);
  const part = (o, key, cols, whole) => {
    if (!isObject(o)) return [`"${key}" must be an object { col, span, row, rows?, link? }`];
    const res = [];
    const extra = Object.keys(o).filter((k) => !AREA_KEYS.includes(k) && k !== 'link');
    if (extra.length) res.push(`"${key}.${extra[0]}" must be left out (area and link only)`);
    // a phone area may leave its rows out: derived from the
    // desktop's (grid.js phoneRowsFor); 0, a fraction or not a number is still refused
    const need = rows && (whole || o.rows !== undefined);
    if (whole || AREA_KEYS.some((k) => o[k] !== undefined))
      res.push(...checkArea(o, key, cols, need, whole));
    return res;
  };
  out.push(...part(l.base, 'layout.base', COLS, true));
  if (l.phone !== undefined && l.phone !== null)
    out.push(...part(l.phone, 'layout.phone', MCOLS, false));
  return out;
}

const isRatio = (v) => typeof v === 'string' && ratioOf(v) !== null;
const ratioInRange = (v) => {
  const [w, h] = ratioOf(v);
  return w / h <= MAX_RATIO && h / w <= MAX_RATIO;
};

/**
 * The last checkContent's warnings: things to tell, not problems (a widget type's `warn`,
 * an unknown widget type). Emptied at each checkContent.
 */
export const warnings = [];

/**
 * A removed or retired key: a warning, never a problem, so old content still loads (the dev
 * server, the editor, a build) and ewcms check lists it; the renderer ignores the key. Real
 * problems (a wrong value, a retired widget type, an old shape the renderer can't read) stay
 * problems.
 */
/**
 * What only `ewcms check` refuses (checkContent empties it, `checkOnlyProblems` in validate.js has
 * it): the editor and its preview hold a half-finished page while it is being made (a widget
 * of a type that isn't there is skipped, a button without a label is left out), the check is
 * the gate before it goes live.
 */
export const checkProblems = [];

/** A widget of a type nobody registered: skipped when rendered, a problem for the check. */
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

/** A widget as far as every type goes: `aspect` only works with `size: "aspect"` (it would be ignored). */
export const unfinishedProblems = (w) =>
  w.aspect !== undefined && w.size !== 'aspect'
    ? ['"aspect" is only used with "size": "aspect": add it, or remove "aspect"']
    : [];

/** Record problems only the check refuses (`at`: where). */
export const checkOnly = (at, list) => checkProblems.push(...list.map((p) => `${at}: ${p}`));

/**
 * A widget's place on the grid and its content box, one check for every widget (a page's or a
 * footer's, a template's, a details widget): its layout, size, aspect, layer, box, place, a left-over scale
 * and its on / off switch (config.enabled). Problems without a prefix: the caller names it.
 */
export function gridProblems(w) {
  const out = [...checkWidgetLayout(w)];
  if (w.size !== undefined && !SIZES.includes(w.size))
    out.push(`"size" must be ${SIZES.join(', ')}`);
  if ((w.size === 'aspect' || w.aspect !== undefined) && !isRatio(w.aspect))
    out.push('"aspect" must be a ratio like "4:5"');
  else if (w.aspect !== undefined && !ratioInRange(w.aspect))
    out.push(`"aspect" can be at most ${MAX_RATIO} times wider than tall, or taller than wide`);
  if (w.layer !== undefined && !Number.isInteger(w.layer))
    out.push('"layer" must be a whole number');
  out.push(...checkScale(w), ...checkPlacement(w));
  const enabled = isObject(w.config) ? w.config.enabled : undefined;
  if (enabled !== undefined && typeof enabled !== 'boolean')
    out.push('"config.enabled" must be true or false');
  return out;
}

/** config.needs (./layout/missing.js): a list of property names; null when fine. */
export function needsProblem(v) {
  if (v === undefined) return null;
  if (!Array.isArray(v) || !v.every((k) => typeof k === 'string' && NAME.test(k)))
    return 'a list of property names (["placeholder"])';
  return null;
}

export { unknownKeyProblems };

/** The keys every widget has beside its type's settings: its grid place and box, motion, source. */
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
  'box',
  'place',
];
/**
 * Keys a widget had before (refused with their own message: layout, scale). Known, so the
 * unknown-key check leaves them to that message, but not listed as valid keys.
 */
const RETIRED_WIDGET_KEYS = ['pos', 'phone', 'link', 'mobile', 'scale', 'fit', 'item'];
/** A link value: a string, or { page }, { item } or { href }. */
const isLinkLike = (v) =>
  typeof v === 'string' ||
  (isObject(v) && ['page', 'item', 'href'].some((k) => v[k] !== undefined));

/**
 * A widget's unknown keys, on a page or in an item template (template): keys not shared and not
 * one of its type's declared settings, and config keys not one of enabled, missing, needs or its
 * type's declared config (and phone) keys. A widget of an unknown type isn't checked.
 */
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
    if (template) known.push('role', 'join', 'itemLink');
  }
  const listed = [...new Set(known.filter((k) => !RETIRED_WIDGET_KEYS.includes(k)))].join(', ');
  const out = unknownKeyProblems(w, known, label).map((m) => {
    const k = /^"([^"]+)"/.exec(m)[1];
    // suggest only a valid key, never a retired one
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
    // config keys the type declares only in renderOnChange (a List's config.showOnly)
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
