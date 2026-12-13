/**
 * Bindings: a widget's setting can show an item's properties instead of its own value, as
 * segments (./segments.js has the format):
 *
 *   "title": "Models"                              custom: the widget's own value
 *   "title": [{ "property": "name" }]              the item's whole value (any property type:
 *                                                  an image, a link, a list of images), when
 *                                                  the types fit
 *   "title": [{ "property": "count" }, { "t": " images" }]
 *                                                  text with properties (text settings only)
 *
 * The item: the first of the widget's source (./source.js: an item, the items of a list, the
 * ones From URL matches). A name that is no property of the item's schema but a source's id is
 * that source's list (its length as text). A name that is neither is an 'error'
 * (bindingProblems: Save refuses it, the build stops). A property the item has empty (missing,
 * null, '') leaves its segment empty; every property segment of a widget empty: the widget isn't on
 * the published page (./index.js). Values are escaped by the widgets as before: the resolver
 * only swaps values (resolveWidget, applied to every widget before it renders).
 *
 * Which settings can bind: every setting of a widget type (src/widgets/index.js
 * `settings`) and its config's links; a list of { src } properties to an images property as a whole;
 * in a list of objects, each text subkey can be bound; the Text widget's lines hold property
 * runs (../text.js). PROPERTY_FITS (../property-types.js) says which property types fit each
 * setting type.
 */
import { schemaOf } from '../schemas.js';
import { contentPath, pageFile, templateIdOf } from '../files.js';
import { isObject } from '../is.js';
import { eachWidget } from './ids.js';
import { MODES, fromOf, pageSourceOf, sourceOf } from './source.js';
import { PROPERTY_FITS, TEXT_TYPES } from '../property-types.js';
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

/**
 * The bind type of a setting's definition: its type, 'link' for a config link,
 * 'images' for a list of { src } objects; null when it can't bind as a whole (other lists).
 */
export function propertyTypeOf(def, { config = false } = {}) {
  if (!def) return null;
  if (config) return def.type === 'link' ? 'link' : null;
  if (def.type === 'seg' || def.type === 'spot') return null; // a choice of looks: nothing to bind
  if (!def.list) return def.type || 'text';
  if (def.list === 'image') return 'images';
  return def.list.src === 'image' ? 'images' : null;
}

/** What is wrong with a dotted token (segments.js dotted): '' when nothing. */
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

/** The property keys of a source (its schema), null without a source. */
export const keysOf = (ctx, source) =>
  source ? new Set((schemaOf(ctx, source)?.properties || []).map((f) => f.key)) : null;

const empty = (def) => (def?.list ? [] : def?.type === 'number' ? undefined : '');

/**
 * `value` of a setting (def: its registry definition) with the item's properties in it (scope:
 * { item, keys, sources }). placeholders (the editor's preview): an empty segment of a text shows
 * {name}.
 */
export function resolve(value, { def, placeholders = false, ...scope } = {}) {
  const text = TEXT_TYPES.includes(def?.type || 'text') && !def?.list;
  // typed text only (no property): a text setting's value is that text (was "[object Object]")
  if (text && isTextSegments(value)) return value.map((p) => p.t).join('');
  if (isSegments(value)) {
    if (isWhole(value) && !text) {
      const v = segmentEmpty(value[0], scope) ? empty(def) : segmentValue(value[0], scope);
      if (v === undefined) return empty(def);
      // an item's image paths in a list of { src } (e.g. the hero's placed images)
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

/**
 * Every property segment of a widget: [{ path, segment, type, whole }], path from the widget (['title'],
 * ['config', 'link'], ['meta', 0, 'value'], ['body', 1, 'text', 2] for a Text line's run),
 * type: the bind type of a whole value (propertyTypeOf), 'text' for a segment of a text.
 */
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
    // rich text (../text.js): its property runs show the item's properties as text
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

/**
 * The names of a widget's property segments that are empty (missing, null, '': ./segments.js isEmpty;
 * scope: { item, keys, sources }): { segments, all, missing } (how many property segments it has,
 * whether all are empty, the empty names in order, each once). All empty: the widget isn't on
 * the published page; the editor dims it.
 */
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

/**
 * A widget with its settings' and config links' segments resolved (scope: { item, keys, sources }; the
 * widget as it is when nothing is bound, so widgets without bindings render exactly as before).
 */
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

/**
 * Schema-aware checks of every page's widgets' sources and bindings (content:
 * contentFromFiles()): [{ level, message }]. 'error' (Save refuses, the build stops): a widget's
 * source that isn't a source, a property segment whose name is neither a property of its source
 * nor a source (with or without a source), a whole value of a type that doesn't fit. 'warn': a
 * widget's item that isn't in its source. files: only pages of these files (all: null).
 */
export function bindingProblems(content, { types, files = null }) {
  const out = [];
  for (const [id, page] of Object.entries(content?.pages || {})) {
    const file = pageFile(id, content);
    if (files && !files.has(file)) continue;
    const deep = { n: 0 }; // deep-linked Lists on this page (one at most)
    for (const [widget, , at, j] of eachWidget(page?.sections)) {
      const t = types[widget?.type];
      if (!t || !isObject(widget)) continue;
      const where = `${contentPath(file)}: section ${at + 1}, widget ${j + 1}`;
      const problem = (level, msg) => out.push({ level, message: `${where}: ${msg}` });
      // a Text has no source: its page's item and its tokens say what it shows (./source.js)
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
          if (s.mode === 'url') continue; // its route's problem (routes.json check)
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
        // not a property of its item: a source's list (its length: text only), else unknown
        // {items}: a list widget's own items (./segments.js), a list: text only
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
  // nested Lists (widgets/list/nested.js): loops and a third level, across the templates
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
