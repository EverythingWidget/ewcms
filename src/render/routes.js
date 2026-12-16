/**
 * Every page of the site, derived from content: the prerender writes one static HTML file per
 * route, the client router fetches those same files. Routes come from content/routes.json
 * (route-table.js); the route keys ("home", "people/[person]") name pages, not page ids. The
 * route shapes, [param] pages and their main widget, ownPage redirects, the page's view and its
 * search and share meta: docs/pages-and-urls.md, docs/seo.md.
 */
import {
  LANG_ROUTES,
  cleanSlug,
  contentPath,
  isParam,
  isSlug,
  isTemplate,
  pageFile,
  paramOf,
  parentId,
  pathOfId,
  sourceFile,
} from './files.js';
// (pathOfId and parentId live in files.js, which widgets can import without a cycle: routes.js
// asks the widget registry for a page's title)
export { parentId, pathOfId };
import { coverOf, editRef, esc } from './helpers.js';
import { itemTitle, schemaOf } from './schemas.js';
import { fillTitle, siteBase } from './seo.js';
import { curtainMode } from '../client/anim/curtain.js';
import { onWidgetsOf } from './layout/ids.js';
import { widgetType } from '../widgets/index.js';
import { mainOf, mainProblem, pageSourceOf, refsOf, sourceOf } from './layout/source.js';
import { hasProperty, query, ruleOf, valueOf, ID } from './query.js';

/** Curtain label shown during page transitions. Explicit "" means no text; missing falls back to the title. */
function curtainOf(explicit, title) {
  if (explicit !== undefined && explicit !== null) return String(explicit);
  return String(title || '')
    .split('|')[0]
    .trim();
}

/** Views (style hooks) of pages named after them. */
export const NAMED_VIEWS = {
  home: 'home',
  photography: 'photography',
  'photography/people': 'people',
  'photography/places': 'places',
  projects: 'projects',
  about: 'about',
  404: 'notFound',
};

/**
 * A page's title: the first widget's whose type gives one (its pageTitle(widget): { title }, or
 * null for none; a Text's first title line, widgets/text/index.js), else undefined. A widget
 * that is off, or in a section that is off, gives none (it isn't on the published page).
 */
export const pageTitle = (page) => {
  for (const widget of onWidgetsOf(page)) {
    const found = widgetType(widget?.type)?.pageTitle?.(widget);
    if (found) return found.title;
  }
  return undefined;
};

/** The page ids the menu (header.json "header") links to, in its order (children after their item). */
export function navOrder(nav) {
  const out = [];
  const walk = (list) => {
    for (const item of Array.isArray(list) ? list : []) {
      if (typeof item?.page === 'string') out.push(item.page);
      walk(item?.children);
    }
  };
  walk(nav?.header);
  return out;
}

/** "image-walks" → "Image Walks": a name from a slug. */
export const titleCase = (s) =>
  String(s)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** A [param] page's section label: its folder's page title ("People"), else its source's name. */
export const templateSection = (folderPage, source) =>
  pageTitle(folderPage || {}) || titleCase(source);

/** Page ids in tree order: home first, 404 last, a page before the pages in its folder, templates last. */
const byTree = (a, b) => {
  const rank = (id) => (id === 'home' ? 0 : id === '404' ? 2 : 1);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  const pa = a.split('/').map((s) => (isParam(s) ? '\uffff' : s));
  const pb = b.split('/').map((s) => (isParam(s) ? '\uffff' : s));
  for (let i = 0; i < Math.min(pa.length, pb.length); i++)
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return pa.length - pb.length;
};

/**
 * Every route has its curtain text (curtain, curtainEdit) and its page transition
 * (transition, transitionEdit): where it is stored next to that text. The transition says
 * which curtain plays when navigating to the page: see curtainFor in client/anim/curtain.js.
 *
 * Returns { routes, warnings }: warnings are content problems (a [param] page whose main widget
 * can't decide its pages, items whose value makes no URL part); those get no page.
 *
 * unbuilt (the editor and its preview): a [param] page that builds no pages still gets routes
 * to edit it on, marked `unbuilt` (noindex): with the main widget's rules that can match (a
 * broken one left out); its own param without one, one per page around it at its pattern
 * ("/people/noor/[year]/", its first item); no main widget to go by, one at its pattern
 * ("/people/[person]/", no item).
 *
 * content.prefix: another language's URL prefix ("/en", src/cli/content.mjs loadContent), in
 * front of every path; such a language has no 404 route (the default language's 404.html serves
 * every URL). content.slugs: the language's own slugs by page id (content/<lang>/routes.json,
 * "pag-lyos": "about-us"): that page's path, and the pages of a [param] page under it. Every
 * route carries its `lang` (site.lang).
 */
export function buildRoutes(content, { unbuilt = false } = {}) {
  const { site = {}, pages = {}, sources = {}, header = {}, prefix = '', slugs = {} } = content;
  const warnings = [];
  const siteNoindex = site.robots === 'noindex';
  const lang = site.lang || 'en';
  const slugOf = (id) => {
    const own = slugs[pages[id]?.id];
    if (own === undefined || id === 'home' || id === '404') return id;
    const slug = cleanSlug(own);
    if (slug && slug.split('/').every(isSlug)) return slug;
    warnings.push(
      `${contentPath(LANG_ROUTES)}: "${own}" for ${pages[id]?.id} is not a slug (a-z, 0-9, dashes, / between parts): kept ${id}`,
    );
    return id;
  };
  const pathOf = (id) => prefix + pathOfId(slugOf(id));
  const ids = Object.keys(pages)
    .filter((id) => !(prefix && id === '404'))
    .sort(byTree);
  const exists = new Set(ids);
  const routes = [];
  const memo = new Map();

  const pageCurtain = (id, title) => ({
    curtain: curtainOf(pages[id]?.curtainText, title),
    curtainEdit: editRef(pageFile(id, content), ['curtainText']),
    transition: pages[id]?.transition,
    transitionEdit: editRef(pageFile(id, content), ['transition']),
  });

  for (const id of ids) {
    const page = pages[id] || {};
    const segments = id.split('/');
    if (isTemplate(id)) {
      routes.push(...instancesOf(id).map((at) => itemRoute(id, page, at)));
      continue;
    }
    if (segments.some(isParam)) {
      warnings.push(`${pageFile(id, content)}: a [param] route has only [param] routes under it: no page`);
      continue;
    }
    const meta = page.meta || {};
    const title =
      id === 'home'
        ? meta.title || site.title || site.name || ''
        : fillTitle(site, meta.title || pageTitle(page) || titleCase(segments.at(-1)));
    routes.push({
      path: pathOf(id),
      lang,
      id,
      pid: page.id,
      file: pageFile(id, content),
      page: page.view || NAMED_VIEWS[id] || 'page',
      ...(id === '404' ? { out: '404.html' } : {}),
      title,
      description: meta.description || site.description,
      image: meta.socialImage || undefined,
      canonical: meta.canonical || undefined,
      noindex: siteNoindex || id === '404' || !!meta.noindex,
      ...pageCurtain(id, title),
    });
  }
  // folders without their own page: their first sub page (in the menu's order, else the tree's)
  const order = navOrder(header);
  const rankOf = (pid) => (order.includes(pid) ? order.indexOf(pid) : Infinity);
  for (const r of routes) {
    if (r.template || pages[r.id]?.ownPage !== false) continue;
    const subs = routes
      .filter((s) => !s.template && s.id !== r.id && parentId(s.id) === r.id)
      .sort((a, b) => rankOf(a.pid) - rankOf(b.pid));
    if (!subs.length) {
      warnings.push(`${pageFile(r.id, content)}: "ownPage": false, but it has no sub page to open: kept`);
      continue;
    }
    Object.assign(r, { redirect: subs[0].path, noindex: true });
  }
  return { routes, warnings };

  /**
   * The pages of [param] page `id`, memoized: [{ path, params, items, item, index, slug, count,
   * source, parent, parentName, name }], for every page of the folder around it (one, or a
   * [param] page's pages): see the top of this file.
   */
  function instancesOf(id) {
    if (memo.has(id)) return memo.get(id);
    memo.set(id, []); // a loop can't recurse
    const out = [];
    const up = parentId(id);
    const file = pageFile(id, content);
    if (!up) {
      warnings.push(`${file}: no [param] route at the root: no pages`);
      return out;
    }
    const problem = mainProblem(content, id);
    if (problem) warnings.push(`${file}: ${problem.message}`);
    const outer = isTemplate(up)
      ? instancesOf(up)
      : [{ path: pathOf(up), params: {}, items: {} }];
    const s = sourceOf(mainOf(pages[id]));
    const from = pageSourceOf(content, id);
    const list = sources[from];
    const param = paramOf(id.split('/').at(-1));
    // in the editor: somewhere to edit it, even without an item
    const pattern = () => {
      if (!out.length)
        out.push({
          path: pathOf(id),
          params: {},
          items: {},
          item: null,
          ...(from ? { source: from } : {}),
          unbuilt: true,
        });
      memo.set(id, out);
      return out;
    };
    if (
      problem &&
      (!unbuilt || problem.kind === 'none' || problem.kind === 'mode' || problem.kind === 'source')
    )
      return unbuilt ? pattern() : (memo.set(id, out), out);
    const schema = schemaOf(content, from);
    // unbuilt: the rules that can match (a param without one doesn't filter)
    const where = problem
      ? { ...s.where, rules: s.where.rules.filter((r) => hasProperty(schema, r.property)) }
      : s.where;
    const property = ruleOf(where, param)?.property;
    for (const at of outer) {
      // the items of the page around it (its params), then one page per value of this param
      const mine = query(list, where, at.params, { schema, refs: refsOf(at) });
      if (!property) {
        // unbuilt, its own param matching nothing: one page to edit it on, at its pattern
        // under the page around it ("/people/noor/[year]/"), its first item shown
        const item = mine[0] ?? null;
        out.push({
          name: `[${param}]`,
          path: `${at.path}[${param}]/`,
          params: { ...at.params },
          items: { ...at.items },
          item,
          index: item ? list.indexOf(item) : -1,
          count: mine.length,
          members: [],
          source: from,
          parent: at.path,
          parentName: at.name,
          unbuilt: true,
        });
        continue;
      }
      const groups = new Map();
      for (const item of mine) {
        const slug = valueOf(item, property);
        const index = list.indexOf(item);
        const label = `sources/${from}.json item ${index + 1}`;
        if (!slug) {
          const name = itemTitle(item, schema);
          if (property !== ID)
            warnings.push(`${label}: no "${property}" for ${pathOfId(id)}: no page`);
          else warnings.push(`${label}${name ? ` (${name})` : ''} has no id: no page`);
          continue;
        }
        if (!isSlug(slug)) {
          warnings.push(`${label}: "${slug}" is not a valid URL part: no page`);
          continue;
        }
        // by id, one item per page: a second with the same id is a mistake
        if (property === ID && groups.has(slug))
          warnings.push(`${label}: duplicate id "${slug}": its page shows the first`);
        if (!groups.has(slug)) groups.set(slug, []);
        groups.get(slug).push(item);
      }
      for (const [slug, matched] of groups) {
        if (exists.has(`${up}/${slug}`)) continue; // a fixed page wins over the [param] page
        const item = matched[0];
        out.push({
          // by its id: the item's name; by another property: its value ("2018")
          name: (property === ID ? itemTitle(item, schema) : String(item[property])) ?? slug,
          path: `${at.path}${slug}/`,
          params: { ...at.params, [param]: slug },
          items: { ...at.items, [param]: item },
          item,
          index: list.indexOf(item),
          slug,
          count: matched.length,
          members: matched.map((it) => it?.id).filter(Boolean),
          source: from,
          parent: at.path,
          parentName: at.name,
          ...(problem || at.unbuilt ? { unbuilt: true } : {}),
        });
      }
    }
    if (unbuilt && !out.length) return pattern();
    memo.set(id, out);
    return out;
  }

  function itemRoute(id, tpl, at) {
    const file = pageFile(id, content);
    const { source } = at;
    const meta = tpl.meta || {}; // defaults of its item pages
    // its section: the page around it ("People"), or in a template the item around it
    const section = at.parentName ?? templateSection(pages[parentId(id)], source);
    const { index, slug, count } = at;
    const item = at.item || {}; // unbuilt at its pattern: no item
    const name = at.name ?? id.split('/').at(-1);
    const title = fillTitle(site, `${name} | ${section}`);
    return {
      ...(at.unbuilt ? { unbuilt: true } : {}),
      path: at.path,
      lang,
      id,
      pid: tpl.id,
      page: tpl.view || 'album',
      template: file,
      source,
      kind: source,
      slug,
      count,
      members: at.members,
      params: at.params,
      items: at.items,
      name,
      parent: at.parent,
      section,
      album: at.item,
      index,
      title,
      description: item.body || meta.description || site.description,
      image: coverOf(item) || meta.socialImage || undefined,
      // Placeholder items (stock images) are not for search engines: noindex, no sitemap.
      noindex: siteNoindex || !!meta.noindex || !!item.placeholder || !!at.unbuilt,
      curtain: curtainOf(item.curtainText, title),
      curtainEdit: at.item ? editRef(sourceFile(source), ['items', index, 'curtainText']) : '',
      // one curtain choice for every item page: its template's
      transition: tpl.transition,
      transitionEdit: editRef(file, ['transition']),
    };
  }
}

/**
 * Paths that two routes end up at (a default-language slug "en" and the English home, two
 * slugs alike): messages, one per path. The build stops on them, it never writes one over the
 * other.
 */
export function samePathProblems(routes) {
  const at = new Map();
  for (const r of routes) {
    if (!at.has(r.path)) at.set(r.path, []);
    at.get(r.path).push(r);
  }
  return [...at]
    .filter(([, list]) => list.length > 1)
    .map(
      ([path, list]) =>
        `${path} is the URL of ${list.map((r) => `${r.template || r.file} (${r.lang})`).join(' and ')}: give one of them another slug`,
    );
}

/**
 * Paths whose first part (after their language's own prefix) is a listed language code
 * (`languages`, the default one first): "/en/extra/" of the default language, or an English
 * slug "nl/x", would be taken for that language's URLs. Messages; none for a one-language site.
 */
export function languagePathProblems(routes, languages = []) {
  if (languages.length < 2) return [];
  const [defaultLang] = languages;
  return routes.flatMap((r) => {
    const own = r.lang && r.lang !== defaultLang ? `/${r.lang}` : '';
    const first = r.path.slice(own.length).split('/')[1];
    return first && languages.includes(first)
      ? [
          `${r.path} (${r.template || r.file}, ${r.lang}): its first part "${first}" is a language code, the start of that language's URLs: give the page another slug`,
        ]
      : [];
  });
}

/** sitemap.xml: every route except the noindex ones (404, placeholder items, meta.noindex). */
export function sitemapXml(routes, siteUrl) {
  const urls = routes
    .filter((r) => !r.noindex)
    .map((r) => `  <url><loc>${esc(siteBase({ url: siteUrl }) + r.path)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Every route of the site (see buildRoutes). */
export const getRoutes = (content, opts) => buildRoutes(content, opts).routes;

/** Pages with their own curtain or none: { "/about/": { mode: 'off' }, ... } for the router. */
export function curtainOverrides(routes) {
  return Object.fromEntries(
    routes.filter((r) => curtainMode(r.transition) !== 'global').map((r) => [r.path, r.transition]),
  );
}
