// A page is its id ("pag-…"). Its slug is only its visible URL. The Pages list is flat; the menu is the only tree.
import {
  HEADER,
  LANG_ROUTES,
  SITE,
  contentFromFiles,
  hasParam,
  isItemSubPage,
  isTemplate,
  pageFile,
  parentId,
  pageFileOf,
  slugOfPage,
  slugProblem,
  slugValue,
} from '../../render/content/files.js';
import { tableOf } from '../../render/content/route-table.js';
import { getRoutes, navOrder, pageTitle, pathOfId, titleCase } from '../../render/content/routes.js';

export const FIXED = ['home', '404'];
const nameOf = (id) => id.slice(id.lastIndexOf('/') + 1);

export function titleOf(files, id) {
  if (id === 'home') return 'Home';
  if (isTemplate(id)) return nameOf(id);
  const d = files[pageFile(id, files)] || {};
  return d.meta?.title || pageTitle(d) || titleCase(nameOf(id));
}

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
    const reserved = hasParam(key) ? null : slugValue(files?.[LANG_ROUTES]?.slugs?.[pid]);
    if (reserved) out.add(reserved);
  }
  return [...out];
}

export function pageSlugProblem(slug, files, except = []) {
  const bad = slugProblem(slug, usedSlugs(files, except));
  if (bad) return bad;
  if (isItemSubPage(slug) && !tableOf(files).pidOf.has(parentId(slug)))
    return `No parent page ${pathOfId(parentId(slug))} yet: create it first`;
  const site = files?.[SITE] || {};
  const languages = Array.isArray(site.languages) ? [...new Set([site.lang, ...site.languages])] : [];
  const first = String(slug).split('/')[0];
  return languages.length > 1 && languages.includes(first)
    ? `"${first}" is a language code: that language's URLs start with /${first}/`
    : '';
}

export function pageCards(files, routes = null) {
  const built = (routes ?? getRoutes(contentFromFiles(files))).filter((r) => !r.unbuilt);
  const order = navOrder(files[HEADER] || {});
  return tableOf(files).pages.map(({ key: slug, pid }) => {
    const d = files[pageFileOf(pid)] || {};
    const template = hasParam(slug);
    return {
      id: pid,
      slug,
      title: titleOf(files, slug),
      path: pathOfId(slugOfPage(files, pid)),
      linked: order.includes(pid),
      template,
      count: template ? built.filter((r) => r.pid === pid).length : undefined,
      fixed: FIXED.includes(slug),
      noindex: !!d.meta?.noindex,
      enabled: d.enabled !== false,
    };
  });
}

export function pageShowing(entries, path, was = null) {
  const pages = entries.filter((e) => e.kind === 'page');
  const shows = (e) => e.path === path || e.items?.some((it) => it.path === path);
  return pages.find(shows) || pages.find((e) => was?.pid && e.pid === was.pid) || pages[0];
}

export const tagOf = (card) =>
  card.template ? { text: `per item · ${card.count ?? 0}`, warn: !card.count } : null;

export const entryFor = (pages, card) =>
  pages.find((p) =>
    card.itemTemplate
      ? p.kind === 'item-template' && p.id === card.id
      : card.synced
        ? p.kind === 'synced' && p.id === card.id
        : card.part
          ? p.kind === 'part' && p.id === card.id
          : card.template
            ? p.template === card.id
            : p.kind === 'page' && p.pid === card.id && !p.items,
  );

export const entryShows = (entry, path) =>
  !!entry &&
  entry.kind !== 'part' &&
  (entry.path === path || !!entry.items?.some((it) => it.path === path));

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

export const menuIds = (nav) =>
  new Set(
    (Array.isArray(nav?.header) ? nav.header : [])
      .flatMap((it) => [it?.id, ...(Array.isArray(it?.children) ? it.children : []).map((c) => c?.id)])
      .filter((id) => typeof id === 'string'),
  );

export function linkPage(nav, pid, id, parentId = '') {
  const next = copy(nav);
  if (findItem(next.header, pid)) return next;
  if (parentId) {
    const parent = next.header.find((it) => it?.id === parentId && !it.items);
    if (parent) {
      (parent.children ||= []).push({ id, page: pid });
      return next;
    }
  }
  next.header.push({ id, page: pid });
  return next;
}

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
