import { isTemplate, pageIdOf, paramsOf, parentId, sourceFile } from '../content/files.js';
import { routeByKey } from '../content/route-table.js';
import { isObject } from '../is.js';
import { schemaOf } from '../content/schemas.js';
import { defaultWhere, query, unmatched } from '../content/query.js';
import { widgetsOf, eachWidget, isOff } from './ids.js';

export const MODES = ['item', 'all', 'url'];

const pageItemOf = (route) => route?.album ?? null;

export const sourceOf = (widget) => {
  const s = widget?.source;
  if (!isObject(s) || !MODES.includes(s.mode)) return null;
  return s.mode === 'url' || (typeof s.from === 'string' && s.from) ? s : null;
};

export function pageSourceOf(content, id) {
  let at = id;
  while (at) {
    const source = routeByKey(content, at)?.source;
    if (source) return source;
    at = parentId(at);
  }
  return null;
}

export const hasItems = (ctx, widget) => !!sourceOf(widget);

export const fromOf = (s, routeSource) => (s?.mode === 'url' ? routeSource : s?.from) || null;

export const widgetFromOf = (content, file, widget) =>
  fromOf(sourceOf(widget), pageSourceOf(content, pageIdOf(file, content)));

const listOf = (ctx, from) => (Array.isArray(ctx?.sources?.[from]) ? ctx.sources[from] : []);

export function fromSectionOf(section, route, ctx) {
  if (!section || section.from === undefined) return section;
  const key = isObject(section.from) ? section.from.property : '';
  const item = pageItemOf(route);
  const own = typeof key === 'string' && key ? item?.[key] : undefined;
  const source = route?.source;
  const list = Array.isArray(ctx?.sources?.[source]) ? ctx.sources[source] : [];
  const index = item ? list.findIndex((it) => it?.id === item.id) : -1;
  const editing = route?.editFrom === key && source && index >= 0;
  if (!isObject(own))
    return {
      id: section.id,
      from: section.from,
      widgets: [],
      enabled: section.enabled,
      ...(editing
        ? { editFile: sourceFile(source), editParts: ['items', index, key] }
        : { missing: true }),
    };
  return {
    ...own,
    id: section.id,
    from: section.from,
    ...(section.enabled === false ? { enabled: false } : {}),
    ...(editing ? { editFile: sourceFile(source), editParts: ['items', index, key] } : {}),
  };
}

export function widgetItems(ctx, route, widget, type) {
  if (type?.pageItem) {
    const item = pageItemOf(route);
    const source = item ? (route?.source ?? null) : null;
    return {
      source,
      items: item ? [item] : [],
      item,
      index: item ? (route?.index ?? -1) : -1,
      indexOf: (it) =>
        Array.isArray(ctx?.sources?.[source]) ? ctx.sources[source].indexOf(it) : -1,
    };
  }
  const s = sourceOf(widget);
  if (!s) return { source: null, items: [], item: null, index: -1, indexOf: () => -1 };
  const from = fromOf(s, route?.source);
  const list = listOf(ctx, from);
  let items = list;
  if (s.mode === 'item') items = list.filter((it) => it?.id === s.id).slice(0, 1);
  else if (s.mode === 'url')
    items = query(list, s.where, route?.params || {}, {
      schema: schemaOf(ctx, from),
      refs: refsOf(route),
    });
  if (s.mode !== 'item' && type?.showOnly) items = type.showOnly(widget, items);
  const item = items[0] ?? null;
  const indexOf = (it) => list.indexOf(it);
  return { source: from, items, item, index: item ? indexOf(item) : -1, indexOf };
}

export const refsOf = (route) =>
  Object.fromEntries(Object.entries(route?.items || {}).map(([p, it]) => [p, it?.id]));

export const mainOf = (page) =>
  (typeof page?.main === 'string' && widgetsOf(page).find((widget) => widget?.id === page.main)) ||
  null;

export function mainAt(page) {
  if (typeof page?.main !== 'string') return null;
  for (const [widget, , at, j] of eachWidget(page?.sections))
    if (widget?.id === page.main) return { widget, at, j };
  return null;
}

export function mainProblem(content, id) {
  if (!isTemplate(id)) return null;
  const page = content?.pages?.[id];
  const main = mainOf(page);
  const say = (kind, why, more = {}) => ({ kind, message: `No pages are built: ${why}`, ...more });
  if (!main) return say('none', 'pick the main widget');
  const at = mainAt(page);
  if (isOff(main, page.sections?.[at?.at]))
    return say('off', 'the main widget is hidden (or its section is): show it');
  const s = sourceOf(main);
  if (s?.mode !== 'url') return say('mode', 'the main widget isn’t From URL');
  const from = pageSourceOf(content, id);
  if (!Array.isArray(content?.sources?.[from]))
    return say('source', 'the route’s source is missing');
  const [first] = unmatched(s.where, paramsOf(id), schemaOf(content, from));
  if (!first) return null;
  return first.problem === 'any'
    ? say('any', `[${first.param}] needs a property to match`, first)
    : say('missing', `[${first.param}] matches no property`, first);
}

export const urlSource = (content, from, params) => ({
  mode: 'url',
  where: defaultWhere(params, schemaOf(content, from)),
});

export function fitSource(source, { params = [], content, to = null } = {}) {
  const s = sourceOf({ source });
  if (!s) return undefined;
  if (s.mode !== 'url') return s;
  return params.length && to ? urlSource(content, to, params) : undefined;
}
