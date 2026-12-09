/**
 * Content files, by kind. Each kind has its own folder under content/, so a name
 * never means two things (a page called "site" and the site settings can coexist):
 *
 *   content/en/pages/pag-<id>.json  one file per page, by its id; its URL is in content/routes.json
 *                               (src/render/route-table.js)
 *   content/en/sources/<id>.json   lists that grids pull from; the top level is a JSON array
 *   content/en/sources/<id>.schema.json  the properties of that list's items (src/render/schemas.js)
 *   content/<id>.json              shared by every language, next to the language folders (like
 *                               templates/): site.json, header.json (the menus), footer.json
 *                               (the footer: sections like a page's, no "kind"),
 *                               animations.json, routes.json (the URLs and redirects) and images.json:
 *                               every image's alt text (media/ paths and R2 keys) plus the
 *                               sizes of images uploaded to R2; written by the editor's Media
 *                               window and the upload (not by Save), committed by Publish
 *   content/en/strings.json        UI text of that language
 *   content/en/synced/sy-<id>.json  a synced section: one section shown on many pages (a page
 *                               holds only a reference to it, resolveSynced below)
 *
 * Paths are relative to the language folder (content/en/), the shared files' to the content
 * root (content/), and are also the keys the editor uses (data-edit="pages/pag-boha.json#/hero/title",
 * "header.json#/header/0/label"). A content/en/settings/ folder is from before: an error.
 */
import { isObject } from './is.js';
import { warnOnce } from './warn.js';
import { ROUTES, tableOf } from './route-table.js';
export { ROUTES };
export const FOLDERS = ['pages', 'sources', 'synced'];

/**
 * The content folder from the site's root ("content/en", ewcms.config.mjs), for the paths in
 * messages. src/cli/content.mjs sets it when it loads a site, the editor from its config.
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
  isRootFile(file) || templateIdOf(file) ? `${contentRoot()}/${file}` : `${CONTENT_DIR}/${file}`;
/**
 * The shape version of every content file: its first key, "version": 1. A file whose top level
 * is a list or a map keeps it under one key next to it: a source's "items", images.json "images".
 */
export const VERSION = 1;

/** A source file's list (its "items"); anything else as it is, for the warnings. */
export const itemsOf = (data) => (isObject(data) && 'items' in data ? data.items : data);

/** Content files at the top of the language folder (content/en/strings.json: UI text). */
export const LANG_FILES = ['strings.json'];

/** A shared (every language's) file at the content root: "site" -> "site.json". */
const rootFile = (id) => `${id}.json`;

export const SITE = rootFile('site');
/** The Header part: the menus (shell/header.js). */
export const HEADER = rootFile('header');
export const ANIMATIONS = rootFile('animations');
export const IMAGES = rootFile('images');
/**
 * The footer: a site part, rendered under every page, outside the view (shell/footer.js).
 */
export const FOOTER = rootFile('footer');
/**
 * The theme's values (Theme area: Color, Typography, Layout): color.brand, color.themeColor,
 * color.scheme, typography, layout. Optional: left out, the theme's tokens.scss defaults apply.
 */
export const THEME = rootFile('theme');
export const STRINGS = 'strings.json';

/** The shared files at the content root (content/site.json, ...), next to templates/. */
export const ROOT_FILES = [SITE, THEME, HEADER, FOOTER, ANIMATIONS, IMAGES, ROUTES];
/** Is `file` one of them? */
export const isRootFile = (file) => ROOT_FILES.includes(file);

/** "pag-k3x9" -> "pages/pag-k3x9.json". */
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
 * { version, kind: "page", id, sections, meta, backdrop, ... }) or "footer" (content/footer.json,
 * the site shell's footer under every page: { version, sections } and nothing else, no "kind").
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
/** Is an id part a param's ("[person]")? */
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
/** A new template's id part: param "person" -> "[person]". */
export const paramFolder = (name) => `[${name}]`;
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
  CONTENT_FILE.test(file || '') || isRootFile(file) || !!templateIdOf(file);

/** Name without the kind folder, for compact labels: "pages/pag-k3x9.json" -> "pag-k3x9.json". */
export const baseName = (file) => String(file || '').replace(/^(pages|sources)\//, '');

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
  return {
    site: files[SITE],
    // the theme's values (content/theme.json; {} without: the theme's own defaults)
    theme: files[THEME] || {},
    header: files[HEADER] || {},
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
