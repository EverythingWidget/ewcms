/**
 * Content files, by kind: each kind has its own folder under content/, so a name never means
 * two things (a page called "site" and the site settings can coexist). Pages, sources, synced
 * sections, templates and the shared files (site, header, footer, animations, routes, images):
 * docs/content.md. Paths are relative to the language folder (content/en/), the shared files'
 * to the content root (content/), and are also the keys the editor uses (data-edit).
 */
import { isObject } from './is.js';
import { warnOnce } from './warn.js';
import { ROUTES, tableOf } from './route-table.js';
export { ROUTES };
export const FOLDERS = ['pages', 'sources', 'synced'];

/**
 * The content folder from the site's root ("content/en", ewcms.config.mjs), for the paths in
 * messages. src/cli/content.mjs sets it when it loads a site (to the folder of the language it
 * loads: "content/nl" while the build renders the Dutch pages), the editor from its config.
 */
export let CONTENT_DIR = 'content/en';
export const setContentDir = (dir) => {
  if (dir) CONTENT_DIR = String(dir).replace(/\/+$/, '');
};
/**
 * Item templates (the List's config.template "tpl-…"): site-wide, for every language, so they sit
 * next to the language folders: content/templates/t-<id>.json. Their file name in the content
 * files is "templates/t-<id>.json"; on disk it is one folder up from the content folder
 * (templatesDir in src/cli/site-config.mjs).
 */
export const TEMPLATES = 'templates';
export const TEMPLATE_ID = /^tpl-[a-z0-9]{4,12}$/;
export const isTemplateId = (id) => typeof id === 'string' && TEMPLATE_ID.test(id);
/** Presets a template can come from (src/widgets/list/presets.js PRESETS ids). */
export const PRESET_FROM = Object.freeze(['preset:card', 'preset:plain', 'preset:panel', 'preset:row', 'preset:image']);
/** A List's or a template's template: a preset (PRESET_FROM) or a site template id ("tpl-…"). */
export const isTemplateRef = (id) => PRESET_FROM.includes(id) || isTemplateId(id);
export const templateFile = (id) => `${TEMPLATES}/${id}.json`;
const TEMPLATE_FILE = /^templates\/(tpl-[a-z0-9]{4,12})\.json$/;
/** "templates/tpl-ab12.json" -> "tpl-ab12" (null for anything else). */
export const templateIdOf = (file) => TEMPLATE_FILE.exec(file || '')?.[1] ?? null;
/**
 * Synced sections: one section shown on many pages, edited once (content/en/synced/sy-<id>.json,
 * in the language folder: its text is content). The file is an item template's shape:
 *   { version, kind: "synced", name, sections: [ one section ] }
 * A page's section list holds only a reference to it: { id, synced: "sy-…", enabled? } (its own
 * section id, so anchors and selection on that page stay; enabled false: hidden on that page).
 */
export const SYNCED = 'synced';
export const SYNCED_ID = /^sy-[a-z0-9]{4,12}$/;
export const isSyncedId = (id) => typeof id === 'string' && SYNCED_ID.test(id);
export const syncedFile = (id) => `${SYNCED}/${id}.json`;
const SYNCED_FILE = /^synced\/(sy-[a-z0-9]{4,12})\.json$/;
/** "synced/sy-ab12.json" -> "sy-ab12" (null for anything else). */
export const syncedIdOf = (file) => SYNCED_FILE.exec(file || '')?.[1] ?? null;
/** Is a page's section a reference to a synced section ({ id, synced, enabled? })? */
export const isSyncedRef = (s) => isObject(s) && s.synced !== undefined;

/**
 * The one place a page's synced references become sections: each reference is the synced
 * section under the reference's own id, with `synced` (its id: the render shows it locked in the
 * editor) and the reference's `enabled` (hidden on this page only). A reference to a missing one
 * stays in its place (the editor's section indexes are the file's) as an empty section marked
 * `missing`, which nothing renders, with a warning naming `where` (the page's file).
 */
export function resolveSynced(sections, synced, where = 'a page') {
  if (!Array.isArray(sections) || !sections.some(isSyncedRef)) return sections;
  return sections.map((s) => {
    if (!isSyncedRef(s)) return s;
    const own = synced?.[s.synced]?.sections?.[0];
    if (!isObject(own)) {
      warnOnce(`${where}: synced section "${s.synced}" is missing; left out`, 'synced');
      return { id: s.id, synced: s.synced, missing: true, widgets: [] };
    }
    const { enabled: _e, ...rest } = own; // eslint-disable-line no-unused-vars
    return { ...rest, id: s.id, synced: s.synced, ...(s.enabled === false ? { enabled: false } : {}) };
  });
}

/**
 * The content root from the site's root ("content"): the language folder's parent, where the
 * templates and the shared files (ROOT_FILES) sit.
 */
export const contentRoot = () =>
  CONTENT_DIR.includes('/') ? CONTENT_DIR.replace(/\/[^/]+$/, '') : '.';

/** A content file's path from the site's root, for messages: "content/en/pages/pag-boha.json". */
export const contentPath = (file) =>
  isRootFile(file) || templateIdOf(file)
    ? `${contentRoot()}/${file}`
    : `${CONTENT_DIR}/${langFileName(file)}`;
/**
 * The shape version of every content file: its first key, "version": 1. A file whose top level
 * is a list or a map keeps it under one key next to it: a source's "items", images.json "images".
 */
export const VERSION = 1;

/** A source file's list (its "items"); anything else as it is, for the warnings. */
export const itemsOf = (data) => (isObject(data) && 'items' in data ? data.items : data);

/**
 * A shared file at the content root: "site" -> "site.json". Shared files hold structure only,
 * never text: the texts are each language's (LANG_FILES).
 */
const rootFile = (id) => `${id}.json`;

export const SITE = rootFile('site');
/** The Header part: the menus (shell/header.js), structure only: its items' ids and targets. */
export const HEADER = rootFile('header');
export const ANIMATIONS = rootFile('animations');
export const IMAGES = rootFile('images');
/**
 * The theme's values (Theme area: Color, Typography, Layout): color.brand, color.themeColor,
 * color.scheme, typography, layout. Optional: left out, the theme's tokens.scss defaults apply.
 */
export const THEME = rootFile('theme');

/**
 * A language folder's own file named like a shared one (content/en/site.json): in the content
 * files "lang/site.json", so it never shares a name with content/site.json. langFileName gives
 * its name in the folder.
 */
const langFile = (name) => `lang/${name}`;
export const langFileName = (file) => String(file).replace(/^lang\//, '');
/** A language folder file's name ("site.json") as a content file ("lang/site.json"). */
export const langFileKey = (name) =>
  ['site.json', 'header.json', 'routes.json'].includes(name) ? `lang/${name}` : name;

export const STRINGS = 'strings.json';
/**
 * The footer: a site part, rendered under every page, outside the view (shell/footer.js). Like a
 * page, each language folder holds its own whole one (content/en/footer.json).
 */
export const FOOTER = 'footer.json';
/**
 * The language's site texts (content/en/site.json): SITE_TEXT_KEYS only; the rest of site.json
 * is shared.
 */
export const LANG_SITE = langFile('site.json');
/**
 * The language's menu texts (content/en/header.json): { labels: { "<item id>": "About us",
 * "<item id>.all": "All work" }, cta: { label } }.
 */
export const LANG_HEADER = langFile('header.json');
/** The language's own slugs (content/en/routes.json): { slugs: { "<page id>": "about-us" } }. */
export const LANG_ROUTES = langFile('routes.json');

/**
 * Content files at the top of the language folder (content/en/): UI text, the footer, the site
 * and menu texts, the slugs.
 */
export const LANG_FILES = [STRINGS, FOOTER, LANG_SITE, LANG_HEADER, LANG_ROUTES];

/** site.json's text keys: in the language's site.json, never in the shared one. */
export const SITE_TEXT_KEYS = Object.freeze([
  'name',
  'title',
  'titleTemplate',
  'description',
  'jobTitle',
  'cookieBannerText',
]);
/** The file a site.json key is stored in: a text key the language's, else the shared one. */
export const siteFileOf = (key) =>
  SITE_TEXT_KEYS.includes(String(key).split('/')[0]) ? LANG_SITE : SITE;

/** The shared files at the content root (content/site.json, ...), next to templates/. */
export const ROOT_FILES = [SITE, THEME, HEADER, ANIMATIONS, IMAGES, ROUTES];
/** Is `file` one of them? */
export const isRootFile = (file) => ROOT_FILES.includes(file);

export const pageFileOf = (pid) => `pages/${pid}.json`;
/**
 * The file of page `id` ("home", "people/[person]") in `at` (content files or render content):
 * its route's page id's, else the page's own id (content made by hand), else the id itself.
 */
export const pageFile = (id, at) =>
  pageFileOf(tableOf(at).pidOf.get(id) ?? at?.pages?.[id]?.id ?? id);
export const sourceFile = (id) => `sources/${id}.json`;
export const schemaFile = (id) => `sources/${id}.schema.json`;

/**
 * Documents: the files of sections and widgets. The file decides which: "page" (a page file,
 * { version, kind: "page", id, sections, meta, backdrop, ... }) or "footer" (content/<lang>/footer.json,
 * that language's footer under every page: { version, sections } and nothing else, no "kind").
 */
export const docKindOf = (file) =>
  pidOfFile(file) ? 'page' : file === FOOTER ? 'footer' : syncedIdOf(file) ? 'synced' : null;

/** The document a file holds in the render content (a page's, or the footer), else undefined. */
export const docOf = (content, file) =>
  docKindOf(file) === 'footer'
    ? content.footer
    : docKindOf(file) === 'synced'
      ? content.synced?.[syncedIdOf(file)]
      : content.pages?.[pageIdOf(file, content)];

/** "pages/pag-k3x9.json" -> "pag-k3x9" (null for anything else). */
export const pidOfFile = (file) => PAGE_FILE.exec(file || '')?.[1] ?? null;
/** A page file's page id in `at` (pageFile backwards): its route's key, null without one. */
export function pageIdOf(file, at) {
  const pid = pidOfFile(file);
  if (!pid) return null;
  const pages = isObject(at?.pages) ? at.pages : {};
  return tableOf(at).keyOf.get(pid) ?? Object.keys(pages).find((k) => pages[k]?.id === pid) ?? null;
}
/** A URL segment and file name: lowercase letters, digits and dashes ("noor-vermeer"). */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isSlug = (s) => SLUG.test(String(s ?? ''));

/**
 * Top-level names that are not pages (pages/<name>/ can't be one): home and 404 (their files
 * are the "/" and "/404/" routes), the editor, Vite's assets, the images, the sandbox.
 */
export const RESERVED = ['home', '404', 'edit', 'assets', 'media', 'sandbox'];
/** Is `name` a name no page can have under page `parent` ('' the top)? */
export const isReserved = (parent, name) => !parent && RESERVED.includes(name);

/**
 * URL params: a slug part "[name]" ("people/[person]", path "/people/[person]/") makes the page
 * a template, one page per item, the item's slug in that part of the URL. A param's name: a-z
 * first, then a-z, 0-9, -.
 */
const PARAM_NAME = '[a-z][a-z0-9-]*';
const PARAM = new RegExp(`^\\[(${PARAM_NAME})\\]$`);
/** "[person]" -> "person"; null for any other id part. */
export const paramOf = (segment) => PARAM.exec(segment ?? '')?.[1] ?? null;
export const isParam = (segment) => paramOf(segment) !== null;
/** Is page `id` a template (its last part a [param]: "people/[person]")? */
export const isTemplate = (id) =>
  isParam(
    String(id ?? '')
      .split('/')
      .at(-1),
  );
/** The params of page `id`, outermost first: "people/[person]/[year]" -> ["person", "year"]. */
export const paramsOf = (id) =>
  String(id ?? '')
    .split('/')
    .map(paramOf)
    .filter(Boolean);
/** Is `s` a valid param name ("person")? */
export const isParamName = (s) => new RegExp(`^${PARAM_NAME}$`).test(String(s ?? ''));

/**
 * A page's path: "about" -> "/about/", "home" -> "/"; a template's is its pattern:
 * "people/[person]" -> "/people/[person]/" (the redirects' patterns read the same).
 */
export const pathOfId = (id) => (id === 'home' || id === '' ? '/' : `/${id}/`);
/** Every "[name]" in a path or pattern, its name in group 1. */
export const PATH_PARAMS = new RegExp(`\\[(${PARAM_NAME})\\]`, 'g');
/** Is path `p` a pattern ("/people/[person]/"), not one page's path? */
export const isPattern = (p) => new RegExp(`\\[${PARAM_NAME}\\]`).test(String(p ?? ''));

/** A typed slug tidied: spaces trimmed, no slash at either end ("/people/anna/" -> "people/anna"). */
export const cleanSlug = (s) => String(s ?? '').trim().replace(/^\/+|\/+$/g, '');

/**
 * What is wrong with page slug `slug` ('' when nothing): its parts are a-z, 0-9 and dashes or a
 * [param]; no [param] first, none twice, only [param] parts after one; not a reserved name
 * first; no other page's slug (`taken`: the slugs in use, the page's own left out), nor a
 * second [param] page at the same place.
 */
export function slugProblem(slug, taken = []) {
  if (!slug) return 'Type a slug';
  const parts = slug.split('/');
  const bad = parts.find((p) => !isSlug(p) && !isParam(p));
  if (bad !== undefined)
    return /^\[.*\]$/.test(bad)
      ? `${bad}: a param's name is a-z first, then a-z, 0-9 and dashes`
      : 'Use a-z, 0-9 and dashes, a / between parts, [name] for a param';
  if (isParam(parts[0])) return 'No [param] first: put a part before it (people/[person])';
  if (isReserved('', parts[0])) return `"${parts[0]}" is reserved`;
  const params = paramsOf(slug);
  if (new Set(params).size < params.length) return 'A param name only once';
  if (parts.some((p, i) => !isParam(p) && parts.slice(0, i).some(isParam)))
    return 'Only [param] parts after a [param]';
  if (taken.includes(slug)) return `${pathOfId(slug)} is taken`;
  const up = parentId(slug);
  const twin = isTemplate(slug) && taken.find((t) => isTemplate(t) && parentId(t) === up);
  if (twin) return `${pathOfId(twin)} is the same URL`;
  return '';
}

/**
 * A language's own slug for the page at route key `key` (`own`: its routes.json "slugs" value),
 * tidied; null when it has none or none that counts (home, 404 and [param] pages keep theirs; a
 * slug that isn't a-z, 0-9, dashes and "/" between parts is left out: routes.js warns).
 */
export function ownSlugOf(own, key) {
  if (key === 'home' || key === '404' || isTemplate(key)) return null;
  return slugValue(own);
}

/** A routes.json "slugs" value tidied; null when it is no slug (a-z, 0-9, dashes, "/" between parts). */
export function slugValue(own) {
  if (typeof own !== 'string') return null;
  const slug = cleanSlug(own);
  return slug && slug.split('/').every(isSlug) ? slug : null;
}

/**
 * Page `pid`'s slug in the language of `files` (the editor's: the default language's): its own
 * (lang/routes.json "slugs"), else routes.json's. The one place the editor reads a page's slug
 * to show or change it. null when it has no route.
 */
export function slugOfPage(files, pid) {
  const key = tableOf(files).keyOf.get(pid);
  if (key === undefined) return null;
  return ownSlugOf(files?.[LANG_ROUTES]?.slugs?.[pid], key) ?? key;
}

/** "photography/people" -> "photography", "about" -> "" (the top). */
export const parentId = (id) => (id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '');

const NAME = '[a-z0-9][a-z0-9_-]*';
const SOURCE = new RegExp(`^sources/(${NAME})\\.json$`, 'i');
const SCHEMA = new RegExp(`^sources/(${NAME})\\.schema\\.json$`, 'i');
const PAGE_FILE = /^pages\/(pag-[a-z0-9]{4,12})\.json$/;
const CONTENT_FILE = new RegExp(
  `^(?:strings|sources/${NAME}|sources/${NAME}\\.schema|synced/sy-[a-z0-9]{4,12}|pages/pag-[a-z0-9]{4,12})\\.json$`,
  'i',
);

/** "sources/people.json" -> "people" (null for anything else, schema files too). */
export const sourceIdOf = (file) => SOURCE.exec(file || '')?.[1] ?? null;
/** The ids of the sources among `files` (a { file: data } map, e.g. the store's), sorted. */
export const sourceIds = (files) => Object.keys(files).map(sourceIdOf).filter(Boolean).sort();

/** "sources/people.schema.json" -> "people" (null for anything else). */
export const schemaIdOf = (file) => SCHEMA.exec(file || '')?.[1] ?? null;

/**
 * Editable content file name: sources/<name>.json and its sources/<name>.schema.json,
 * strings.json, synced/sy-<id>.json, the shared files (ROOT_FILES), the templates, and the page
 * files pages/pag-<id>.json. Nothing else.
 */
export const isContentFile = (file) =>
  CONTENT_FILE.test(file || '') ||
  LANG_FILES.includes(file) ||
  isRootFile(file) ||
  !!templateIdOf(file);

/**
 * A shared file's text keys found (they are ignored): one warning per shared file, the same for
 * every language (warnOnce), naming each language's own file.
 */
function strayText(file, keys) {
  if (keys.length)
    warnOnce(
      `${contentPath(file)}: ${keys.map((k) => `"${k}"`).join(', ')}: text goes in each language's own ${langFileName(file === SITE ? LANG_SITE : LANG_HEADER)} (${contentRoot()}/<lang>/${langFileName(file === SITE ? LANG_SITE : LANG_HEADER)}); ignored`,
      'languages',
    );
}

/**
 * The site settings of a language: the shared site.json without its text keys, and the
 * language's texts (its site.json: SITE_TEXT_KEYS). undefined when there is neither.
 */
export function siteOf(files) {
  const shared = files[SITE];
  const own = files[LANG_SITE];
  if (!isObject(shared) && !isObject(own)) return undefined;
  const out = { ...(isObject(shared) ? shared : {}) };
  strayText(
    SITE,
    SITE_TEXT_KEYS.filter((k) => out[k] !== undefined),
  );
  for (const k of SITE_TEXT_KEYS) delete out[k];
  if (isObject(own)) for (const k of SITE_TEXT_KEYS) if (own[k] !== undefined) out[k] = own[k];
  return out;
}

/**
 * The menu of a language: the shared header.json (its structure: items by id) with the
 * language's labels (its header.json "labels" by item id, "<id>.all" for a dropdown's top
 * link) and its CTA label. A label in the shared file is ignored.
 */
export function headerOf(files) {
  const shared = isObject(files[HEADER]) ? files[HEADER] : {};
  const own = isObject(files[LANG_HEADER]) ? files[LANG_HEADER] : {};
  const labels = isObject(own.labels) ? own.labels : {};
  const stray = new Set();
  const item = (it) => {
    if (!isObject(it)) return it;
    const { label, all, ...rest } = it;
    if (label !== undefined) stray.add('label');
    if (all !== undefined) stray.add('all');
    const id = typeof rest.id === 'string' ? rest.id : null;
    return {
      ...rest,
      ...(id && typeof labels[id] === 'string' ? { label: labels[id] } : {}),
      ...(id && typeof labels[`${id}.all`] === 'string' ? { all: labels[`${id}.all`] } : {}),
      ...(Array.isArray(rest.children) ? { children: rest.children.map(item) } : {}),
    };
  };
  const out = { ...shared };
  if (Array.isArray(shared.header)) out.header = shared.header.map(item);
  if (isObject(shared.cta)) {
    const { label, ...cta } = shared.cta;
    if (label !== undefined) stray.add('cta.label');
    const ownLabel = isObject(own.cta) ? own.cta.label : undefined;
    out.cta = { ...cta, ...(typeof ownLabel === 'string' ? { label: ownLabel } : {}) };
  }
  strayText(HEADER, [...stray]);
  return out;
}

/**
 * Render context from content files keyed by path ({ "pages/pag-boha.json": data, ... }).
 * pages is keyed by route key ({ home, people, "people/[person]", ... }: routes.json's routes
 * whose page file is there), sources and schemas
 * by source id. Sources that are not arrays stay as-is in `sources` (grids warn and render
 * empty).
 */
export function contentFromFiles(files) {
  const byId = (idOf, of = (d) => d) =>
    Object.fromEntries(
      Object.entries(files)
        .map(([f, data]) => [idOf(f), of(data)])
        .filter(([id]) => id),
    );
  const sources = byId(sourceIdOf, itemsOf);
  const synced = byId(syncedIdOf);
  // a page's synced references, resolved (the one place: resolveSynced)
  const withSynced = (file) => (d) =>
    isObject(d) && Array.isArray(d.sections) && d.sections.some(isSyncedRef)
      ? { ...d, sections: resolveSynced(d.sections, synced, file) }
      : d;
  const slugs = files[LANG_ROUTES]?.slugs;
  return {
    site: siteOf(files),
    // the theme's values (content/theme.json; {} without: the theme's own defaults)
    theme: files[THEME] || {},
    header: headerOf(files),
    // the language's own slugs by page id (content/<lang>/routes.json; routes.js buildRoutes)
    ...(isObject(slugs) ? { slugs } : {}),
    pages: Object.fromEntries(
      tableOf(files)
        .pages.filter((r) => files[pageFileOf(r.pid)] !== undefined)
        .map((r) => [r.key, withSynced(pageFileOf(r.pid))(files[pageFileOf(r.pid)])]),
    ),
    routing: files[ROUTES],
    // the synced sections by id (content/en/synced/sy-*.json)
    synced,
    sources,
    schemas: byId(schemaIdOf),
    // the site's item templates by id (content/templates/tpl-*.json): the List's config.template
    templates: byId(templateIdOf),
    animations: files[ANIMATIONS] || {},
    // { path or key: { alt, and for R2 images width, height, srcset, color, lqip } }
    images: files[IMAGES]?.images || {},
    redirects: tableOf(files).redirects,
    footer: files[FOOTER] || { sections: [] },
    // UI text of the templates (the menu): { nav: {...} }
    strings: files[STRINGS] || {},
  };
}
