/**
 * Segments: one way to put an item's properties into any widget value (a Button's label, a
 * Image's caption, a link, the Text widget's lines: ../text.js).
 *
 *   "label": "Models"                                   its own text (Custom)
 *   "label": [{ "property": "name" }]                   the item's name (any type: an image, a
 *                                                       link, a list of images, when it fits)
 *   "label": [{ "property": "count" }, { "t": " images in " }, { "property": "city" }]
 *                                                       text with properties
 *   { "property": "count", "format": "{value} images" } a property with a text around it (an
 *                                                       empty value leaves the segment empty)
 *   { "property": "cover", "default": "x100v.jpg" }     its default: used when the item's
 *                                                       property is empty (any type that fits)
 *
 * A value is segments when it is a list of { t } and { property } with at least one property (a
 * value of only text is a plain string). Typed, `{name}` is a property, `{{` a literal `{`
 * and `}}` a literal `}` (parseTyped, typedText).
 *
 * A name is a property of the item (keys: its source's schema). A name that isn't one but is
 * a source's id (content/en/sources) is that source's list: `{people}` with no item shows how
 * many people there are. A schema property never falls back to a source of the same name: an
 * item without it is missing. A list shows its length (an empty list "0").
 *
 * `items` is a reserved name: the widget's own items (scope.items: a List's, or a list widget's
 * source items), a list, so it shows how many. The same A1 rule: the item's own `items`
 * property (or one its schema names) wins, then the widget's items, then a source called
 * "items". Order: item property > schema property (missing) > {items} > a source.
 *
 * Empty: missing, null or '' (0, false and an empty list are values). An empty property shows its
 * segment's default; with no default the segment is empty, the rest shows; when every property
 * segment of a widget is empty Hide when missing leaves it out of the published page
 * (./missing.js; the editor shows it dimmed: "No value for …").
 */
import { isObject } from '../is.js';

const isTextSegment = (p) => isObject(p) && typeof p.t === 'string';
/** Segments with no property: typed text only ([{ "t": "← People" }]); their value is that text. */
export const isTextSegments = (v) => Array.isArray(v) && v.length > 0 && v.every(isTextSegment);
export const isPropertySegment = (p) => isObject(p) && typeof p.property === 'string';
/** A list of segments with a property in it. */
export const isSegments = (v) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((p) => isTextSegment(p) || isPropertySegment(p)) &&
  v.some(isPropertySegment);
/** A single property, no format: the item's value as a whole (any type). */
export const isWhole = (v) => isSegments(v) && v.length === 1 && v[0].format === undefined;

export const NAME = /^[\w-]+$/;

/** The reserved name of a widget's own items ({items}: how many it shows). */
export const ITEMS = 'items';

/** Typed text as segments ({name}: a property, {{ a literal {, }} a literal }); only text: a string. */
export function parseTyped(s) {
  const str = String(s ?? '');
  const out = [];
  const text = (t) => {
    const z = out.at(-1);
    if (isTextSegment(z)) z.t += t;
    else if (t) out.push({ t });
  };
  const re = /\{\{|\}\}|\{([\w-]+)\}/g;
  let at = 0;
  for (const m of str.matchAll(re)) {
    text(str.slice(at, m.index));
    if (m[0] === '{{') text('{');
    else if (m[0] === '}}') text('}');
    else out.push({ property: m[1] });
    at = m.index + m[0].length;
  }
  text(str.slice(at));
  return out.some(isPropertySegment) ? out : out.map((p) => p.t).join('');
}

const escText = (t) => String(t ?? '').replace(/[{}]/g, (c) => c + c);
/** Segments (or a string) as typed text: the inverse of parseTyped. */
export const typedText = (v) =>
  typeof v === 'string'
    ? escText(v)
    : (Array.isArray(v) ? v : [])
        .map((p) => (isPropertySegment(p) ? `{${p.property}}` : escText(p.t)))
        .join('');

/** Is a name known: a property of the item (keys: its schema's) or a source? */
export const knownName = (name, { keys, item, sources, items } = {}) =>
  !!(
    keys?.has(name) ||
    (item && name in item) ||
    (name === ITEMS && Array.isArray(items)) ||
    Array.isArray(sources?.[name])
  );

/**
 * A name's value: the item's property, else a source's list; undefined when neither. A name
 * the item's schema has (keys) or the item has is never a source's.
 */
export function propertyValue(name, { item, keys, sources, items } = {}) {
  if (isObject(item) && name in item) return item[name];
  if (keys?.has(name)) return undefined;
  if (name === ITEMS && Array.isArray(items)) return items;
  return Array.isArray(sources?.[name]) ? sources[name] : undefined;
}

/** An href link with no address ({ href: '' }): no link. */
const noHref = (v) => isObject(v) && typeof v.href === 'string' && !v.href.trim();

/** Empty: missing, null or '' or a link with no address (0, false and [] are values). */
export const isEmpty = (v) => v === undefined || v === null || v === '' || noHref(v);

/** A value as text: a list its length, a link its address, any other object nothing. */
export const asText = (v) =>
  Array.isArray(v)
    ? String(v.length)
    : isObject(v) && typeof v.href === 'string'
      ? v.href
      : isEmpty(v) || typeof v === 'object'
        ? ''
        : String(v);

/**
 * The scope a segment reads: its own, or the outer item's for { "of": "parent" } (an inner List's
 * widget reaching the item its List sits in: widgets/list/nested.js).
 */
export const scopeFor = (segment, scope = {}) =>
  segment?.of === 'parent' ? { item: scope.parent ?? null, sources: scope.sources } : scope;

/** A segment's label: {title}, an outer item's {parent: title}. */
export const segmentLabel = (p) =>
  p?.of === 'parent' ? `{parent: ${p.property}}` : `{${p.property}}`;

/** A property segment's value: the item's property, its default when that is empty. */
export function segmentValue(segment, scope) {
  const v = propertyValue(segment.property, scopeFor(segment, scope));
  return isEmpty(v) && segment.default !== undefined ? segment.default : v;
}

/** A property segment's text ('' when empty), in its format. */
export function segmentText(segment, scope) {
  const v = asText(segmentValue(segment, scope));
  if (v === '') return '';
  return typeof segment.format === 'string' ? segment.format.replaceAll('{value}', v) : v;
}

/** Is a property segment empty (its property and its default missing, null or '')? */
export const segmentEmpty = (segment, scope) => isEmpty(segmentValue(segment, scope));
