import { schemaOf } from '../content/schemas.js';
import { contentPath, pageFile, templateIdOf } from '../content/files.js';
import { isObject } from '../is.js';
import { eachWidget } from './ids.js';
import { MODES, fromOf, pageSourceOf, sourceOf } from './source.js';
import { PROPERTY_FITS, TEXT_TYPES } from '../content/property-types.js';
import { flatWidgets, nestingProblems, detailsWarnings } from '../../widgets/index.js';
import { ITEMS, dotted } from './segments.js';
import { keysOf, propertySegmentsOf } from './resolve.js';

export {
  propertyTypeOf,
  keysOf,
  resolve,
  propertySegmentsOf,
  missingOf,
  resolveWidget,
} from './resolve.js';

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
