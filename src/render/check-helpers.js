/** Checks shared by validate.js and the List's item-template check (widgets/list/template-check.js). */
import { AREA_KEYS, storesRows } from './layout/grid.js';
import { TEMPLATE_WIDGETS, WIDGET_TYPES } from '../widgets/index.js';
import { COLS, MCOLS, SIZES, ratioOf } from './layout/index.js';
import { checkScale } from './layout/type.js';
import { checkPlacement } from './layout/place.js';
import { NAME } from './layout/segments.js';
import { isObject } from './is.js';

export const whole = (v, min) => Number.isInteger(v) && v >= min;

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
  if (rows && !whole(p.rows, 1)) out.push(`"${key}.rows" must be a whole number from 1`);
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
      out.push(`"${k}" must be left out: it is in "layout" ({ base, phone })`);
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
/** A widget of a type nobody registered: skipped when rendered, so only a warning. */
export const unknownType = (at, type) =>
  warnings.push(
    `${at}: "${type}" is not a widget type, so it is not shown (${[...Object.keys(WIDGET_TYPES), ...TEMPLATE_WIDGETS.map((d) => d.type)].join(', ')})`,
  );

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
