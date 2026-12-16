/**
 * Redirects: routes.json's "redirects", a list of { from, to, status? } (status 301, the
 * default, or 302). `from` is a path of the site ("/old/"), or a pattern for the item pages of
 * a template ("/old/[person]/", "/old/[person]/[year]/"); `to` is a path ("/new/",
 * "/new/[person]/") or a URL. The build writes
 * them to dist/_redirects (Cloudflare Pages and Netlify read it, their placeholders as ":person");
 * the dev server ignores them.
 *
 * Kept up to date by the editor (src/editor/server/editor-server.mjs, src/editor/save-flow.js), with the
 * functions here:
 *   a slug changed   the page's old path (a [param] page's pattern and item pages) redirects
 *                    to the new one
 *   a page deleted   its paths redirect to a page (its parent by default), or go (no redirect)
 *   an item's slug   its old page redirects to the new one (on Save)
 * and in every case the content's links to the old paths follow (moveLinks), redirects that
 * pointed at an old path point at the new one (no chains), and redirects to themselves or
 * from a path that is a page (again) go (pruneRedirects).
 */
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
import { isExternal } from './helpers.js';

/**
 * "/people/[person]/", "/people/[person]/[year]/": the paths of a template's item pages, as a
 * redirect pattern (its path: routes.js pathOfId), one named placeholder per param.
 */
const itemPattern = (id) => pathOfId(id);
/** Does path `p` fit pattern `pattern` ("/people/eeliya/" fits "/people/[person]/")? */
export const fits = (pattern, p) =>
  new RegExp(
    `^${pattern
      .split(PATH_PARAMS)
      .map((part, i) => (i % 2 ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('')}$`,
  ).test(p);

/** The redirect list of `files` (empty when there is none). */
export const redirectsOf = (files) => tableOf(files).redirects;

/** "/about#team" -> "/about/": a path as a key, without its #hash or ?query, ending in "/". */
export function pathKey(s) {
  const p = String(s).split(/[?#]/)[0];
  return p.endsWith('/') ? p : `${p}/`;
}

/** An internal link: a path on the site ("/about/", "/projects/#x"), not "//host" or a URL. */
const isPath = (s) => typeof s === 'string' && s.startsWith('/') && !s.startsWith('//');

/**
 * The pages of the site: every route's path (not 404) and a pattern per [param] page, plus the
 * other languages' paths (`content.otherPaths`, src/cli/content.mjs loadContent: "/en/over-ons/").
 */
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

/**
 * The other languages' paths for sitePaths: set where the default language's files are loaded
 * (src/cli/content.mjs loadContent, the editor's load: save-flow.js).
 */
let OTHER_PATHS = [];
export const setOtherPaths = (list) => {
  OTHER_PATHS = Array.isArray(list) ? list : [];
};

/** pathsOf the content files ({ "pages/pag-boha.json": data, ... }), the other languages' too. */
export const sitePaths = (files) =>
  pathsOf({ ...contentFromFiles(files), otherPaths: OTHER_PATHS });

/** Every string in data, with its JSON pointer parts: fn(value, parts). */
function eachString(data, fn, parts = []) {
  if (typeof data === 'string') fn(data, parts);
  else if (data && typeof data === 'object')
    for (const [k, v] of Object.entries(data)) eachString(v, fn, [...parts, k]);
}

/**
 * The paths that move: a Map of old path -> new path (null: gone, no redirect). `hash`: links
 * keep their #hash and ?query (a rename; not when sent to another page).
 * Links by id (src/render/hrefs.js) don't move with a path: `pages` (deleted page id -> the id
 * of the page it redirects to, or null) sends { page } links on, and `sources` (sources whose
 * [param] page is deleted) makes their { item } links broken.
 * Returns the link edits [{ file, parts, value }] (routes.json and images.json aside) and
 * `broken`, the number of links to gone paths or pages, which stay as they are.
 */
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

/**
 * The redirect list after `moves` (old path -> new path, or null): redirects to a moved path
 * follow it (or go with it), every moved path that has a new one gets a redirect (replacing
 * one from the same path; item pages through their template's pattern when that moves too),
 * and self-redirects go (add false: no new ones, a moved page's old address just goes).
 * Returns { list, added }.
 */
export function moveRedirects(list, moves, { add = true } = {}) {
  const out = [];
  for (const r of list) {
    if (!isPath(r.to) || !moves.has(pathKey(r.to))) out.push(r);
    else if (moves.get(pathKey(r.to)) !== null) out.push({ ...r, to: moves.get(pathKey(r.to)) });
  }
  // an item page's redirect is its pattern's ("/people/[person]/"), when that moves too
  const patterns = [...moves.keys()].filter(isPattern);
  const covered = (p) => !isPattern(p) && patterns.some((pattern) => fits(pattern, p));
  const added = [...moves]
    .filter(([from, to]) => add && to !== null && !covered(from))
    .map(([from, to]) => ({ from, to }));
  const froms = new Set(added.map((r) => r.from));
  const next = [...out.filter((r) => !froms.has(r.from)), ...added].filter((r) => r.from !== r.to);
  return { list: next, added: added.filter((r) => r.from !== r.to) };
}

/** Redirects from a path that is a page: they go (the page wins). Returns { list, pruned }. */
export function pruneRedirects(list, paths) {
  const pruned = list.filter((r) => isPath(r.from) && paths.has(pathKey(r.from)));
  return { list: list.filter((r) => !pruned.includes(r)), pruned };
}

/**
 * The moves of a page change, from the content files before it (`files`):
 *   { id, slug }      page `id` gets slug `slug`: its path, a [param] page's pattern and item
 *                     pages (each to the same item under the new pattern, its params taken in
 *                     order; gone when the count of params changes)
 *   { id, to }        page `id` deleted, its paths sent to `to` (a path), or gone (to null);
 *                     `to` may be a pattern of a [param] page above it ("/people/[person]/"):
 *                     each item page goes to its own outer page, the pattern to the pattern
 * Only the page's own paths move: every page has its own slug, other pages keep theirs.
 */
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
  // "/people/[person]/" for "/people/noor/2024/": "/people/noor/"
  const fill = (p) =>
    typeof to === 'string' && !isPattern(p)
      ? to.replace(PATH_PARAMS, (m, n) => params.get(p)?.[n] ?? m)
      : to;
  return new Map(paths.map((p) => [p, next ? renamed(p) : fill(p)]));
}

/**
 * A [param] folder's param renamed (`from` -> `to`, its pattern `pattern`: the URLs stay):
 * the redirects that name it in a pattern under it, from and to, use the new name.
 */
export function renameParam(list, pattern, from, to) {
  const re = new RegExp(`\\[${from}\\]`, 'g');
  return list.map((r) =>
    r.from.startsWith(pattern) || (isPath(r.to) && pathKey(r.to).startsWith(pattern))
      ? { ...r, from: r.from.replace(re, `[${to}]`), to: r.to.replace(re, `[${to}]`) }
      : r,
  );
}

/**
 * Item pages whose path changed between two versions of the content (an item's slug or name
 * changed): old path -> new path. An item is found by its id, else its name (or title), else
 * at the same place in its list.
 */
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

/** The 302s of folders without their own page ("ownPage": false, routes.js): to their first sub page. */
export const ownPageRedirects = (routes) =>
  routes.filter((r) => r.redirect).map((r) => ({ from: r.path, to: r.redirect, status: 302 }));

/** A folder without its own page, in the build: a page that goes on (if the 302 isn't served). */
export const redirectPage = (to) => {
  const url = JSON.stringify(to);
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"><title>Redirecting…</title><script>location.replace(${url})</script></head><body><a href="${to}">${to}</a></body></html>\n`;
};

/** "[person]" -> ":person": a pattern as the _redirects file's hosts read it. */
const hostPattern = (p) => p.replace(PATH_PARAMS, ':$1');

/** _redirects lines: "from to status"; a page path also without its trailing "/". */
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

/**
 * The build's redirects: the list without those from a page (they would hide it), and
 * warnings for those and for a `to` that is no page of the site.
 */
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
      // a redirect that leads back to where it started never reaches a page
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
        problems.push(`${at(r)}: there is no page ${r.to}: redirect to a page that exists, or remove it (Site settings › Redirects)`);
    }
    return true;
  });
  return { list: kept, warnings, problems };
}
