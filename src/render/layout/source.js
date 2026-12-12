/**
 * A widget's source: the items it shows (its bound settings the first one, a list widget all of
 * them). Stored on the widget as "source", one of:
 *
 *   { "mode": "item", "from": "people", "id": "itm-qw7b" }   one item, picked
 *   { "mode": "all",  "from": "people" }                   every item (list widgets only)
 *   { "mode": "url",  "where": { "op": "and", "rules": [...] } }
 *                                                          the items of the page's route
 *                                                          source (routes.json) matching its
 *                                                          address (src/render/query.js)
 *   no "source"                                            None: the widget's own texts
 *
 * Item widgets (a type without `list`) offer Item / From URL / None, list widgets (`list: true`: the List) A source / From URL / None. A type with `pageItem` (Text) has no source: it shows the item its page shows (its tokens name other data: segments.js). From URL only on a [param] page:
 * every param of its address has a row (a rule) or is Any (no rule).
 *
 * The main widget of a [param] page ("main": "<widget id>" in its page file) decides which pages
 * exist (src/render/routes.js): one per value its rules give the page's own param, among the
 * items that match the params above; a page exists when at least one item matches. It must be
 * From URL with a rule for every param (no Any): else no pages are built (mainProblem says why).
 */
import { isTemplate, pageIdOf, paramsOf } from '../files.js';
import { routeByKey } from '../route-table.js';
import { isObject } from '../is.js';
import { schemaOf } from '../schemas.js';
import { defaultWhere, query, unmatched } from '../query.js';
import { widgetsOf, eachWidget, isOff } from './ids.js';

export const MODES = ['item', 'all', 'url'];

/** The widget's source ({ mode, from?, id?, where? }), null for None (or a broken one). */
export const sourceOf = (widget) => {
  const s = widget?.source;
  if (!isObject(s) || !MODES.includes(s.mode)) return null;
  return s.mode === 'url' || (typeof s.from === 'string' && s.from) ? s : null;
};

/** The source list of [param] page `id`: its route's `source` (routes.json), null without. */
export const pageSourceOf = (content, id) => routeByKey(content, id)?.source ?? null;

/** Does a widget have items to pick properties from: a source? */
export const hasItems = (ctx, widget) => !!sourceOf(widget);

/** The list a source reads: its own `from`; From URL the page route's (routeSource). */
export const fromOf = (s, routeSource) => (s?.mode === 'url' ? routeSource : s?.from) || null;

/** The list `widget` of page file `file` reads (content: contentFromFiles()). */
export const widgetFromOf = (content, file, widget) =>
  fromOf(sourceOf(widget), pageSourceOf(content, pageIdOf(file, content)));

/** The source list `from` of a context or content ([] when it isn't one). */
const listOf = (ctx, from) => (Array.isArray(ctx?.sources?.[from]) ? ctx.sources[from] : []);

/**
 * What a widget shows: { source, items, item, index, indexOf }: its source's id, its items, the
 * first (its bound settings') and that one's index in the source (indexOf: any item's, for the
 * editor's markers); source null and items [] for None.
 * This helper never imports a widget module.
 * route: the page's (its params on a [param] page, the ids of their items as refs, and its
 * `source`: the list From URL reads).
 */
export function widgetItems(ctx, route, widget, type) {
  // a Text has no source of its own: it shows the item its page shows (route.album), if any
  if (type?.pageItem) {
    const item = route?.album ?? null;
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
  // the type's own narrowing of them (a List's Show only, config.showOnly)
  if (s.mode !== 'item' && type?.showOnly) items = type.showOnly(widget, items);
  const item = items[0] ?? null;
  const indexOf = (it) => list.indexOf(it);
  return { source: from, items, item, index: item ? indexOf(item) : -1, indexOf };
}

/** The ids of a page's param items ({ person: "itm-qw7b" }): what a reference property can hold. */
export const refsOf = (route) =>
  Object.fromEntries(Object.entries(route?.items || {}).map(([p, it]) => [p, it?.id]));

/** The main widget of a page (its "main" widget id), null when there is none. */
export const mainOf = (page) =>
  (typeof page?.main === 'string' && widgetsOf(page).find((widget) => widget?.id === page.main)) ||
  null;

/** Where the main widget sits: { widget, at, j } (null without one). */
export function mainAt(page) {
  if (typeof page?.main !== 'string') return null;
  for (const [widget, , at, j] of eachWidget(page?.sections))
    if (widget?.id === page.main) return { widget, at, j };
  return null;
}

/**
 * Why [param] page `id` builds no pages, or null when its main widget can decide them:
 * { kind, message, param?, property? }. kind: 'none' (no main widget), 'off' (it or its
 * section is off: not on the published page), 'mode' (not From URL),
 * 'source' (its route's source isn't a list), 'any' / 'missing' (a param without a rule, or one whose
 * property the source doesn't have: param names it). The message is the page head's warning.
 */
export function mainProblem(content, id) {
  if (!isTemplate(id)) return null;
  const page = content?.pages?.[id];
  const main = mainOf(page);
  const say = (kind, why, more = {}) => ({ kind, message: `No pages are built: ${why}`, ...more });
  if (!main) return say('none', 'pick the main widget');
  // off (itself or its section): not on the published page, so it decides no pages (the editor
  // still gets them to edit on, unbuilt)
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

/** A From URL source on a page with `params` and route source `from`: each param on its default property. */
export const urlSource = (content, from, params) => ({
  mode: 'url',
  where: defaultWhere(params, schemaOf(content, from)),
});

/**
 * A new widget's source fitted to its page (Add widget): From URL on a [param] page matches
 * every param of its address (its default properties against the route's source `to`); on a
 * page without params From URL can't be (None, undefined). Item and All stay as they are.
 */
export function fitSource(source, { params = [], content, to = null } = {}) {
  const s = sourceOf({ source });
  if (!s) return undefined;
  if (s.mode !== 'url') return s;
  return params.length && to ? urlSource(content, to, params) : undefined;
}
