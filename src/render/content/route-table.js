import { isObject } from '../is.js';

export const ROUTES = 'routes.json';

export const keyOfPath = (path) => (path === '/' ? 'home' : path.slice(1, -1));

export const routeOf = (value) =>
  typeof value === 'string' ? { page: value } : isObject(value) ? value : {};

const EMPTY = Object.freeze({ pages: [], redirects: [], pidOf: new Map(), keyOf: new Map() });
const memo = new WeakMap();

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

export const tableOf = (at) => routeTable(at?.[ROUTES] ?? at?.routing);

export const routeByKey = (at, key) => tableOf(at).pages.find((r) => r.key === key);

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
