/**
 * content/routes.json: every URL of the site, to a page id (docs/pages-and-urls.md).
 *   { "version": 1,
 *     "routes": { "/": "pag-boha", "/people/:person/": { "page": "pag-gk6t", "source": "people" } },
 *     "redirects": [{ "from": "/old/", "to": "/new/", "status": 302 }] }
 * A route's key is its path as the code names pages: "/" -> "home", "/people/:person/" ->
 * "people/[person]" (files.js pathOfId is the way back).
 */
import { isObject } from './is.js';

export const ROUTES = 'routes.json';

export const keyOfPath = (path) =>
  path === '/'
    ? 'home'
    : path
        .slice(1, -1)
        .split('/')
        .map((s) => (s.startsWith(':') ? `[${s.slice(1)}]` : s))
        .join('/');

/** A route's value as { page, source? } ("pag-…" alone is { page }). */
export const routeOf = (value) =>
  typeof value === 'string' ? { page: value } : isObject(value) ? value : {};

const EMPTY = Object.freeze({ pages: [], redirects: [], pidOf: new Map(), keyOf: new Map() });
const memo = new WeakMap();

/** { pages: [{ path, key, pid, source? }], redirects, pidOf: key -> pid, keyOf: pid -> key }. */
export function routeTable(data) {
  if (!isObject(data)) return EMPTY;
  if (memo.has(data)) return memo.get(data);
  const pages = Object.entries(isObject(data.routes) ? data.routes : {})
    .map(([path, value]) => {
      const { page, source } = routeOf(value);
      return { path, key: keyOfPath(path), pid: page, ...(source ? { source } : {}) };
    })
    .filter((r) => typeof r.pid === 'string' && r.path.startsWith('/') && r.path.endsWith('/'));
  const keyOf = new Map();
  for (const r of pages) if (!keyOf.has(r.pid)) keyOf.set(r.pid, r.key);
  const table = {
    pages,
    redirects: Array.isArray(data.redirects) ? data.redirects.filter(isObject) : [],
    pidOf: new Map(pages.map((r) => [r.key, r.pid])),
    keyOf,
  };
  memo.set(data, table);
  return table;
}

/** The table of content files ({ "routes.json": … }) or of render content (its `routing`). */
export const tableOf = (at) => routeTable(at?.[ROUTES] ?? at?.routing);

export const routeByKey = (at, key) => tableOf(at).pages.find((r) => r.key === key);

/** routes.json data with its page routes ([{ path, pid, source? }]) and/or redirects replaced. */
export function withRoutes(data, { pages, redirects } = {}) {
  const base = isObject(data) ? data : {};
  return {
    version: base.version ?? 1,
    routes: pages
      ? Object.fromEntries(
          pages.map((r) => [r.path, r.source ? { page: r.pid, source: r.source } : r.pid]),
        )
      : base.routes || {},
    redirects: redirects ?? base.redirects ?? [],
  };
}
