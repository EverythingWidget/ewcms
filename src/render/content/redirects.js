import {
  IMAGES,
  PATH_PARAMS,
  ROUTES,
  contentFromFiles,
  contentPath,
  isPattern,
  isTemplate,
  paramsOf,
} from './files.js';
import { tableOf } from './route-table.js';
import { getRoutes, pathOfId } from './routes.js';
import { isExternal } from '../helpers.js';

const itemPattern = (id) => pathOfId(id);
export const fits = (pattern, p) =>
  new RegExp(
    `^${pattern
      .split(PATH_PARAMS)
      .map((part, i) => (i % 2 ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('')}$`,
  ).test(p);

export const redirectsOf = (files) => tableOf(files).redirects;

export function pathKey(s) {
  const p = String(s).split(/[?#]/)[0];
  return p.endsWith('/') ? p : `${p}/`;
}

const isPath = (s) => typeof s === 'string' && s.startsWith('/') && !s.startsWith('//');

export function pathsOf(content) {
  const paths = new Set(
    getRoutes(content)
      .filter((r) => r.out !== '404.html')
      .map((r) => r.path),
  );
  for (const id of Object.keys(content.pages))
    if (isTemplate(id)) paths.add((content.prefix || '') + itemPattern(id));
  for (const p of content.otherPaths || []) paths.add(p);
  return paths;
}

export const sitePaths = (files, otherPaths = []) =>
  pathsOf({ ...contentFromFiles(files), otherPaths });

function eachString(data, fn, parts = []) {
  if (typeof data === 'string') fn(data, parts);
  else if (data && typeof data === 'object')
    for (const [k, v] of Object.entries(data)) eachString(v, fn, [...parts, k]);
}

export function moveLinks(
  files,
  moves,
  { hash = true, pages = new Map(), sources = new Set() } = {},
) {
  const edits = [];
  let broken = 0;
  for (const [file, data] of Object.entries(files)) {
    if (file === ROUTES || file === IMAGES) continue;
    eachString(data, (s, parts) => {
      if (parts.at(-1) === 'page' && pages.has(s)) {
        if (pages.get(s) === null) broken++;
        else edits.push({ file, parts, value: pages.get(s) });
        return;
      }
      if (parts.at(-2) === 'item' && parts.at(-1) === 'source' && sources.has(s))
        return void broken++;
      if (!isPath(s) || !moves.has(pathKey(s))) return;
      const to = moves.get(pathKey(s));
      if (to === null) broken++;
      else
        edits.push({ file, parts, value: to + (hash ? s.slice(s.split(/[?#]/)[0].length) : '') });
    });
  }
  return { edits, broken };
}

export function moveRedirects(list, moves, { add = true } = {}) {
  const out = [];
  for (const r of list) {
    if (!isPath(r.to) || !moves.has(pathKey(r.to))) out.push(r);
    else if (moves.get(pathKey(r.to)) !== null) out.push({ ...r, to: moves.get(pathKey(r.to)) });
  }
  const patterns = [...moves.keys()].filter(isPattern);
  const covered = (p) => !isPattern(p) && patterns.some((pattern) => fits(pattern, p));
  const added = [...moves]
    .filter(([from, to]) => add && to !== null && !covered(from))
    .map(([from, to]) => ({ from, to }));
  const froms = new Set(added.map((r) => r.from));
  const next = [...out.filter((r) => !froms.has(r.from)), ...added].filter((r) => r.from !== r.to);
  return { list: next, added: added.filter((r) => r.from !== r.to) };
}

export function pruneRedirects(list, paths) {
  const pruned = list.filter((r) => isPath(r.from) && paths.has(pathKey(r.from)));
  return { list: list.filter((r) => !pruned.includes(r)), pruned };
}

export function pageMoves(files, { id, slug, to }) {
  const routes = getRoutes(contentFromFiles(files)).filter((r) => r.id === id);
  const paths = [...new Set([...routes.map((r) => r.path), pathOfId(id)])];
  const params = new Map(routes.map((r) => [r.path, r.params || {}]));
  const was = paramsOf(id);
  const next = slug === undefined ? null : paramsOf(slug);
  const renamed = (p) => {
    if (p === pathOfId(id)) return pathOfId(slug);
    if (next.length !== was.length) return null;
    const values = was.map((n) => params.get(p)?.[n]);
    let i = 0;
    return pathOfId(slug).replace(PATH_PARAMS, (m) => values[i++] ?? m);
  };
  const fill = (p) =>
    typeof to === 'string' && !isPattern(p)
      ? to.replace(PATH_PARAMS, (m, n) => params.get(p)?.[n] ?? m)
      : to;
  return new Map(paths.map((p) => [p, next ? renamed(p) : fill(p)]));
}

export function renameParam(list, pattern, from, to) {
  const re = new RegExp(`\\[${from}\\]`, 'g');
  return list.map((r) =>
    r.from.startsWith(pattern) || (isPath(r.to) && pathKey(r.to).startsWith(pattern))
      ? { ...r, from: r.from.replace(re, `[${to}]`), to: r.to.replace(re, `[${to}]`) }
      : r,
  );
}

export function itemMoves(before, after) {
  const items = (files) => getRoutes(contentFromFiles(files)).filter((r) => r.album);
  const now = items(after);
  const paths = new Set(now.map((r) => r.path));
  const moves = new Map();
  for (const r of items(before)) {
    if (paths.has(r.path)) continue;
    const same = now.filter((n) => n.id === r.id);
    const match =
      same.find((n) => n.album?.id && n.album.id === r.album?.id) ||
      same.find((n) => n.name !== undefined && n.name === r.name) ||
      same.find((n) => n.index === r.index);
    if (match && !moves.has(r.path)) moves.set(r.path, match.path);
  }
  return moves;
}

export const ownPageRedirects = (routes) =>
  routes.filter((r) => r.redirect).map((r) => ({ from: r.path, to: r.redirect, status: 302 }));

export const redirectPage = (to) => {
  const url = JSON.stringify(to);
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"><title>Redirecting…</title><script>location.replace(${url})</script></head><body><a href="${to}">${to}</a></body></html>\n`;
};

const hostPattern = (p) => p.replace(PATH_PARAMS, ':$1');

export function redirectsText(list) {
  return list
    .flatMap((r) => {
      const status = r.status ?? 301;
      const from = hostPattern(r.from);
      const froms = from !== '/' && from.endsWith('/') ? [from, from.slice(0, -1)] : [from];
      return froms.map((f) => `${f} ${hostPattern(r.to)} ${status}`);
    })
    .join('\n');
}

export function buildRedirects(list, paths) {
  const warnings = [];
  const problems = [];
  const at = (r) => `${contentPath(ROUTES)}: redirect ${r.from} -> ${r.to}`;
  const next = new Map(list.map((r) => [pathKey(r.from), r]));
  const looped = new Set();
  const kept = list.filter((r) => {
    if (paths.has(pathKey(r.from))) {
      warnings.push(
        `${r.from} is a page: its redirect is left out (remove it in Site settings › Redirects)`,
      );
      return false;
    }
    if (!isExternal(r.to) && !paths.has(pathKey(r.to))) {
      warnings.push(`${r.from} -> ${r.to}: there is no page ${r.to}`);
      const chain = [];
      let n = r;
      while (n && !chain.includes(pathKey(n.from))) {
        chain.push(pathKey(n.from));
        n = next.get(pathKey(n.to));
      }
      if (n && pathKey(n.from) === chain[0]) {
        if (!looped.has(chain[0]))
          problems.push(
            `${at(r)}: the redirects go round in a loop (${[...chain, chain[0]].join(' -> ')}): point one of them at a page`,
          );
        chain.forEach((p) => looped.add(p));
      } else if (!looped.has(pathKey(r.from)))
        problems.push(
          `${at(r)}: there is no page ${r.to}: redirect to a page that exists, or remove it (Site settings › Redirects)`,
        );
    }
    return true;
  });
  return { list: kept, warnings, problems };
}
