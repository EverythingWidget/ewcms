/**
 * The pages, flat: their rows in the Pages list and the menu links (header.json, the only tree).
 * A page is its id ("pag-…"): the editor holds that everywhere (rows, selection, ops, the menu).
 * Its slug ("about", "people/[person]") is only its visible URL.
 */
import {
  HEADER,
  LANG_ROUTES,
  SITE,
  contentFromFiles,
  isTemplate,
  pageFile,
  pageFileOf,
  slugOfPage,
  slugProblem,
  slugValue,
} from '../../render/files.js';
import { tableOf } from '../../render/route-table.js';
import { getRoutes, navOrder, pageTitle, pathOfId, titleCase } from '../../render/routes.js';

export const FIXED = ['home', '404'];
const nameOf = (id) => id.slice(id.lastIndexOf('/') + 1);

export function titleOf(files, id) {
  if (id === 'home') return 'Home';
  if (isTemplate(id)) return nameOf(id);
  const d = files[pageFile(id, files)] || {};
  return d.meta?.title || pageTitle(d) || titleCase(nameOf(id));
}

/** Every page's slug, in routes.json's order. */
export const pageIds = (files) => tableOf(files).pages.map((r) => r.key);

/**
 * The slugs the pages but those in `except` (page ids) use: routes.json's, and their own in
 * the default language (lang/routes.json "slugs"): a new or renamed slug can't be one of them.
 * The home (or 404) page's own slug counts too: its URL is "/" for now, but the slug is its
 * URL again once another page is home.
 */
export function usedSlugs(files, except = []) {
  const out = new Set();
  for (const { key, pid } of tableOf(files).pages) {
    if (except.includes(pid)) continue;
    out.add(key);
    out.add(slugOfPage(files, pid));
    const reserved = isTemplate(key) ? null : slugValue(files?.[LANG_ROUTES]?.slugs?.[pid]);
    if (reserved) out.add(reserved);
  }
  return [...out];
}

/**
 * What is wrong with `slug` as a page's slug ('' when nothing): slugProblem against the slugs
 * the other pages use (usedSlugs; `except`: the page itself and what moves with it), and, when
 * site.json lists more than one language, a first part that is a language code: that
 * language's URLs start with it.
 */
export function pageSlugProblem(slug, files, except = []) {
  const bad = slugProblem(slug, usedSlugs(files, except));
  if (bad) return bad;
  const site = files?.[SITE] || {};
  const languages = Array.isArray(site.languages) ? [...new Set([site.lang, ...site.languages])] : [];
  const first = String(slug).split('/')[0];
  return languages.length > 1 && languages.includes(first)
    ? `"${first}" is a language code: that language's URLs start with /${first}/`
    : '';
}

/**
 * The Pages list: one row per page, flat, in routes.json's order, each with its slug's path
 * ("/people/[person]/" for a [param] page; its item pages are not rows). The menu (header.json)
 * is the only tree.
 */
export function pageRows(files, routes = null) {
  const built = (routes ?? getRoutes(contentFromFiles(files))).filter((r) => !r.unbuilt);
  const order = navOrder(files[HEADER] || {});
  return tableOf(files).pages.map(({ key: slug, pid }) => {
    const d = files[pageFileOf(pid)] || {};
    const template = isTemplate(slug);
    return {
      id: pid,
      slug,
      title: titleOf(files, slug),
      // its URL: its own slug in the default language when it has one
      path: pathOfId(slugOfPage(files, pid)),
      linked: order.includes(pid),
      template,
      count: template ? built.filter((r) => r.pid === pid).length : undefined,
      fixed: FIXED.includes(slug),
      noindex: !!d.meta?.noindex,
    };
  });
}

/**
 * The page entry the preview shows at `path`. A path its page just left (the slug changed) still
 * means that page: the selection `was` holds its id. Else the first page.
 */
export function pageShowing(entries, path, was = null) {
  const pages = entries.filter((e) => e.kind === 'page');
  const shows = (e) => e.path === path || e.items?.some((it) => it.path === path);
  return pages.find(shows) || pages.find((e) => was?.pid && e.pid === was.pid) || pages[0];
}

/** A [param] page's tag: how many item pages it has ("per item · 3"). */
export const tagOf = (row) =>
  row.template ? { text: `per item · ${row.count ?? 0}`, warn: !row.count } : null;

/** The editor entry (ui.pages) a row opens. */
export const entryFor = (pages, row) =>
  pages.find((p) =>
    row.itemTemplate
      ? p.kind === 'item-template' && p.id === row.id
      : row.synced
        ? p.kind === 'synced' && p.id === row.id
        : row.part
          ? p.kind === 'part' && p.id === row.id
          : row.template
            ? p.template === row.id
            : p.kind === 'page' && p.pid === row.id && !p.items,
  );

/** Does `entry` show `path` (its own, or one of its item pages)? */
export const entryShows = (entry, path) =>
  !!entry &&
  entry.kind !== 'part' &&
  (entry.path === path || !!entry.items?.some((it) => it.path === path));

/** How many links to page `pid` the content has ({ page } links; file `own` left out). */
export function linksTo(files, pid, own = '') {
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (v.page === pid) n++;
      Object.values(v).forEach(walk);
    }
  };
  for (const [file, data] of Object.entries(files)) if (file !== own) walk(data);
  return n;
}

function findItem(header, pid) {
  for (let i = 0; i < header.length; i++) {
    if (header[i]?.page === pid) return { list: header, index: i };
    const kids = header[i]?.children;
    if (Array.isArray(kids)) {
      const j = kids.findIndex((c) => c?.page === pid);
      if (j >= 0) return { list: kids, index: j };
    }
  }
  return null;
}

const copy = (nav) => {
  const next = structuredClone(nav || {});
  if (!Array.isArray(next.header)) next.header = [];
  return next;
};

/** The ids of the menu's items (header.json data), dropdown children too. */
export const menuIds = (nav) =>
  new Set(
    (Array.isArray(nav?.header) ? nav.header : [])
      .flatMap((it) => [it?.id, ...(Array.isArray(it?.children) ? it.children : []).map((c) => c?.id)])
      .filter((id) => typeof id === 'string'),
  );

/**
 * The menu with page `pid` added last, at the top level, as item `id` (once: a linked page stays
 * put). Its label is the language's (header.json "labels" by `id`).
 */
export function linkPage(nav, pid, id) {
  const next = copy(nav);
  if (!findItem(next.header, pid)) next.header.push({ id, page: pid });
  return next;
}

/** The menu without page `pid` (its dropdown's pages take its place). */
export function unlinkPage(nav, pid) {
  const next = copy(nav);
  const out = [];
  for (const it of next.header) {
    if (it?.page === pid) out.push(...(Array.isArray(it.children) ? it.children : []));
    else {
      if (Array.isArray(it?.children)) {
        it.children = it.children.filter((c) => c?.page !== pid);
        if (!it.children.length) delete it.children;
      }
      out.push(it);
    }
  }
  next.header = out;
  return next;
}
