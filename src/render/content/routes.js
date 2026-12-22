import {
  LANG_ROUTES,
  contentPath,
  ownSlugOf,
  hasParam,
  isParam,
  isSlug,
  isTemplate,
  pageFile,
  paramOf,
  parentId,
  pathOfId,
  sourceFile,
} from './files.js';
export { parentId, pathOfId };
import { coverOf, editRef, esc } from '../helpers.js';
import { itemTitle, schemaOf } from './schemas.js';
import { fillTitle, siteBase } from '../seo.js';
import { plainText } from '../text.js';
import { curtainMode } from '../../client/anim/curtain.js';
import { onWidgetsOf } from '../layout/ids.js';
import { widgetType } from '../../widgets/index.js';
import { mainOf, mainProblem, pageSourceOf, refsOf, sourceOf } from '../layout/source.js';
import { hasProperty, query, ruleOf, valueOf, ID } from './query.js';

function curtainOf(explicit, title) {
  if (explicit !== undefined && explicit !== null) return String(explicit);
  return String(title || '')
    .split('|')[0]
    .trim();
}

function excerptDescription(excerpt) {
  const raw = Array.isArray(excerpt)
    ? plainText(excerpt)
    : typeof excerpt === 'string'
      ? excerpt
      : '';
  return raw.replace(/\s+/g, ' ').trim();
}

export const NAMED_VIEWS = {
  home: 'home',
  photography: 'photography',
  'photography/people': 'people',
  'photography/places': 'places',
  projects: 'projects',
  about: 'about',
  404: 'notFound',
};

export const pageTitle = (page) => {
  for (const widget of onWidgetsOf(page)) {
    const found = widgetType(widget?.type)?.pageTitle?.(widget);
    if (found) return found.title;
  }
  return undefined;
};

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

export const titleCase = (s) =>
  String(s)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export const templateSection = (folderPage, source) =>
  pageTitle(folderPage || {}) || titleCase(source);

const byTree = (a, b) => {
  const rank = (id) => (id === 'home' ? 0 : id === '404' ? 2 : 1);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  const pa = a.split('/').map((s) => (isParam(s) ? '\uffff' : s));
  const pb = b.split('/').map((s) => (isParam(s) ? '\uffff' : s));
  for (let i = 0; i < Math.min(pa.length, pb.length); i++)
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return pa.length - pb.length;
};

export function buildRoutes(content, { unbuilt = false } = {}) {
  const { site = {}, pages = {}, sources = {}, header = {}, prefix = '', slugs = {} } = content;
  const warnings = [];
  const siteNoindex = site.robots === 'noindex';
  const lang = site.lang || 'en';
  const slugOf = (id) => {
    const own = slugs[pages[id]?.id];
    if (own === undefined || id === 'home' || id === '404' || hasParam(id)) return id;
    const slug = ownSlugOf(own, id);
    if (slug) return slug;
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
    if (hasParam(id)) {
      routes.push(...instancesOf(id).map((at) => itemRoute(id, page, at)));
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
      ...(page.enabled === false ? { enabled: false } : {}),
      ...pageCurtain(id, title),
    });
  }
  const order = navOrder(header);
  const rankOf = (pid) => (order.includes(pid) ? order.indexOf(pid) : Infinity);
  for (const r of routes) {
    if (r.template || pages[r.id]?.ownPage !== false) continue;
    const subs = routes
      .filter((s) => !s.template && s.id !== r.id && parentId(s.id) === r.id)
      .sort((a, b) => rankOf(a.pid) - rankOf(b.pid));
    if (!subs.length) {
      warnings.push(
        `${pageFile(r.id, content)}: "ownPage": false, but it has no sub page to open: kept`,
      );
      continue;
    }
    Object.assign(r, { redirect: subs[0].path, noindex: true });
  }
  return { routes, warnings };

  function instancesOf(id) {
    if (memo.has(id)) return memo.get(id);
    memo.set(id, []); // a re-entry in a cycle sees no pages, instead of recursing
    const out = [];
    const up = parentId(id);
    const file = pageFile(id, content);
    if (!up) {
      warnings.push(`${file}: no [param] route at the root: no pages`);
      return out;
    }
    if (!isTemplate(id)) {
      const seg = id.split('/').at(-1);
      const page = pages[id] || {};
      const meta = page.meta || {};
      const subName = meta.title || pageTitle(page) || titleCase(seg);
      const from = pageSourceOf(content, up);
      const pattern = () => {
        if (!out.length)
          out.push({
            name: subName,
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
      if (!exists.has(up)) {
        warnings.push(`${file}: no parent page "${pathOfId(up)}" for this sub-page: no pages`);
        return unbuilt ? pattern() : (memo.set(id, out), out);
      }
      const outer = instancesOf(up);
      for (const at of outer) {
        out.push({
          ...at,
          name: subName,
          path: `${at.path}${seg}/`,
          parent: at.path,
          parentName: at.name,
        });
      }
      if (unbuilt && !out.length) return pattern();
      memo.set(id, out);
      return out;
    }
    const problem = mainProblem(content, id);
    if (problem) warnings.push(`${file}: ${problem.message}`);
    const outer = hasParam(up) ? instancesOf(up) : [{ path: pathOf(up), params: {}, items: {} }];
    const s = sourceOf(mainOf(pages[id]));
    const from = pageSourceOf(content, id);
    const list = sources[from];
    const param = paramOf(id.split('/').at(-1));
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
    const where = problem
      ? { ...s.where, rules: s.where.rules.filter((r) => hasProperty(schema, r.property)) }
      : s.where;
    const property = ruleOf(where, param)?.property;
    for (const at of outer) {
      const mine = query(list, where, at.params, { schema, refs: refsOf(at) });
      if (!property) {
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
        if (property === ID && groups.has(slug))
          warnings.push(`${label}: duplicate id "${slug}": its page shows the first`);
        if (!groups.has(slug)) groups.set(slug, []);
        groups.get(slug).push(item);
      }
      for (const [slug, matched] of groups) {
        if (exists.has(`${up}/${slug}`)) continue;
        const item = matched[0];
        out.push({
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
    const isSub = !isTemplate(id);
    const { source } = at;
    const meta = tpl.meta || {};
    const section = at.parentName ?? templateSection(pages[parentId(id)], source);
    const { index, slug, count } = at;
    const item = at.item || {};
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
      description: excerptDescription(item.excerpt) || meta.description || site.description,
      image: isSub
        ? meta.socialImage || coverOf(item) || undefined
        : coverOf(item) || meta.socialImage || undefined,
      noindex: siteNoindex || !!meta.noindex || !!item.placeholder || !!at.unbuilt,
      ...(tpl.enabled === false ? { enabled: false } : {}),
      curtain: curtainOf(isSub ? tpl.curtainText : item.curtainText, title),
      curtainEdit: isSub
        ? editRef(file, ['curtainText'])
        : at.item
          ? editRef(sourceFile(source), ['items', index, 'curtainText'])
          : '',
      transition: tpl.transition,
      transitionEdit: editRef(file, ['transition']),
    };
  }
}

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

export function sitemapXml(routes, siteUrl) {
  const urls = routes
    .filter((r) => !r.noindex && r.enabled !== false)
    .map((r) => `  <url><loc>${esc(siteBase({ url: siteUrl }) + r.path)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export const getRoutes = (content, opts) => buildRoutes(content, opts).routes;

export function curtainOverrides(routes) {
  return Object.fromEntries(
    routes.filter((r) => curtainMode(r.transition) !== 'global').map((r) => [r.path, r.transition]),
  );
}
