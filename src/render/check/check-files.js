import { PAGE_MODES } from '../content/transitions.js';
import { isObject } from '../is.js';
import { checkProblems, unknownKeyProblems, warnings } from './check-helpers.js';
import {
  ROUTES,
  SITE,
  HEADER,
  LANG_HEADER,
  SITE_TEXT_KEYS,
  isParam,
  isItemSubPage,
  isTemplate,
  parentId,
  pathOfId,
  templateIdOf,
  isSlug,
  isReserved,
  pageFileOf,
  pidOfFile,
  sourceIdOf,
  syncedIdOf,
  contentPath,
} from '../content/files.js';
import { checkHeaderRows, HEADER_ROW_KEYS } from '../shell/header-rows.js';
import { CTA_STYLES, HEADER_AREA_KEYS, checkArea, checkMenu } from '../shell/header-menu.js';
import { logoSizeProblems } from '../shell/logo-size.js';
import { checkHeaderLayout, oldHeaderLookKeys } from '../theme/header-look.js';
import { roleColorsProblems } from '../theme/colors.js';
import { BANNER_LOOK } from '../consent.js';
import { SITE_CODE_LOCATIONS, unbalancedProblems } from '../custom-code.js';
import { UNSAFE_HREF, isSafeHref, linkProblem } from '../hrefs.js';
import { isSafeFileName } from '../files.js';
import { defaultsProblems } from '../layout/motion.js';
import { idWant, isId } from '../layout/ids.js';
import { keyOfPath, routeOf, tableOf } from '../content/route-table.js';
import { pageSourceOf } from '../layout/source.js';

const typeOf = (v) =>
  v === null
    ? 'null'
    : Array.isArray(v)
      ? 'an array'
      : typeof v === 'object'
        ? 'an object'
        : `a ${typeof v}`;

function optional(data, kinds) {
  const out = [];
  for (const [key, kind] of Object.entries(kinds)) {
    const v = data[key];
    if (v === undefined) continue;
    const ok =
      kind === 'array' ? Array.isArray(v) : kind === 'object' ? isObject(v) : typeof v === kind;
    if (!ok)
      out.push(
        `"${key}" must be ${kind === 'array' || kind === 'object' ? `an ${kind}` : `a ${kind}`}, not ${typeOf(v)}`,
      );
  }
  return out;
}

const required = (data, keys, kind) =>
  keys
    .filter((k) => (kind === 'object' ? !isObject(data[k]) : typeof data[k] !== kind))
    .map((k) => `"${k}" must be ${kind === 'object' ? 'an object' : `a ${kind}`}`);

const SITE_KINDS = {
  title: 'string',
  titleTemplate: 'string',
  description: 'string',
  favicon: 'string',
  socialImage: 'string',
  lang: 'string',
  languages: 'array',
  entityType: 'string',
  email: 'string',
  jobTitle: 'string',
  country: 'string',
  mediaUrl: 'string',
  robots: 'string',
  social: 'array',
  forms: 'object',
  customCode: 'object',
  cookieBanner: 'boolean',
  cookieBannerText: 'string',
};
const SITE_KEYS = ['name', 'url', ...Object.keys(SITE_KINDS), ...Object.keys(BANNER_LOOK)];
const LANG_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const plainLanguageList = (list) =>
  Array.isArray(list) && list.every((l) => typeof l === 'string' && LANG_CODE.test(l));

const isHttpsUrl = (v) => {
  try {
    return new URL(v).protocol === 'https:' && !/\s/.test(v);
  } catch {
    return false;
  }
};

function straySiteText(d) {
  const keys = SITE_TEXT_KEYS.filter((k) => d[k] !== undefined);
  if (keys.length)
    checkProblems.push(
      `${keys.map((k) => `"${k}"`).join(', ')}: text goes in each language's own site.json (content/<lang>/site.json)`,
    );
}

function checkSite(d) {
  const siteKinds = { ...SITE_KINDS };
  delete siteKinds.languages;
  straySiteText(d);
  return [
    ...unknownKeyProblems(d, SITE_KEYS, 'site.json key'),
    ...required(d, ['url'], 'string'),
    ...optional(d, { name: 'string' }),
    ...optional(d, siteKinds),
    ...(d.languages !== undefined && !plainLanguageList(d.languages)
      ? ['"languages" must be a list of language codes like "en" or "nl"']
      : []),
    ...(plainLanguageList(d.languages) &&
    typeof d.lang === 'string' &&
    !d.languages.includes(d.lang)
      ? [`"lang" must be one of "languages" ("${d.lang}" is not listed)`]
      : []),
    ...(typeof d.url === 'string' && !isHttpsUrl(d.url)
      ? ['"url" must be the full address of the site, starting with https:// (https://example.com)']
      : []),
    ...(typeof d.lang === 'string' && !LANG_CODE.test(d.lang)
      ? [`"lang" must be a language code like "en" or "nl", not "${d.lang}"`]
      : []),
    ...(typeof d.favicon === 'string' && d.favicon && !isSafeHref(d.favicon)
      ? [`"favicon": ${UNSAFE_HREF}`]
      : []),
    ...Object.entries(BANNER_LOOK)
      .filter(([key, choices]) => d[key] !== undefined && !choices.includes(d[key]))
      .map(([key, choices]) => `"${key}" must be ${choices.map((c) => `"${c}"`).join(' or ')}`),
    ...checkForms(d.forms),
    ...checkCustomCode(d.customCode, SITE_CODE_LOCATIONS),
    ...(d.robots === undefined || ['index', 'noindex'].includes(d.robots)
      ? []
      : ['"robots" must be "index" or "noindex"']),
    ...(d.cookieBannerText === '' ? ['"cookieBannerText" must be left out when empty'] : []),
    ...(Array.isArray(d.social)
      ? d.social.flatMap((s, i) => [
          ...unknownKeyProblems(s, ['label', 'url'], 'social link key').map(
            (p) => `social ${i + 1}: ${p}`,
          ),
          ...(isObject(s)
            ? ['label', 'url']
                .filter((k) => typeof s[k] !== 'string' || !s[k].trim())
                .map((k) => `social ${i + 1}: needs a non-empty "${k}"`)
            : [`social ${i + 1} must be an object { label, url }`]),
          ...(isObject(s) && typeof s.url === 'string' && s.url && !isSafeHref(s.url)
            ? [`social ${i + 1}: ${UNSAFE_HREF}`]
            : []),
        ])
      : []),
  ];
}

const FORMS_KEYS = ['target', 'endpoint', 'turnstileSiteKey'];

function checkForms(f) {
  if (!isObject(f)) return [];
  const out = [
    ...unknownKeyProblems(f, FORMS_KEYS, 'forms key'),
    ...optional(f, { target: 'string', endpoint: 'string', turnstileSiteKey: 'string' }),
  ];
  if (f.target !== undefined && !['function', 'endpoint', 'email'].includes(f.target))
    out.push('"target" must be "function", "endpoint" or "email"');
  if (f.endpoint && !/^https:\/\/\S+$/.test(f.endpoint))
    out.push('"endpoint" must be an https:// URL');
  return out.map((p) => `forms: ${p}`);
}

function checkCustomCode(cc, keys) {
  if (cc === undefined) return [];
  if (!isObject(cc)) return ['"customCode" must be an object'];
  const out = [];
  const list = keys.join(', ');
  for (const k of Object.keys(cc)) {
    if (!keys.includes(k)) {
      out.push(`customCode.${k} is not a custom-code location (${list})`);
      continue;
    }
    out.push(...checkCustomCodeLocation(cc[k], `customCode.${k}`));
  }
  return out;
}

function checkCustomCodeLocation(v, at) {
  if (typeof v === 'string') {
    return [`${at} must be { html, needsConsent }, not a string`];
  }
  if (!isObject(v)) return [`${at} must be { html, needsConsent }`];
  const out = [];
  if (typeof v.html !== 'string') out.push(`${at}.html must be a string`);
  else if (v.html === '') out.push(`${at} must be left out when empty`);
  else out.push(...unbalancedProblems(v.html).map((p) => `${at}.html has ${p}`));
  if (typeof v.needsConsent !== 'boolean') {
    out.push(`${at}.needsConsent must be true or false`);
  }
  for (const key of Object.keys(v)) {
    if (key !== 'html' && key !== 'needsConsent')
      out.push(`${at}.${key} is not a custom-code field`);
  }
  return out;
}

const HEADER_KEYS = [
  'menu',
  'logo',
  'logoSize',
  'cta',
  'socialIcons',
  'phoneToggle',
  'position',
  'overlay',
  'roleColorsName',
  ...HEADER_ROW_KEYS,
  ...HEADER_AREA_KEYS,
];

function phoneToggleProblems(pt) {
  if (pt === undefined) return [];
  if (!isObject(pt)) return [`"phoneToggle" must be an object, not ${typeOf(pt)}`];
  const out = unknownKeyProblems(pt, ['mode', 'icon', 'style'], 'phoneToggle key');
  const one = (key, allowed) =>
    pt[key] === undefined || allowed.includes(pt[key])
      ? []
      : [`phoneToggle.${key} must be one of ${allowed.map((v) => `"${v}"`).join(', ')}`];
  return [
    ...out,
    ...one('mode', ['icon', 'text']),
    ...one('icon', ['hamburger', 'lines', 'plus', 'chevron']),
    ...one('style', ['minimal', 'square', 'circle']),
  ];
}

function checkHeader(d) {
  for (const key of oldHeaderLookKeys(d))
    warnings.push(
      `"${key}" is a header look key: move it to content/theme.json "header" (until then header.json's value is still used unless theme.json "header" sets it)`,
    );
  const out = [
    ...unknownKeyProblems(d, HEADER_KEYS, 'header.json key'),
    ...optional(d, { menu: 'array', logo: 'string', cta: 'object' }),
    ...logoSizeProblems(d.logoSize),
    ...(d.socialIcons === undefined || typeof d.socialIcons === 'boolean'
      ? []
      : [
          `"socialIcons" must be true or false (site.json "social" as icons after the menu's CTA), not ${typeOf(d.socialIcons)}`,
        ]),
  ];
  out.push(...phoneToggleProblems(d.phoneToggle));
  out.push(...checkHeaderLayout(d));
  out.push(...roleColorsProblems(d.roleColorsName));
  out.push(...checkHeaderRows(d));
  out.push(...checkMenu(d), ...['logoArea', 'ctaArea', 'socialArea'].flatMap((k) => checkArea(d, k)));
  const stray = new Set();
  if (isObject(d.cta)) {
    if (d.cta.label !== undefined) stray.add('cta.label');
    out.push(...optional(d.cta, { show: 'boolean', label: 'string' }).map((p) => `cta: ${p}`));
    if (d.cta.style !== undefined && !CTA_STYLES.includes(d.cta.style))
      out.push(`cta.style must be one of ${CTA_STYLES.map((v) => `"${v}"`).join(', ')}`);
    if (['page', 'item', 'href'].some((k) => d.cta[k] !== undefined)) {
      const p = linkProblem(d.cta, ['show', 'label', 'style', 'newTab']);
      if (p) out.push(`cta: ${p}`);
    }
  }
  const check = (item, where, { nest }) => {
    if (!isObject(item)) return out.push(`${where} must be an object`);
    const name = `${where}${typeof item.id === 'string' ? ` (${item.id})` : ''}`;
    const bad = (msg) => out.push(`${name}: ${msg}`);
    const ITEM_KEYS = ['id', 'label', 'page', 'item', 'href', 'newTab', 'all', 'items', 'children'];
    const unknown = isObject(item) ? Object.keys(item).filter((k) => !ITEM_KEYS.includes(k)) : [];
    out.push(...unknownKeyProblems(item, ITEM_KEYS, 'header item key').map((p) => `${name}: ${p}`));
    if (item.label !== undefined) stray.add('label');
    if (item.all !== undefined) stray.add('all');
    if (item.id !== undefined && !isId(item.id, 'mn')) bad(`"id" must be ${idWant('mn', item.id)}`);
    const hasLinkKey = ['page', 'item', 'href', 'newTab'].some((k) => item[k] !== undefined);
    const hasSubmenu =
      nest &&
      ((Array.isArray(item.children) && item.children.length > 0) ||
        (typeof item.items === 'string' && item.items.length > 0));
    if (hasLinkKey || !hasSubmenu) {
      const link = linkProblem(item, [
        'id',
        'label',
        'newTab',
        'all',
        'items',
        'children',
        ...unknown,
      ]);
      if (link) bad(link);
    }
    out.push(...optional(item, { all: 'string', items: 'string' }).map((p) => `${name}: ${p}`));
    if (item.children === undefined) return;
    if (!nest) return bad('"children" go one level deep');
    if (!Array.isArray(item.children)) return bad('"children" must be a list');
    if (item.items !== undefined) bad('has "children" or "items", not both');
    item.children.forEach((c, j) => check(c, `${name} child ${j + 1}`, { nest: false }));
  };
  if (Array.isArray(d.menu))
    d.menu.forEach((item, i) => check(item, `header item ${i + 1}`, { nest: true }));
  const text = ['label', 'all', 'cta.label'].filter((k) => stray.has(k));
  if (text.length)
    checkProblems.push(
      `${text.map((k) => `"${k}"`).join(', ')}: text goes in each language's own header.json (content/<lang>/header.json)`,
    );
  return out;
}

function checkLangHeader(d) {
  const out = [
    ...unknownKeyProblems(d, ['labels', 'cta'], 'header.json key of a language'),
    ...optional(d, { labels: 'object', cta: 'object' }),
  ];
  if (isObject(d.labels))
    for (const [k, v] of Object.entries(d.labels))
      if (typeof v !== 'string') out.push(`labels "${k}" must be a text`);
  if (isObject(d.cta))
    out.push(
      ...unknownKeyProblems(d.cta, ['label'], 'cta key of a language').map((p) => `cta: ${p}`),
      ...optional(d.cta, { label: 'string' }).map((p) => `cta: ${p}`),
    );
  return out;
}

function checkLangSite(d) {
  return [
    ...unknownKeyProblems(d, SITE_TEXT_KEYS, 'site.json key of a language'),
    ...optional(d, Object.fromEntries(SITE_TEXT_KEYS.map((k) => [k, 'string']))),
  ];
}

function checkLangRoutes(d) {
  const rest = { ...d };
  delete rest.routes;
  delete rest.redirects;
  const out = [
    ...(d.routes !== undefined || d.redirects !== undefined
      ? ['a language\'s routes.json has "slugs", not "routes" or "redirects"']
      : []),
    ...unknownKeyProblems(rest, ['slugs'], 'routes.json key of a language'),
    ...optional(rest, { slugs: 'object' }),
  ];
  if (isObject(d.slugs))
    for (const [k, v] of Object.entries(d.slugs)) {
      if (!isId(k, 'pag')) out.push(`slugs: "${k}" must be ${idWant('pag', k)}`);
      if (typeof v !== 'string') out.push(`slugs "${k}" must be a text`);
    }
  return out;
}

function checkRedirects(d) {
  if (!Array.isArray(d)) return [`"redirects" must be a list (a JSON array), not ${typeOf(d)}`];
  const out = [];
  const seen = new Set();
  d.forEach((r, i) => {
    const name = `redirect ${i + 1}`;
    if (!isObject(r)) return out.push(`${name} must be an object`);
    if (typeof r.from !== 'string' || !r.from.startsWith('/') || r.from.startsWith('//'))
      out.push(`${name}: "from" must be a path that starts with /`);
    else if (/\s/.test(r.from)) out.push(`${name}: "from" can't have spaces`);
    else if (seen.has(r.from)) out.push(`${name}: another redirect is from ${r.from}`);
    seen.add(r.from);
    if (typeof r.to !== 'string' || !/^(\/(?!\/)|https?:\/\/)\S*$/.test(r.to))
      out.push(`${name}: "to" must be a path that starts with / or an http(s) URL, without spaces`);
    if (r.status !== undefined && ![301, 302].includes(r.status))
      out.push(`${name}: "status" is 301 (moved for good, the default) or 302 (for now)`);
  });
  return out;
}

const PATH_PART = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*|\[[a-z][a-z0-9-]*\])$/;

function checkRoutes(d) {
  const out = [];
  for (const k of Object.keys(d))
    if (!['routes', 'redirects'].includes(k))
      out.push(...unknownKeyProblems({ [k]: d[k] }, ['routes', 'redirects'], 'routes.json key'));
  if (!isObject(d.routes)) return [...out, '"routes" must be an object of "/path/": page id'];
  for (const [path, value] of Object.entries(d.routes)) {
    const parts = path.slice(1, -1).split('/');
    if (path !== '/' && (!/^\/.+\/$/.test(path) || !parts.every((p) => PATH_PART.test(p))))
      out.push(
        `route ${path}: a path starts and ends with / and its parts are a-z, 0-9, dashes or a [param]`,
      );
    else if (path !== '/' && isParam(parts[0])) out.push(`route ${path}: no [param] at the root`);
    else if (path !== '/' && parts.length === 1 && isReserved('', parts[0]) && parts[0] !== '404')
      out.push(`route ${path}: "${parts[0]}" is reserved`);
    const { page, source, ...rest } = routeOf(value);
    if (!isId(page, 'pag')) out.push(`route ${path}: its page must be ${idWant('pag', page)}`);
    if (Object.keys(rest).length || (typeof value !== 'string' && !isObject(value)))
      out.push(`route ${path}: a route is a page id or { "page", "source" }`);
    const pattern = isTemplate(keyOfPath(path));
    if (pattern && !isSlug(source))
      out.push(`route ${path}: a [param] route needs "source", the source its pages come from`);
    if (!pattern && source !== undefined)
      out.push(`route ${path}: "source" is only for a [param] route`);
  }
  const at = new Map();
  for (const path of Object.keys(d.routes)) {
    const m = /^(.*\/)\[[^/]+\]\/$/.exec(path);
    if (!m) continue;
    if (at.has(m[1]))
      out.push(`route ${path}: ${at.get(m[1])} is the same URL (one [param] route per place)`);
    else at.set(m[1], path);
  }
  if (d.redirects !== undefined) out.push(...checkRedirects(d.redirects));
  return out;
}

export function menuLabelProblems(files) {
  const items = Array.isArray(files?.[HEADER]?.menu) ? files[HEADER].menu : [];
  const labels = isObject(files?.[LANG_HEADER]?.labels) ? files[LANG_HEADER].labels : {};
  const out = [];
  const seen = new Set();
  const each = (item, where) => {
    if (!isObject(item)) return;
    if (item.id === undefined)
      out.push(
        `${contentPath(HEADER)}: ${where} needs an "id" ("mn-…"): its label is each language's header.json "labels" by it`,
      );
    else if (typeof item.id === 'string' && seen.has(item.id))
      out.push(`${contentPath(HEADER)}: ${where}: "${item.id}" is used twice`);
    else if (
      typeof item.id === 'string' &&
      !(typeof labels[item.id] === 'string' && labels[item.id].trim())
    )
      out.push(
        `${contentPath(LANG_HEADER)}: no label for menu item ${item.id} (${where} of ${contentPath(HEADER)}): add "labels": { "${item.id}": "…" }`,
      );
    if (typeof item.id === 'string') seen.add(item.id);
    (Array.isArray(item.children) ? item.children : []).forEach((c, j) =>
      each(c, `${where} child ${j + 1}`),
    );
  };
  items.forEach((item, i) => each(item, `header item ${i + 1}`));
  return out;
}

export function routeChecks(files, { complete = false, elsewhere = new Set() } = {}) {
  const problems = [];
  const warnings = [];
  const social = files?.[SITE]?.social;
  if (files?.[HEADER]?.socialIcons === true && !(Array.isArray(social) && social.length))
    warnings.push(
      `${contentPath(HEADER)}: "socialIcons" is on, but ${contentPath(SITE)} has no "social" links: nothing to show`,
    );
  const table = tableOf(files);
  const pageFiles = Object.keys(files || {}).filter((f) => pidOfFile(f));
  if (!files?.[ROUTES]) {
    if (pageFiles.length) problems.push(`${contentPath(ROUTES)} is missing: no page has a URL`);
    return { problems, warnings };
  }
  const where = (path) => `${contentPath(ROUTES)}: route ${path}`;
  const seen = new Map();
  for (const r of table.pages) {
    const file = pageFileOf(r.pid);
    const page = files[file];
    if (seen.has(r.pid))
      problems.push(
        `${where(r.path)}: ${r.pid} is already at ${seen.get(r.pid)} (a second URL is a redirect)`,
      );
    seen.set(r.pid, r.path);
    if (!page) {
      if (!elsewhere.has(r.pid))
        problems.push(`${where(r.path)}: there is no page ${r.pid} (${contentPath(file)})`);
      continue;
    }
    if (r.source && !files[`sources/${r.source}.json`])
      problems.push(`${where(r.path)}: there is no source "${r.source}"`);
    const key = keyOfPath(r.path);
    const template = isTemplate(key);
    const subPage = isItemSubPage(key);
    if (subPage && !table.pidOf.has(parentId(key)))
      problems.push(
        `${where(r.path)}: no parent page "${pathOfId(parentId(key))}" for this sub-page`,
      );
    if (page.main !== undefined && !template)
      problems.push(`${contentPath(file)}: "main" is only for a [param] route's page`);
    if (page.enabled === false && (r.path === '/' || r.path === '/404/'))
      problems.push(
        `${contentPath(file)}: "enabled" must be left out: the home and 404 pages are always enabled`,
      );
    if (page.ownPage !== undefined && (template || subPage || r.path === '/' || r.path === '/404/'))
      problems.push(`${contentPath(file)}: "ownPage" is not for home, 404 or a [param] page`);
  }
  for (const f of pageFiles)
    if (files[f]?.id !== pidOfFile(f))
      problems.push(`${contentPath(f)}: "id" must be "${pidOfFile(f)}", its file's name`);
  if (complete && pageFiles.length)
    for (const [path, what] of [
      ['/', 'the home page'],
      ['/404/', 'the 404 page (not found)'],
    ])
      if (!table.pages.some((r) => r.path === path))
        problems.push(
          `${contentPath(ROUTES)}: no route "${path}": add "${path}": "<page id>" for ${what}`,
        );
  for (const f of pageFiles)
    if (!table.keyOf.has(pidOfFile(f)))
      warnings.push(`${contentPath(f)}: no route in ${ROUTES}: not on the site`);
  for (const [file, data] of Object.entries(files || {})) {
    if (templateIdOf(file)) {
      const ws = Array.isArray(data?.sections?.[0]?.widgets) ? data.sections[0].widgets : [];
      for (const w of ws) {
        if (!isObject(w) || w.itemLink !== true || typeof w.sub !== 'string') continue;
        const subKey = table.keyOf.get(w.sub);
        if (!subKey || !isItemSubPage(subKey)) {
          warnings.push(
            `${contentPath(file)}: widget ${w.id || ''}: sub-page "${w.sub}" is missing or not a sub-page under a [param] route`,
          );
          continue;
        }
        const previewFrom = data?.preview?.from;
        const subSource = pageSourceOf(files, subKey);
        if (previewFrom && subSource && subSource !== previewFrom)
          warnings.push(
            `${contentPath(file)}: widget ${w.id || ''}: sub-page "${w.sub}" belongs to "${subSource}", not "${previewFrom}"`,
          );
      }
    }
    const walkSubLinks = (v) => {
      if (Array.isArray(v)) v.forEach(walkSubLinks);
      else if (isObject(v)) {
        if (isObject(v.item) && typeof v.sub === 'string') {
          const subKey = table.keyOf.get(v.sub);
          const subSource = subKey ? pageSourceOf(files, subKey) : null;
          if (!subKey || !isItemSubPage(subKey) || (v.item.source && subSource && subSource !== v.item.source))
            warnings.push(
              `${contentPath(file)}: sub-page "${v.sub}" is missing or not a sub-page of "${v.item.source || 'its source'}"`,
            );
        }
        Object.values(v).forEach(walkSubLinks);
      }
    };
    walkSubLinks(data);
  }
  return { problems, warnings };
}

function checkAnimations(d) {
  const out = [
    ...required(d, ['animations', 'targets', 'transitions'], 'object'),
    ...optional(d, { interactions: 'object' }),
  ];
  out.push(...defaultsProblems(d.defaults));
  if (d.elements !== undefined)
    out.push(
      '"elements" must be left out: a widget\'s own element animations are its "motion.elements"',
    );
  for (const group of ['animations', 'targets'])
    for (const [k, v] of Object.entries(isObject(d[group]) ? d[group] : {}))
      if (!isObject(v)) out.push(`${group}["${k}"] must be an object`);
  const mode = d.transitions?.page?.mode;
  if (mode !== undefined && !PAGE_MODES.includes(mode))
    out.push(`"transitions.page.mode" must be ${PAGE_MODES.map((m) => `"${m}"`).join(', ')}`);
  return out;
}

function checkImages(d) {
  return Object.entries(d).flatMap(([k, v]) => {
    if (!isObject(v)) return [`image "${k}" must be an object`];
    const out = optional(v, { alt: 'string', decorative: 'boolean', srcset: 'array' }).map(
      (p) => `image "${k}": ${p}`,
    );
    if (
      v.credit !== undefined &&
      !(
        isObject(v.credit) &&
        typeof v.credit.name === 'string' &&
        v.credit.name &&
        ['url', 'source', 'license'].every(
          (x) => v.credit[x] === undefined || typeof v.credit[x] === 'string',
        )
      )
    )
      out.push(`image "${k}": "credit" must be { "name", "url"?, "source"?, "license"? } (texts)`);
    else if (
      typeof v.credit?.source === 'string' &&
      v.credit.source &&
      !isSafeHref(v.credit.source)
    )
      out.push(`image "${k}": credit "source": ${UNSAFE_HREF}`);
    const pct = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
    if (v.focal !== undefined && !(isObject(v.focal) && pct(v.focal.x) && pct(v.focal.y)))
      out.push(`image "${k}": "focal" must be { "x", "y" } (0 to 100)`);
    if (Array.isArray(v.srcset) && !v.srcset.every((s) => isObject(s) && typeof s.key === 'string'))
      out.push(`image "${k}": every size in "srcset" needs a "key"`);
    return out;
  });
}

function checkFiles(d) {
  return Object.entries(d).flatMap(([k, v]) => {
    if (!isSafeFileName(k))
      return [`file "${k}" must be a file name inside files/, with no folders, .. or odd characters`];
    if (!isObject(v)) return [`file "${k}" must be an object`];
    return optional(v, { size: 'number', type: 'string' }).map((p) => `file "${k}": ${p}`);
  });
}

export function labelIdProblems(files) {
  const ids = new Set();
  const walk = (item) => {
    if (!isObject(item)) return;
    if (typeof item.id === 'string') ids.add(item.id);
    for (const child of Array.isArray(item.children) ? item.children : []) walk(child);
  };
  for (const item of Array.isArray(files?.[HEADER]?.menu) ? files[HEADER].menu : []) walk(item);
  const labels = files?.[LANG_HEADER]?.labels;
  if (!isObject(labels)) return [];
  return Object.keys(labels).flatMap((key) => {
    const id = key.endsWith('.all') ? key.slice(0, -'.all'.length) : key;
    return ids.has(id)
      ? []
      : [
          `${contentPath(LANG_HEADER)}: labels "${key}" is not a menu item id (header.json items are named by "id")`,
        ];
  });
}

export function listedFolderProblems(languages, hasFolder) {
  if (!Array.isArray(languages)) return [];
  const codes = [
    ...new Set(
      languages
        .filter((l) => typeof l === 'string' && LANG_CODE.test(l.trim()))
        .map((l) => l.trim()),
    ),
  ];
  return codes
    .filter((lang) => !hasFolder(lang))
    .map((lang) => `content/${lang}/: listed language "${lang}" has no folder`);
}

const pageIdsOf = (files) =>
  Object.keys(files || {})
    .map(pidOfFile)
    .filter(Boolean)
    .sort();

const pairedFile = (file) => !!(pidOfFile(file) || sourceIdOf(file) || syncedIdOf(file));

function footerShape(files) {
  const sections = files?.['footer.json']?.sections;
  if (!Array.isArray(sections)) return null;
  return JSON.stringify(
    sections.map((s) => ({
      id: s?.id ?? null,
      widgets: (Array.isArray(s?.widgets) ? s.widgets : []).map((w) => w?.id ?? null),
    })),
  );
}

const firstFive = (ids) => {
  const shown = ids.slice(0, 5).join(', ');
  return ids.length > 5 ? `${shown} and ${ids.length - 5} more` : shown;
};

function missingPrefix(href, lang) {
  if (typeof href !== 'string') return false;
  const s = href.trim();
  if (!s.startsWith('/') || s.startsWith('//')) return false;
  const pathOnly = s.split(/[?#]/)[0];
  const last = pathOnly.split('/').filter(Boolean).at(-1) || '';
  if (last.includes('.')) return false;
  if (pathOnly === '/media' || pathOnly.startsWith('/media/')) return false;
  if (pathOnly === '/assets' || pathOnly.startsWith('/assets/')) return false;
  if (pathOnly === `/${lang}` || pathOnly.startsWith(`/${lang}/`)) return false;
  return true;
}

function hrefsIn(value, file, out) {
  if (Array.isArray(value)) {
    for (const v of value) hrefsIn(v, file, out);
  } else if (isObject(value)) {
    if (typeof value.href === 'string') out.push({ href: value.href, file });
    for (const v of Object.values(value)) hrefsIn(v, file, out);
  }
}

export function languageFolderWarnings(langs, routes) {
  const out = [];
  if (!Array.isArray(langs) || langs.length < 2) return out;
  const idsOf = langs.map((l) => new Set(pageIdsOf(l.files)));
  langs.forEach((lang, i) => {
    const missing = [
      ...new Set(langs.flatMap((other, j) => (j === i ? [] : pageIdsOf(other.files)))),
    ]
      .filter((id) => !idsOf[i].has(id))
      .sort();
    if (missing.length) out.push(`${lang.rel}: pages not translated: ${firstFive(missing)}`);
  });
  const counts = new Map();
  for (const lang of langs)
    for (const file of Object.keys(lang.files))
      if (pairedFile(file)) counts.set(file, (counts.get(file) || 0) + 1);
  for (const lang of langs) {
    const only = Object.keys(lang.files)
      .filter((file) => pairedFile(file) && counts.get(file) === 1)
      .sort();
    if (only.length) out.push(`${lang.rel}: only in this folder: ${only.join(', ')}`);
  }
  const base = footerShape(langs[0].files);
  if (base !== null)
    for (const lang of langs.slice(1)) {
      const shape = footerShape(lang.files);
      if (shape !== null && shape !== base)
        out.push(`${lang.rel}: footer section and widget ids differ from the default language`);
    }
  const routed = new Set();
  if (isObject(routes?.routes))
    for (const value of Object.values(routes.routes)) {
      const { page } = routeOf(value);
      if (typeof page === 'string') routed.add(page);
    }
  for (const lang of langs.slice(1)) {
    const lost = pageIdsOf(lang.files).filter((id) => !routed.has(id));
    if (lost.length) out.push(`${lang.rel}: page files with no route: ${lost.join(', ')}`);
  }
  for (const lang of langs.slice(1)) {
    const found = [];
    for (const [file, data] of Object.entries(lang.files)) hrefsIn(data, file, found);
    const bare = found.filter((h) => missingPrefix(h.href, lang.lang));
    if (bare.length)
      out.push(
        `${lang.rel}: internal links without the /${lang.lang}/ prefix: ${bare
          .map((h) => `"${h.href}" in ${h.file}`)
          .join(', ')}`,
      );
  }
  return out;
}

export {
  typeOf,
  optional,
  checkSite,
  checkHeader,
  checkLangHeader,
  checkLangSite,
  checkLangRoutes,
  checkRoutes,
  checkAnimations,
  checkImages,
  checkFiles,
};
