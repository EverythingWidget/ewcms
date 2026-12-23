import { schemaOf } from '../content/schemas.js';
import { isObject } from '../is.js';
import { TEXT_TYPES } from '../content/property-types.js';
import {
  isPropertySegment,
  isSegments,
  isTextSegments,
  isWhole,
  segmentEmpty,
  segmentLabel,
  segmentText,
  segmentValue,
} from './segments.js';

export function propertyTypeOf(def, { config = false } = {}) {
  if (!def) return null;
  if (config) return def.type === 'link' ? 'link' : null;
  if (def.type === 'seg' || def.type === 'spot') return null;
  if (!def.list) return def.type || 'text';
  if (def.list === 'image') return 'images';
  return def.list.src === 'image' ? 'images' : null;
}

export const keysOf = (ctx, source) =>
  source ? new Set((schemaOf(ctx, source)?.properties || []).map((f) => f.key)) : null;

const empty = (def) => (def?.list ? [] : def?.type === 'number' ? undefined : '');

export function resolve(value, { def, placeholders = false, ...scope } = {}) {
  const text = TEXT_TYPES.includes(def?.type || 'text') && !def?.list;
  if (text && isTextSegments(value)) return value.map((p) => p.t).join('');
  if (isSegments(value)) {
    if (isWhole(value) && !text) {
      const v = segmentEmpty(value[0], scope) ? empty(def) : segmentValue(value[0], scope);
      if (v === undefined) return empty(def);
      return Array.isArray(v) && isObject(def?.list) ? v.map((src) => ({ src })) : v;
    }
    return value
      .map((p) =>
        isPropertySegment(p)
          ? segmentText(p, scope) || (placeholders && text ? segmentLabel(p) : '')
          : p.t,
      )
      .join('');
  }
  if (Array.isArray(value) && isObject(def?.list))
    return value.map((entry) =>
      isObject(entry)
        ? Object.fromEntries(
            Object.entries(entry).map(([k, v]) => {
              const sub = def.list[k];
              const type = isObject(sub) ? sub.type : sub;
              return [k, resolve(v, { ...scope, def: { type }, placeholders })];
            }),
          )
        : entry,
    );
  return value;
}

export function propertySegmentsOf(widget, t) {
  const out = [];
  const add = (path, v, type) => {
    if (!isSegments(v)) return;
    const whole = isWhole(v);
    v.forEach((segment, k) => {
      if (isPropertySegment(segment))
        out.push({
          path: whole ? path : [...path, k],
          segment,
          type: whole ? type : 'text',
          whole,
        });
    });
  };
  for (const f of t?.settings || []) {
    const v = widget?.[f.key];
    if (f.type === 'rich' && Array.isArray(v)) {
      v.forEach((line, i) =>
        (Array.isArray(line?.text) ? line.text : []).forEach((r, k) => {
          if (isPropertySegment(r))
            out.push({ path: [f.key, i, 'text', k], segment: r, type: 'text' });
        }),
      );
      continue;
    }
    add([f.key], v, propertyTypeOf(f));
    if (Array.isArray(v) && isObject(f.list))
      v.forEach((e, i) =>
        Object.entries(isObject(e) ? e : {}).forEach(([k, sv]) => {
          const sub = f.list[k];
          add([f.key, i, k], sv, (isObject(sub) ? sub.type : sub) || 'text');
        }),
      );
  }
  for (const c of t?.config || [])
    add(['config', c.key], widget?.config?.[c.key], propertyTypeOf(c, { config: true }));
  return out;
}

export function missingOf(widget, t, scope) {
  const uses = propertySegmentsOf(widget, t);
  const missing = [
    ...new Set(uses.filter((u) => segmentEmpty(u.segment, scope)).map((u) => u.segment.property)),
  ];
  return {
    segments: uses.length,
    all: uses.length > 0 && uses.every((u) => segmentEmpty(u.segment, scope)),
    missing,
  };
}

export function resolveWidget(widget, t, { placeholders = false, ...scope }) {
  const values = [
    ...(t?.settings || []).map((f) => widget?.[f.key]),
    ...Object.values(widget?.config || {}),
  ];
  const has = values.some(
    (v) =>
      isSegments(v) ||
      isTextSegments(v) ||
      (Array.isArray(v) && v.some((e) => isObject(e) && Object.values(e).some(isSegments))),
  );
  if (!has) return widget;
  const out = { ...widget };
  for (const f of t.settings || [])
    if (out[f.key] !== undefined && f.type !== 'rich')
      out[f.key] = resolve(out[f.key], { ...scope, def: f, placeholders });
  if (isObject(widget.config)) {
    out.config = { ...widget.config };
    for (const c of t.config || [])
      if (c.type === 'link' && out.config[c.key] !== undefined)
        out.config[c.key] = resolve(out.config[c.key], { ...scope, def: { type: 'link' } });
  }
  return out;
}
