import { isObject } from '../is.js';

const isTextSegment = (p) => isObject(p) && typeof p.t === 'string';
export const isTextSegments = (v) => Array.isArray(v) && v.length > 0 && v.every(isTextSegment);
export const isPropertySegment = (p) => isObject(p) && typeof p.property === 'string';
export const isSegments = (v) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((p) => isTextSegment(p) || isPropertySegment(p)) &&
  v.some(isPropertySegment);
export const isWhole = (v) => isSegments(v) && v.length === 1 && v[0].format === undefined;

const isRichLines = (v) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((l) => isObject(l) && typeof l.style === 'string' && Array.isArray(l.text));

const richLinesBlank = (v) =>
  !v.some((l) =>
    l.text.some(
      (r) => isObject(r) && ((typeof r.t === 'string' && r.t !== '') || typeof r.property === 'string'),
    ),
  );

export const TOKEN = '[\\w-]+(?:\\.@[\\w-]+|\\.[\\w-]+\\.[\\w-]+)?';
export const NAME = new RegExp(`^${TOKEN}$`);

export function dotted(name) {
  const [set, a, b] = String(name ?? '').split('.');
  if (a === undefined) return null;
  return b === undefined
    ? { set, engine: a.startsWith('@') ? a.slice(1) : null }
    : { set, id: a, field: b };
}

export const ITEMS = 'items';

export function parseTyped(s) {
  const str = String(s ?? '');
  const out = [];
  const text = (t) => {
    const z = out.at(-1);
    if (isTextSegment(z)) z.t += t;
    else if (t) out.push({ t });
  };
  const re = new RegExp(`\\{\\{|\\}\\}|\\{(${TOKEN})\\}`, 'g');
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
export const typedText = (v) =>
  typeof v === 'string'
    ? escText(v)
    : (Array.isArray(v) ? v : [])
        .map((p) => (isPropertySegment(p) ? `{${p.property}}` : escText(p.t)))
        .join('');

export function knownName(name, { keys, item, sources, items, keysOfSet } = {}) {
  const d = dotted(name);
  if (!d)
    return !!(
      keys?.has(name) ||
      (item && name in item) ||
      (name === ITEMS && Array.isArray(items))
    );
  const list = sources?.[d.set];
  if (!Array.isArray(list)) return false;
  if (d.engine !== undefined) return d.engine === 'count';
  const it = list.find((x) => x?.id === d.id);
  return !!it && (d.field in it || !!keysOfSet?.(d.set)?.has(d.field));
}

export function propertyValue(name, { item, keys, sources, items } = {}) {
  const d = dotted(name);
  if (d) {
    const list = sources?.[d.set];
    if (!Array.isArray(list)) return undefined;
    if (d.engine !== undefined) return d.engine === 'count' ? list.length : undefined;
    return list.find((x) => x?.id === d.id)?.[d.field];
  }
  if (isObject(item) && name in item) return item[name];
  if (keys?.has(name)) return undefined;
  return name === ITEMS && Array.isArray(items) ? items : undefined;
}

const noHref = (v) => isObject(v) && typeof v.href === 'string' && !v.href.trim();

export const isEmpty = (v) =>
  v === undefined || v === null || v === '' || noHref(v) || (isRichLines(v) && richLinesBlank(v));

export const asText = (v) =>
  isRichLines(v)
    ? v
        .map((l) => l.text.map((r) => (typeof r?.t === 'string' ? r.t : '')).join(''))
        .join('\n')
    : Array.isArray(v)
      ? String(v.length)
      : isObject(v) && typeof v.href === 'string'
        ? v.href
        : isEmpty(v) || typeof v === 'object'
          ? ''
          : String(v);

export const scopeFor = (segment, scope = {}) =>
  segment?.of === 'parent' ? { item: scope.parent ?? null, sources: scope.sources } : scope;

export const segmentLabel = (p) =>
  p?.of === 'parent' ? `{parent: ${p.property}}` : `{${p.property}}`;

export function segmentValue(segment, scope) {
  const v = propertyValue(segment.property, scopeFor(segment, scope));
  return isEmpty(v) && segment.default !== undefined ? segment.default : v;
}

export function segmentText(segment, scope) {
  const v = asText(segmentValue(segment, scope));
  if (v === '') return '';
  return typeof segment.format === 'string' ? segment.format.replaceAll('{value}', v) : v;
}

export const segmentEmpty = (segment, scope) => isEmpty(segmentValue(segment, scope));
