import { schemaOf } from '../content/schemas.js';
import { contentPath, pageFile, templateIdOf } from '../content/files.js';
import { isObject } from '../is.js';
import { eachWidget } from './ids.js';
import { MODES, fromOf, pageSourceOf, sourceOf } from './source.js';
import { PROPERTY_FITS, TEXT_TYPES } from '../content/property-types.js';
import { flatWidgets, nestingProblems } from '../../widgets/list/nested.js';
import { detailsWarnings } from '../../widgets/list/details.js';
import {
  ITEMS,
  dotted,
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

function dottedProblem(content, d) {
  const list = content.sources?.[d.set];
  if (!Array.isArray(list)) return `names "${d.set}", which is not a source`;
  if (d.engine !== undefined)
    return d.engine === 'count' ? '' : `has no engine value "@${d.engine}" (only @count)`;
  if (!list.some((it) => it?.id === d.id))
    return `names "${d.id}", which is not an item of ${d.set}`;
  const keys = keysOf(content, d.set);
  return keys?.has(d.field) ? '' : `${d.set} has no property "${d.field}"`;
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

export function bindingProblems(content, { types, files = null }) {
  const out = [];
  for (const [id, page] of Object.entries(content?.pages || {})) {
    const file = pageFile(id, content);
    if (files && !files.has(file)) continue;
    const deep = { n: 0 };
    for (const [widget, , at, j] of eachWidget(page?.sections)) {
      const t = types[widget?.type];
      if (!t || !isObject(widget)) continue;
      const where = `${contentPath(file)}: section ${at + 1}, widget ${j + 1}`;
      const problem = (level, msg) => out.push({ level, message: `${where}: ${msg}` });
      const s = t.pageItem ? null : sourceOf(widget);
      if (!t.pageItem && widget.source !== undefined && !s) {
        problem(
          'error',
          `source: { "mode": ${MODES.map((m) => `"${m}"`).join(' | ')}, "from": "<source>" }`,
        );
        continue;
      }
      const from = t.pageItem ? pageSourceOf(content, id) : fromOf(s, pageSourceOf(content, id));
      if (s) {
        const list = content.sources?.[from];
        if (!Array.isArray(list)) {
          if (s.mode === 'url') continue;
          problem('error', `source: "${from}" is not a source`);
          continue;
        }
        if (s.mode === 'item' && !list.some((it) => it?.id === s.id))
          problem('warn', `source: "${s.id}" is not in ${from}: its bound settings are empty`);
      }
      t.checkBindings?.(content, widget, problem, deep, s || t.pageItem ? from : null);
      const uses = propertySegmentsOf(widget, t);
      const props = s || t.pageItem ? schemaOf(content, from)?.properties || [] : [];
      for (const u of uses) {
        const name = u.path.join('.');
        const key = u.segment.property;
        const dot = dotted(key);
        if (dot) {
          const why = dottedProblem(content, dot);
          if (why) problem('error', `${name}: {${key}} ${why}`);
          else if (dot.engine !== undefined && u.type !== 'text' && !TEXT_TYPES.includes(u.type))
            problem('error', `${name}: {${key}} (a number) only fits a text setting`);
          continue;
        }
        const f = props.find((x) => x.key === key);
        if (!f && key === ITEMS && t.list) {
          if (u.type !== 'text' && !TEXT_TYPES.includes(u.type))
            problem('error', `${name}: {items} (a list) only fits a text setting`);
        } else if (!f) {
          problem(
            'error',
            s || (t.pageItem && from)
              ? `${name}: ${from} has no property "${key}"`
              : t.pageItem
                ? `${name}: "${key}" is a property of an item, and this page shows none: give the widget a source ({ "mode": "item", "from": "<source>", "id": "<item id>" }), or show the page at a [param] route and set its "main" to the widget that finds the item`
                : `${name}: "${key}" is not a property (the widget has no source for its properties: give it a source, { "mode": "item", "from": "<source>", "id": "<item id>" })`,
          );
        } else if (u.whole && !(PROPERTY_FITS[u.type] || []).includes(f.type))
          problem(
            'error',
            `${name}: ${from}.${key} (${f.type}) doesn't fit a ${u.type || 'list'} setting`,
          );
      }
    }
  }
  if (!files || [...files].some((f) => templateIdOf(f))) {
    out.push(...nestingProblems(content?.templates), ...detailsWarnings(content?.templates));
    for (const [id, tpl] of Object.entries(content?.templates || {}))
      for (const w of flatWidgets(tpl))
        types[w?.type]?.checkBindings?.(content, w, (level, msg) =>
          out.push({ level, message: `templates/${id}.json: ${msg}` }),
        );
  }
  return out;
}
