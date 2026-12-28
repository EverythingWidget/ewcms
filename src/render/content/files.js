import { isObject } from '../is.js';
import { headerLookOf } from '../theme/header-look.js';
import { warnOnce } from '../warn.js';
import { ROUTES, tableOf } from './route-table.js';
export { ROUTES };
export const FOLDERS = ['pages', 'sources', 'synced'];

export let CONTENT_DIR = 'content/en';
export const setContentDir = (dir) => {
  if (dir) CONTENT_DIR = String(dir).replace(/\/+$/, '');
};
export const TEMPLATES = 'templates';
const TEMPLATE_ID = /^tpl-[a-z0-9]{4,12}$/;
export const isTemplateId = (id) => typeof id === 'string' && TEMPLATE_ID.test(id);
export const PRESET_FROM = Object.freeze([
  'preset:card',
  'preset:plain',
  'preset:panel',
  'preset:row',
  'preset:image',
]);
export const isTemplateRef = (id) => PRESET_FROM.includes(id) || isTemplateId(id);
export const templateFile = (id) => `${TEMPLATES}/${id}.json`;
const TEMPLATE_FILE = /^templates\/(tpl-[a-z0-9]{4,12})\.json$/;
export const templateIdOf = (file) => TEMPLATE_FILE.exec(file || '')?.[1] ?? null;
const SYNCED = 'synced';
const SYNCED_ID = /^sy-[a-z0-9]{4,12}$/;
export const isSyncedId = (id) => typeof id === 'string' && SYNCED_ID.test(id);
export const syncedFile = (id) => `${SYNCED}/${id}.json`;
const SYNCED_FILE = /^synced\/(sy-[a-z0-9]{4,12})\.json$/;
export const syncedIdOf = (file) => SYNCED_FILE.exec(file || '')?.[1] ?? null;
export const isSyncedRef = (s) => isObject(s) && s.synced !== undefined;
export const isFromRef = (s) => isObject(s) && s.from !== undefined;

function resolveSynced(sections, synced, where = 'a page') {
  if (!Array.isArray(sections) || !sections.some(isSyncedRef)) return sections;
  return sections.map((s) => {
    if (!isSyncedRef(s)) return s;
    const own = synced?.[s.synced]?.sections?.[0];
    if (!isObject(own)) {
      warnOnce(`${where}: synced section "${s.synced}" is missing; left out`, 'synced');
      return { id: s.id, synced: s.synced, missing: true, widgets: [] };
    }
    const { enabled: _e, ...rest } = own; // eslint-disable-line no-unused-vars
    return {
      ...rest,
      id: s.id,
      synced: s.synced,
      ...(s.enabled === false ? { enabled: false } : {}),
    };
  });
}

export const contentRoot = () =>
  CONTENT_DIR.includes('/') ? CONTENT_DIR.replace(/\/[^/]+$/, '') : '.';

export const contentPath = (file) =>
  isRootFile(file) || templateIdOf(file)
    ? `${contentRoot()}/${file}`
    : `${CONTENT_DIR}/${langFileName(file)}`;
export const VERSION = 1;

export const itemsOf = (data) => (isObject(data) && 'items' in data ? data.items : data);

const rootFile = (id) => `${id}.json`;

export const SITE = rootFile('site');
export const HEADER = rootFile('header');
export const ANIMATIONS = rootFile('animations');
export const IMAGES = rootFile('images');
export const FILES = rootFile('files');
export const THEME = rootFile('theme');
export const CUSTOM_CSS = 'theme/custom.css';

const langFile = (name) => `lang/${name}`;
export const langFileName = (file) => String(file).replace(/^lang\//, '');
export const langFileKey = (name) =>
  ['site.json', 'header.json', 'routes.json'].includes(name) ? `lang/${name}` : name;

export const STRINGS = 'strings.json';
export const FOOTER = 'footer.json';
export const LANG_SITE = langFile('site.json');
export const LANG_HEADER = langFile('header.json');
export const LANG_ROUTES = langFile('routes.json');

export const LANG_FILES = [STRINGS, FOOTER, LANG_SITE, LANG_HEADER, LANG_ROUTES];

export const SITE_TEXT_KEYS = Object.freeze([
  'name',
  'title',
  'titleTemplate',
  'description',
  'jobTitle',
  'cookieBannerText',
]);
export const siteFileOf = (key) =>
  SITE_TEXT_KEYS.includes(String(key).split('/')[0]) ? LANG_SITE : SITE;

export const ROOT_FILES = [SITE, THEME, HEADER, ANIMATIONS, IMAGES, FILES, ROUTES];
export const isRootFile = (file) => ROOT_FILES.includes(file);

export const pageFileOf = (pid) => `pages/${pid}.json`;
export const pageFile = (id, at) =>
  pageFileOf(tableOf(at).pidOf.get(id) ?? at?.pages?.[id]?.id ?? id);
export const sourceFile = (id) => `sources/${id}.json`;
export const schemaFile = (id) => `sources/${id}.schema.json`;

export const docKindOf = (file) =>
  pidOfFile(file) ? 'page' : file === FOOTER ? 'footer' : syncedIdOf(file) ? 'synced' : null;

export const docOf = (content, file) =>
  docKindOf(file) === 'footer'
    ? content.footer
    : docKindOf(file) === 'synced'
      ? content.synced?.[syncedIdOf(file)]
      : content.pages?.[pageIdOf(file, content)];

export const pidOfFile = (file) => PAGE_FILE.exec(file || '')?.[1] ?? null;
export function pageIdOf(file, at) {
  const pid = pidOfFile(file);
  if (!pid) return null;
  const pages = isObject(at?.pages) ? at.pages : {};
  return tableOf(at).keyOf.get(pid) ?? Object.keys(pages).find((k) => pages[k]?.id === pid) ?? null;
}
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isSlug = (s) => SLUG.test(String(s ?? ''));

const RESERVED = ['home', '404', 'edit', 'assets', 'media', 'files', 'sandbox'];
export const isReserved = (parent, name) => !parent && RESERVED.includes(name);

const PARAM_NAME = '[a-z][a-z0-9-]*';
const PARAM = new RegExp(`^\\[(${PARAM_NAME})\\]$`);
export const paramOf = (segment) => PARAM.exec(segment ?? '')?.[1] ?? null;
export const isParam = (segment) => paramOf(segment) !== null;
export const isTemplate = (id) =>
  isParam(
    String(id ?? '')
      .split('/')
      .at(-1),
  );
export const hasParam = (id) => String(id ?? '').split('/').some(isParam);
export const isItemSubPage = (id) => !isTemplate(id) && hasParam(id);
export const paramsOf = (id) =>
  String(id ?? '')
    .split('/')
    .map(paramOf)
    .filter(Boolean);
export const isParamName = (s) => new RegExp(`^${PARAM_NAME}$`).test(String(s ?? ''));

export const pathOfId = (id) => (id === 'home' || id === '' ? '/' : `/${id}/`);
export const PATH_PARAMS = new RegExp(`\\[(${PARAM_NAME})\\]`, 'g');
export const isPattern = (p) => new RegExp(`\\[${PARAM_NAME}\\]`).test(String(p ?? ''));

export const cleanSlug = (s) =>
  String(s ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '');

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
  if (taken.includes(slug)) return `${pathOfId(slug)} is taken`;
  const up = parentId(slug);
  const twin = isTemplate(slug) && taken.find((t) => isTemplate(t) && parentId(t) === up);
  if (twin) return `${pathOfId(twin)} is the same URL`;
  return '';
}

export function ownSlugOf(own, key) {
  if (key === 'home' || key === '404' || hasParam(key)) return null;
  return slugValue(own);
}

export function slugValue(own) {
  if (typeof own !== 'string') return null;
  const slug = cleanSlug(own);
  return slug && slug.split('/').every(isSlug) ? slug : null;
}

export function slugOfPage(files, pid) {
  const key = tableOf(files).keyOf.get(pid);
  if (key === undefined) return null;
  return ownSlugOf(files?.[LANG_ROUTES]?.slugs?.[pid], key) ?? key;
}

export const parentId = (id) => (id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '');

const NAME = '[a-z0-9][a-z0-9_-]*';
const SOURCE = new RegExp(`^sources/(${NAME})\\.json$`, 'i');
const SCHEMA = new RegExp(`^sources/(${NAME})\\.schema\\.json$`, 'i');
const PAGE_FILE = /^pages\/(pag-[a-z0-9]{4,12})\.json$/;
const CONTENT_FILE = new RegExp(
  `^(?:strings|sources/${NAME}|sources/${NAME}\\.schema|synced/sy-[a-z0-9]{4,12}|pages/pag-[a-z0-9]{4,12})\\.json$`,
  'i',
);

export const sourceIdOf = (file) => SOURCE.exec(file || '')?.[1] ?? null;
export const sourceIds = (files) => Object.keys(files).map(sourceIdOf).filter(Boolean).sort();

export const schemaIdOf = (file) => SCHEMA.exec(file || '')?.[1] ?? null;

export const isContentFile = (file) =>
  CONTENT_FILE.test(file || '') ||
  LANG_FILES.includes(file) ||
  isRootFile(file) ||
  !!templateIdOf(file);

function strayText(file, keys) {
  if (keys.length)
    warnOnce(
      `${contentPath(file)}: ${keys.map((k) => `"${k}"`).join(', ')}: text goes in each language's own ${langFileName(file === SITE ? LANG_SITE : LANG_HEADER)} (${contentRoot()}/<lang>/${langFileName(file === SITE ? LANG_SITE : LANG_HEADER)}); ignored`,
      'languages',
    );
}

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

function headerOf(files) {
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
  if (Array.isArray(shared.menu)) out.menu = shared.menu.map(item);
  if (isObject(shared.cta)) {
    const { label, ...cta } = shared.cta;
    if (label !== undefined) stray.add('cta.label');
    const ownLabel = isObject(own.cta) ? own.cta.label : undefined;
    out.cta = { ...cta, ...(typeof ownLabel === 'string' ? { label: ownLabel } : {}) };
  }
  strayText(HEADER, [...stray]);
  return out;
}

export function contentFromFiles(files) {
  const byId = (idOf, of = (d) => d) =>
    Object.fromEntries(
      Object.entries(files)
        .map(([f, data]) => [idOf(f), of(data)])
        .filter(([id]) => id),
    );
  const sources = byId(sourceIdOf, itemsOf);
  const synced = byId(syncedIdOf);
  const withSynced = (file) => (d) =>
    isObject(d) && Array.isArray(d.sections) && d.sections.some(isSyncedRef)
      ? { ...d, sections: resolveSynced(d.sections, synced, file) }
      : d;
  const slugs = files[LANG_ROUTES]?.slugs;
  return {
    site: siteOf(files),
    theme: files[THEME] || {},
    header: headerLookOf(files[THEME], headerOf(files)),
    ...(isObject(slugs) ? { slugs } : {}),
    pages: Object.fromEntries(
      tableOf(files)
        .pages.filter((r) => files[pageFileOf(r.pid)] !== undefined)
        .map((r) => [r.key, withSynced(pageFileOf(r.pid))(files[pageFileOf(r.pid)])]),
    ),
    routing: files[ROUTES],
    synced,
    sources,
    schemas: byId(schemaIdOf),
    templates: byId(templateIdOf),
    animations: files[ANIMATIONS] || {},
    images: files[IMAGES]?.images || {},
    redirects: tableOf(files).redirects,
    footer: files[FOOTER] || { sections: [] },
    strings: files[STRINGS] || {},
  };
}
