/**
 * Content checks, shared by the build, the dev server and the editor's Save (Node and browser).
 * Light on purpose: only the shapes the templates and the client rely on, so one bad value
 * gives a clear error naming the file instead of a broken site.
 *
 *   parseContent(text, file)   JSON.parse, with "content/<file>: invalid JSON … (line L, column C)"
 *   checkContent(file, data)   a list of problems ([] when fine), e.g. "footer must be an object"
 *
 * A source's items against its schema (required properties, types, images) are checked by
 * checkItems (src/render/schemas.js): that needs the schema and the images, not one file.
 */
import { detailsProblems } from '../widgets/list/details.js';
import { AREA_KEYS, storesRows } from './layout/grid.js';
import { storedDefaults } from './defaults.js';
import {
  ANIMATIONS,
  HEADER,
  IMAGES,
  REDIRECTS,
  SITE,
  STRINGS,
  THEME,
  VERSION,
  isTemplate,
  isParamName,
  isSlug,
  pageIdOf,
  docKindOf,
  schemaIdOf,
  sourceIdOf,
  contentPath,
  isTemplateRef,
  PRESET_FROM,
  templateIdOf,
} from './files.js';
import { CORE_STRINGS } from './strings.js';
import { checkTheme } from './theme.js';
import { checkSchema } from './schemas.js';
import {
  RETIRED_TEMPLATE_WIDGETS,
  RETIRED_WIDGETS,
  TEMPLATE_WIDGETS,
  WIDGET_TYPES,
  widgetType,
} from '../widgets/index.js';
import {
  COLS,
  HEIGHTS,
  MAX_MIN_ROWS,
  MCOLS,
  SIZES,
  WIDTHS,
  nameProblems,
  ratioOf,
} from './layout/index.js';
import { linkProblems } from './layout/links.js';
import { checkScale } from './layout/type.js';
import { checkPlacement } from './layout/place.js';
import { isId } from './layout/ids.js';
import { linkProblem } from './hrefs.js';
import { checkMotion, defaultsProblems } from './layout/motion.js';
import { checkBackdrop } from './backdrop.js';
import { backgroundProblems } from './layout/background.js';
import { bindTypeOf } from './layout/bindings.js';
import { isPropertyElement, isElements, isWhole, NAME } from './layout/elements.js';
import { FORMAT_TYPES, storedAs } from './property-types.js';
import { isObject } from './is.js';
import { checkPagePalette, leftoverRoleColorsProblems, roleColorsProblems } from './colors.js';
import { checkHeaderRows } from './header-rows.js';
import { checkMenu } from './header-menu.js';
import { styleProblems } from '../widgets/list/item-style.js';
import { SITE_SLOTS } from './custom-code.js';

const typeOf = (v) =>
  v === null
    ? 'null'
    : Array.isArray(v)
      ? 'an array'
      : typeof v === 'object'
        ? 'an object'
        : `a ${typeof v}`;

/** JSON.parse with the file and the line and column of the mistake in the error. */
export function parseContent(text, file) {
  try {
    return JSON.parse(text);
  } catch (err) {
    const msg = err.message.replace(/\s*\(line \d+ column \d+\)$/, '');
    const at = /at position (\d+)/.exec(msg);
    let where = '';
    if (at) {
      const before = text.slice(0, Number(at[1])).split('\n');
      where = ` (line ${before.length}, column ${before.at(-1).length + 1})`;
    }
    throw new Error(
      `${contentPath(file)}: invalid JSON, ${msg.replace(/ at position \d+/, '')}${where}`,
      { cause: err },
    );
  }
}

/** Problems of keys that may be missing but must have this kind when present. */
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

/** site.json keys that are content/theme.json's now: the warning for a leftover one. */
const MOVED_TO_THEME = {
  accent:
    '"accent" is no longer used: set the brand color in content/theme.json "color": { "brand" } (Theme › Color).',
  themeColor:
    '"themeColor" moved to content/theme.json "color": { "themeColor" }: site.json\'s is ignored.',
  type: '"type" moved to content/theme.json "typography" (Theme › Typography): site.json\'s is ignored.',
  typography: '"typography" is not a site setting: text sizes are content/theme.json "typography".',
  layout:
    '"layout" moved to content/theme.json "layout" (Theme › Layout): site.json\'s is ignored.',
};

function checkSite(d) {
  // leftovers: the look is content/theme.json's (ignored here, only a warning)
  for (const [key, warning] of Object.entries(MOVED_TO_THEME))
    if (d[key] !== undefined) warnings.push(warning);
  if (d.timezone !== undefined)
    gone(
      '"timezone" is gone: the header no longer shows a clock. Remove "timezone" from site.json.',
    );
  return [
    ...required(d, ['name', 'url'], 'string'),
    ...optional(d, {
      title: 'string',
      titleTemplate: 'string',
      description: 'string',
      ogImage: 'string',
      lang: 'string',
      entityType: 'string',
      social: 'array',
      forms: 'object',
      customCode: 'object',
      cookieBanner: 'boolean',
      cookieBannerText: 'string',
    }),
    ...checkForms(d.forms),
    ...checkCustomCode(d.customCode, SITE_SLOTS),
    ...(d.robots === undefined || ['index', 'noindex'].includes(d.robots)
      ? []
      : ['"robots" must be "index" or "noindex"']),
    ...(d.cookieBannerText === '' ? ['"cookieBannerText" must be left out when empty'] : []),
  ];
}

/** site.json "forms": where contact forms send (src/widgets/form/index.js). */
function checkForms(f) {
  if (!isObject(f)) return [];
  const out = optional(f, { target: 'string', endpoint: 'string', turnstileSiteKey: 'string' });
  if (f.target !== undefined && !['function', 'endpoint', 'email'].includes(f.target))
    out.push('"target" must be "function", "endpoint" or "email"');
  if (f.endpoint && !/^https:\/\/\S+$/.test(f.endpoint))
    out.push('"endpoint" must be an https:// URL');
  return out.map((p) => `forms: ${p}`);
}

/** customCode: known slots, each a non-empty `{ html, needsConsent }`. */
function checkCustomCode(cc, keys) {
  if (cc === undefined) return [];
  if (!isObject(cc)) return ['"customCode" must be an object'];
  const out = [];
  const list = keys.join(', ');
  for (const k of Object.keys(cc)) {
    if (k === 'head') {
      out.push(
        'customCode.head is gone: it is "headEnd" now (End of <head> in Site settings). Rename "head" to "headEnd".',
      );
      continue;
    }
    if (!keys.includes(k)) {
      out.push(`customCode.${k} is not a custom-code slot (${list})`);
      continue;
    }
    out.push(...checkCustomCodeSlot(cc[k], `customCode.${k}`));
  }
  return out;
}

function checkCustomCodeSlot(v, at) {
  if (typeof v === 'string') {
    return [`${at} must be { html, needsConsent }, not a string`];
  }
  if (!isObject(v)) return [`${at} must be { html, needsConsent }`];
  const out = [];
  if (typeof v.html !== 'string') out.push(`${at}.html must be a string`);
  else if (v.html === '') out.push(`${at} must be left out when empty`);
  if (typeof v.needsConsent !== 'boolean') {
    out.push(`${at}.needsConsent must be true or false`);
  }
  for (const key of Object.keys(v)) {
    if (key !== 'html' && key !== 'needsConsent')
      out.push(`${at}.${key} is not a custom-code field`);
  }
  return out;
}

/**
 * header.json: { header: [items], logo?, cta?, roleColorsName?, rows?, rowsPhone?, menu? }, item { label, page | item | href, all?, items?,
 * children? }. Items can have one level of children. Whether a page exists needs the routes: the
 * templates warn about that (header.js linkOf). "logo" is an image path; "cta" is
 * { show?, label?, page | item | href } — a button at the end of the menu.
 */
function checkHeader(d) {
  const out = optional(d, { header: 'array', logo: 'string', cta: 'object' });
  // its role colors (left out: the site's); the header's background options come later
  out.push(...leftoverRoleColorsProblems(d));
  out.push(...roleColorsProblems(d.roleColorsName));
  // its height in grid rows (the Header's Style tab: header-rows.js); left out, the theme's
  out.push(...checkHeaderRows(d));
  // where its menu sits in it (moved in the editor like a widget: header-menu.js)
  out.push(...checkMenu(d));
  if (isObject(d.cta)) {
    out.push(...optional(d.cta, { show: 'boolean', label: 'string' }).map((p) => `cta: ${p}`));
    if (['page', 'item', 'href'].some((k) => d.cta[k] !== undefined)) {
      const p = linkProblem(d.cta, ['show', 'label']);
      if (p) out.push(`cta: ${p}`);
    }
  }
  if (d.footer !== undefined)
    gone('"footer" is gone: the footer is footer.json, sections like a page');
  const check = (item, where, { nest }) => {
    if (!isObject(item)) return out.push(`${where} must be an object`);
    const name = `${where}${typeof item.label === 'string' ? ` ("${item.label}")` : ''}`;
    const bad = (msg) => out.push(`${name}: ${msg}`);
    if (typeof item.label !== 'string') bad('needs a "label"');
    const link = linkProblem(item, ['label', 'all', 'items', 'children']);
    if (link) bad(link);
    out.push(...optional(item, { all: 'string', items: 'string' }).map((p) => `${name}: ${p}`));
    if (item.children === undefined) return;
    if (!nest) return bad('"children" go one level deep');
    if (!Array.isArray(item.children)) return bad('"children" must be a list');
    if (item.items !== undefined) bad('has "children" or "items", not both');
    item.children.forEach((c, j) => check(c, `${name} child ${j + 1}`, { nest: false }));
  };
  if (Array.isArray(d.header))
    d.header.forEach((item, i) => check(item, `header item ${i + 1}`, { nest: true }));
  return out;
}

/**
 * redirects.json (src/render/redirects.js): a list of { from, to, status? }. Whether `to`
 * is a page needs the routes: the build warns about that.
 */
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

/** A page's search and share meta (src/render/seo.js). */
function checkMeta(meta) {
  if (!isObject(meta)) return [];
  return optional(meta, {
    title: 'string',
    description: 'string',
    image: 'string',
    canonical: 'string',
    noindex: 'boolean',
  }).map((p) => `meta: ${p}`);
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
  return out;
}

/**
 * A document (src/render/files.js docKindOf): its sections, and what its file has: a page its
 * "kind": "page", id, meta, backdrop, transition and main; the footer only sections (no "kind").
 */
function checkDoc(file, d) {
  const kind = docKindOf(file);
  const out = optional(d, { sections: 'array' });
  if (kind === 'footer') {
    for (const k of Object.keys(d))
      if (k !== 'sections') out.push(`"${k}" must be left out: the footer has only "sections"`);
    return [...out, ...checkSections(d.sections)];
  }
  if (d.kind !== 'page') out.push('"kind" must be "page" (a page file)');
  out.push(...optional(d, { meta: 'object' }), ...checkMeta(d.meta), ...checkBackdrop(d.backdrop));
  if (d.customCode !== undefined)
    out.push(
      '"customCode" must be left out: Custom code is site-wide (Site settings, content/site.json), not per page. Remove "customCode".',
    );
  // its own palette (the page's Style tab: colors.js pagePaletteOf); left out, the site's
  out.push(...checkPagePalette(d.palette));
  // its stable id: what links point at (its folder, the URL, can change)
  if (!isId(d.id, 'pag')) out.push('"id" must be a page id like "pag-k3x9"');
  // the grid is always COLS (120) columns: not stored
  if (d.grid !== undefined) out.push(`"grid" must be left out: the page grid is always ${COLS}`);
  // its page transition: none (the site's curtain) or { curtain: "off" } (no curtain)
  const t = d.transition;
  if (t !== undefined && !(isObject(t) && t.curtain === 'off' && Object.keys(t).length === 1))
    out.push('"transition" must be { "curtain": "off" } or left out (the site\'s curtain)');
  // a [param] page: its main widget decides which pages exist (layout/source.js)
  const template = isTemplate(pageIdOf(file));
  if (d.template !== undefined)
    gone('"template" is gone: a [param] page\'s main widget decides its pages ("main")');
  if (d.main !== undefined && !template) out.push('"main" is only for [param] pages');
  else if (d.main !== undefined && !isId(d.main, 'wdg'))
    out.push('"main" must be the id of one of its widgets ("wdg-7qpa")');
  // its folder's URL opens its first sub page instead (routes.js)
  if (d.ownPage !== undefined && d.ownPage !== false)
    out.push('"ownPage" must be false (the folder opens its first sub page) or left out');
  if (d.ownPage !== undefined && (template || ['home', '404'].includes(pageIdOf(file))))
    out.push('"ownPage" is only for a folder\'s own page (not home, 404 or a [param] page)');
  return [...out, ...checkSections(d.sections)];
}

/** A document's sections: each one, their names, links and ids. */
function checkSections(sections) {
  const out = [];
  if (!Array.isArray(sections)) return out;
  out.push(...sections.flatMap(checkSection));
  // names: their anchors (ids) unique on the page, and ids at all
  nameProblems(sections).forEach((p, at) => p && out.push(`section ${at + 1}: "name" ${p}`));
  // links: within their section, to a widget that is there, no loops (layout/links.js)
  const all = new Set(
    sections.flatMap((s) =>
      Array.isArray(s?.widgets) ? s.widgets.map((widget) => widget?.id) : [],
    ),
  );
  sections.forEach((s, at) => {
    if (!Array.isArray(s?.widgets)) return;
    out.push(...linkProblems(s.widgets, all).map((p) => `section ${at + 1}: ${p}`));
  });
  const seen = new Set();
  for (const id of sections.flatMap((s) => [
    s?.id,
    ...(s?.widgets || []).map((widget) => widget?.id),
  ]))
    if (typeof id === 'string' && seen.has(id)) out.push(`the id "${id}" is used twice`);
    else seen.add(id);
  return out;
}

const CONFIG_TYPES = { boolean: 'boolean', number: 'number' }; // the other config types are strings
const whole = (v, min) => Number.isInteger(v) && v >= min;

/**
 * A grid area { col, span, row, rows? } of a widget (its base, or its phone area); rows: does
 * the widget store its rows (size aspect / rows: required; auto: left out).
 */
function checkArea(p, key, cols = COLS, rows = true, defaults = false) {
  const out = [];
  for (const k of ['col', 'span', 'row'])
    if (!(defaults && p[k] === undefined) && !whole(p[k], 1))
      out.push(`"${key}.${k}" must be a whole number from 1`);
  if (rows && !whole(p.rows, 1)) out.push(`"${key}.rows" must be a whole number from 1`);
  if (!rows && p.rows !== undefined)
    out.push(`"${key}.rows" must be left out: an auto widget's rows are measured on the page`);
  const col = p.col ?? 1;
  if (!out.length && p.span !== undefined && col + p.span - 1 > cols)
    out.push(`"${key}" must end by column ${cols} (col ${col} + span ${p.span})`);
  return out;
}

/**
 * A widget's "layout": { base: { col, span, row, rows?, link? }, phone?: the same keys
 * on the phone grid, or null (hidden on phones) }. Links are checked with their section.
 */
function checkWidgetLayout(widget) {
  const out = [];
  for (const k of ['pos', 'phone', 'link', 'mobile'])
    if (widget[k] !== undefined)
      out.push(`"${k}" must be left out: it is in "layout" ({ base, phone })`);
  const l = widget.layout;
  if (l === undefined) return out; // full width at row 1
  if (!isObject(l) || Object.keys(l).some((k) => k !== 'base' && k !== 'phone'))
    return [...out, '"layout" must be an object { base, phone? }'];
  const rows = storesRows(widget);
  const part = (o, key, cols, whole) => {
    if (!isObject(o)) return [`"${key}" must be an object { col, span, row, rows?, link? }`];
    const res = [];
    const extra = Object.keys(o).filter((k) => !AREA_KEYS.includes(k) && k !== 'link');
    if (extra.length) res.push(`"${key}.${extra[0]}" must be left out (area and link only)`);
    // a phone area may leave its rows out (it was Auto when it got the area): derived from the
    // desktop's (grid.js phoneRowsFor); 0, a fraction or not a number is still refused
    const need = rows && (whole || o.rows !== undefined);
    if (whole || AREA_KEYS.some((k) => o[k] !== undefined))
      res.push(...checkArea(o, key, cols, need, whole));
    return res;
  };
  out.push(...part(l.base, 'layout.base', COLS, true));
  if (l.phone !== undefined && l.phone !== null)
    out.push(...part(l.phone, 'layout.phone', MCOLS, false));
  return out;
}

const isRatio = (v) => typeof v === 'string' && ratioOf(v) !== null;

/** One page section: its layout, then each widget. */
function checkSection(s, at) {
  const where = `section ${at + 1}`;
  if (!isObject(s)) return [`${where} must be an object`];
  const out = [];
  const bad = (key, want) => out.push(`${where}: "${key}" must be ${want}`);
  if (!isId(s.id, 'sec')) bad('id', 'a section id like "sec-k3x9"');
  if (s.height !== undefined && !HEIGHTS.includes(s.height))
    bad('height', `one of ${HEIGHTS.join(', ')}`);
  // custom: its minimum rows (only there)
  const min = s.rows?.min;
  if (s.rows !== undefined && (!isObject(s.rows) || Object.keys(s.rows).some((k) => k !== 'min')))
    bad('rows', "an object { min } (a custom height's rows)");
  else if (s.height === 'custom' && !whole(min, 1))
    bad('rows.min', 'a whole number of rows from 1 (a custom height)');
  else if (min !== undefined && !(whole(min, 1) && min <= MAX_MIN_ROWS))
    bad('rows.min', `a whole number of rows from 1 to ${MAX_MIN_ROWS}`);
  else if (s.rows !== undefined && s.height !== 'custom')
    bad('rows', 'left out unless the height is custom');
  // phones: a height of its own and, custom there, its rows
  if (s.phone !== undefined) {
    const { rows, height, ...rest } = isObject(s.phone) ? s.phone : { x: 1 };
    const minRows = rows?.min;
    const phone = HEIGHTS.includes(height) ? height : s.height;
    if (
      !isObject(s.phone) ||
      Object.keys(rest).length ||
      (rows !== undefined && (!isObject(rows) || Object.keys(rows).some((k) => k !== 'min')))
    )
      bad('phone', "an object { height, rows: { min } } (the phone's height and rows)");
    else if (height !== undefined && !HEIGHTS.includes(height))
      bad('phone.height', `one of ${HEIGHTS.join(', ')}`);
    else if (height === 'custom' && s.height !== 'custom' && minRows === undefined)
      bad('phone.rows.min', 'a whole number of rows from 1 (a custom phone height)');
    else if (minRows !== undefined && phone !== 'custom')
      bad('phone.rows', 'left out unless the phone height is custom');
    else if (minRows !== undefined && !(whole(minRows, 1) && minRows <= MAX_MIN_ROWS))
      bad('phone.rows.min', `a whole number of rows from 1 to ${MAX_MIN_ROWS}`);
  }
  if (s.width !== undefined && !WIDTHS.includes(s.width)) bad('width', WIDTHS.join(' or '));
  out.push(...leftoverRoleColorsProblems(s, where));
  out.push(...roleColorsProblems(s.roleColorsName).map((p) => `${where}: ${p}`));
  out.push(...backgroundProblems(s.background).map((p) => `${where}: ${p}`));
  if (s.enabled !== undefined && typeof s.enabled !== 'boolean') bad('enabled', 'true or false');
  // a section's own space above it is gone: the space between sections is the site's
  // (theme.json layout.sectionSpace, layout/space.js); more above one: empty rows
  for (const key of ['sectionSpace', 'sectionSpacePhone'])
    if (s[key] !== undefined)
      gone(
        `${where}: "${key}" is gone: the space between sections is the site's, Space between sections in Theme › Layout ("layout.${key}" in content/theme.json); for more above one section, leave empty rows above its widgets. Remove "${key}" (it was ${JSON.stringify(s[key])})`,
      );
  if (!Array.isArray(s.widgets)) return [...out, `${where}: "widgets" must be a list`];
  return [
    ...out,
    ...s.widgets.flatMap((widget, j) => checkWidget(widget, `${where}, widget ${j + 1}`)),
  ];
}

/** A widget's "source" (layout/source.js) against its type: list widgets All, others Item. */
function sourceProblems(src, t) {
  const SHAPE =
    '"source" must be { "mode": "item", "from", "id" }, { "mode": "all", "from" } or { "mode": "url", "from", "where" }';
  if (!isObject(src) || !isSlug(src.from)) return [SHAPE];
  const keys = { item: ['id'], all: [], url: ['where'] }[src.mode];
  if (!keys) return [SHAPE];
  if (Object.keys(src).some((k) => !['mode', 'from', ...keys].includes(k))) return [SHAPE];
  if (src.mode === 'all' && !t.list)
    return ['"source": "all" is for list widgets (Item: one item)'];
  if (src.mode === 'item' && t.list) return ['"source": "item" is for one item (a list: "all")'];
  if (src.mode === 'item' && !isId(src.id, 'itm'))
    return ['"source.id" must be an item id ("itm-k3x9")'];
  if (src.mode !== 'url') return [];
  const w = src.where;
  const oldRule = Array.isArray(w?.rules) && w.rules.find((r) => isObject(r) && 'field' in r);
  if (oldRule)
    return [
      `"source.where": write "property" now: { "param": ${JSON.stringify(oldRule.param)}, "property": ${JSON.stringify(oldRule.field)} } (not "field")`,
    ];
  const rule = (r) =>
    isObject(r) &&
    isParamName(r.param) &&
    typeof r.property === 'string' &&
    /^[\w-]+$/.test(r.property) &&
    Object.keys(r).length === 2;
  if (!isObject(w) || w.op !== 'and' || !Array.isArray(w.rules) || !w.rules.every(rule))
    return ['"source.where" must be { "op": "and", "rules": [{ "param", "property" }] }'];
  const params = w.rules.map((r) => r.param);
  if (new Set(params).size !== params.length) return ['"source.where": one rule per param'];
  return [];
}

/**
 * The last checkContent's warnings: things to tell, not problems (a widget type's `warn`, e.g.
 * a List's leftover config.properties). Emptied at each checkContent.
 */
const warnings = [];
export const contentWarnings = () => [...warnings];
/**
 * A removed or retired key: a warning, never a problem, so old content still loads (the dev
 * server, the editor, a build) and ewcms check lists it; the renderer ignores the key. Real
 * problems (a wrong value, a retired widget type, an old shape the renderer can't read) stay
 * problems.
 */
const gone = (message) => warnings.push(message);
/** A widget of a type nobody registered: skipped when rendered, so only a warning. */
const unknownType = (at, type) =>
  warnings.push(
    `${at}: "${type}" is not a widget type, so it is not shown (${[...Object.keys(WIDGET_TYPES), ...TEMPLATE_WIDGETS.map((d) => d.type)].join(', ')})`,
  );

/**
 * A widget's place on the grid and its content box, one check for every widget (a page's or a
 * footer's, a template's, a details widget): its layout, size, aspect, layer, box, place, scale
 * and its on / off switch (config.enabled). Problems without a prefix: the caller names it.
 */
function gridProblems(w) {
  const out = [...checkWidgetLayout(w)];
  if (w.size !== undefined && !SIZES.includes(w.size))
    out.push(`"size" must be ${SIZES.join(', ')}`);
  if ((w.size === 'aspect' || w.aspect !== undefined) && !isRatio(w.aspect))
    out.push('"aspect" must be a ratio like "4:5"');
  if (w.layer !== undefined && !Number.isInteger(w.layer))
    out.push('"layer" must be a whole number');
  if (w.z !== undefined) gone('"z" is "layer" now (its Layer): "z" is ignored');
  out.push(...checkScale(w), ...checkPlacement(w));
  const enabled = isObject(w.config) ? w.config.enabled : undefined;
  if (enabled !== undefined && typeof enabled !== 'boolean')
    out.push('"config.enabled" must be true or false');
  return out;
}

/** One widget: its place, then its content against its type in the registry. */
function checkWidget(widget, where) {
  if (!isObject(widget)) return [`${where} must be an object`];
  if (typeof widget.type !== 'string') return [`${where} needs a "type"`];
  if (RETIRED_WIDGETS[widget.type]) return [`${where}: ${RETIRED_WIDGETS[widget.type]}`];
  const t = WIDGET_TYPES[widget.type];
  const name = t ? `${where} (${t.label})` : where;
  const out = [];
  const bad = (key, want) => out.push(`${name}: "${key}" must be ${want}`);
  if (!isId(widget.id, 'wdg')) bad('id', 'a widget id like "wdg-7qpa"');
  out.push(...gridProblems(widget).map((p) => `${name}: ${p}`));
  // a setting's own check of its value (its declaration's check(value); the Hero's images)
  for (const f of t?.settings || [])
    if (f?.check) out.push(...f.check(widget[f.key]).map((p) => `${name}: ${p}`));
  if (widget.motion !== undefined)
    out.push(...checkMotion(widget.motion).map((p) => `${name}: ${p}`));
  if (!t) {
    unknownType(name, widget.type); // an unknown type only warns (render skips it)
    return out;
  }
  if (widget.item !== undefined) bad('item', 'left out: its "source" says which item');
  if (widget.source !== undefined)
    out.push(...sourceProblems(widget.source, t).map((p) => `${name}: ${p}`));
  // a value can show the item's properties, as elements (../layout/elements.js): [{ t } | { property, format? }]
  const elementsShape = (key, v, type) => {
    v.forEach((p, k) => {
      const extra = Object.keys(p).filter((x) =>
        isPropertyElement(p) ? x !== 'property' && x !== 'format' : x !== 't',
      );
      if (extra.length || (isPropertyElement(p) && !NAME.test(p.property)))
        bad(
          `${key}.${k}`,
          '{ "t": "<text>" } or { "property": "<name>", "format"?: "… {value} …" }',
        );
      else if (
        p.format !== undefined &&
        !(typeof p.format === 'string' && p.format.includes('{value}'))
      )
        bad(`${key}.${k}.format`, 'a text with {value} in it');
    });
    if (!type) bad(key, "a list of its own (it can't show an item's properties)");
    else if (!isWhole(v) && !FORMAT_TYPES.includes(type))
      bad(
        key,
        'one property ([{ "property": "<name>" }]): only a text can mix text and properties',
      );
  };
  // the old { "bind": "<name>", "format" } (before elements) and elements' old { "field" }: the
  // new shape instead
  const oldBind = (v, key) => {
    if (isObject(v) && typeof v.bind === 'string') {
      bad(
        key,
        `elements now: [{ "property": "${v.bind}"${v.format ? `, "format": ${JSON.stringify(v.format)}` : ''} }] (not { "bind" })`,
      );
      return true;
    }
    const oldElement =
      Array.isArray(v) && v.find((p) => isObject(p) && typeof p.field === 'string' && !('t' in p));
    if (oldElement) {
      bad(key, `[{ "property": "${oldElement.field}" }] now (not { "field" })`);
      return true;
    }
    if (Array.isArray(v))
      v.forEach(
        (e, i) =>
          isObject(e) && Object.entries(e).forEach(([k, x]) => oldBind(x, `${key}.${i}.${k}`)),
      );
    return false;
  };
  const old = new Set([
    ...(t.settings || []).filter((f) => oldBind(widget[f.key], f.key)).map((f) => f.key),
    ...(t.config || [])
      .filter((c) => oldBind(widget.config?.[c.key], `config.${c.key}`))
      .map((c) => `config.${c.key}`),
  ]);
  for (const c of t.config || []) {
    const v = widget.config?.[c.key];
    if (isElements(v)) elementsShape(`config.${c.key}`, v, bindTypeOf(c, { config: true }));
  }
  for (const f of t.settings || []) {
    const v = widget[f.key];
    if (v === undefined || old.has(f.key)) continue;
    if (isElements(v)) {
      elementsShape(f.key, v, bindTypeOf(f));
      continue;
    }
    if (Array.isArray(v) && isObject(f.list))
      v.forEach((e, i) =>
        Object.entries(isObject(e) ? e : {}).forEach(([k, sv]) => {
          const sub = f.list[k];
          const type = (isObject(sub) ? sub.type : sub) || 'text';
          if (isElements(sv))
            elementsShape(`${f.key}.${i}.${k}`, sv, FORMAT_TYPES.includes(type) ? type : null);
          else if (type === 'link' && sv !== undefined && linkProblem(sv))
            bad(`${f.key}.${i}.${k}`, linkProblem(sv));
        }),
      );
    if (f.type === 'rich') continue; // a Text widget's body: its type's check (../text.js)
    if (!f.list) {
      if (typeof v !== storedAs(f.type)) bad(f.key, `a ${storedAs(f.type)}`);
    } else if (!Array.isArray(v)) bad(f.key, 'a list');
    else if (
      typeof f.list === 'string' ? !v.every((x) => typeof x === 'string') : !v.every(isObject)
    )
      bad(f.key, typeof f.list === 'string' ? 'a list of strings' : 'a list of objects');
  }
  if (t.check) out.push(...t.check(widget).map((p) => `${name}: ${p}`));
  if (t.warn) warnings.push(...t.warn(widget).map((p) => `${name}: ${p}`));
  if (widget.config === undefined) return out;
  if (!isObject(widget.config)) return [...out, `${name}: "config" must be an object`];
  const { missing } = widget.config;
  // every widget: Hide (default) | Show empty (./layout/missing.js); omitted means Hide
  if (missing !== undefined && missing !== 'hide' && missing !== 'show')
    bad('config.missing', '"hide" or "show"');
  const np = needsProblem(widget.config.needs);
  if (np) bad('config.needs', np);
  for (const c of t.config || []) {
    // its phone value (per layout: the editor's phone view), under its own key
    const pv = c.phone ? widget.config[c.phone.key] : undefined;
    if (pv !== undefined && !c.phone.options.some(([o]) => o === pv))
      bad(`config.${c.phone.key}`, `one of ${c.phone.options.map(([o]) => o).join(', ')}`);
    const v = widget.config[c.key];
    // list.check already names the replacement for arrangement "rows"
    if (c.key === 'arrangement' && v === 'rows') continue;
    if (v === undefined || (c.empty && v === '') || isElements(v) || old.has(`config.${c.key}`))
      continue;
    // a list in config (List custom items): shape is the type's check(), not a string
    if (c.list) continue;
    if (c.type === 'link') {
      const p = linkProblem(v);
      if (p) bad(`config.${c.key}`, p);
      continue;
    }
    if (typeof v !== (CONFIG_TYPES[c.type] || 'string'))
      bad(`config.${c.key}`, `a ${CONFIG_TYPES[c.type] || 'string'}`);
    // `also`: values a setting takes besides its options (a List's site templates, "tpl-…")
    else if (c.options && !c.options.some(([o]) => o === v) && !c.also?.(v))
      bad(`config.${c.key}`, `one of ${c.options.map(([o]) => o).join(', ')}`);
  }
  return out;
}

/**
 * images.json, the one image library: { alt?, credit?: { name, url?, source?, license? },
 * focal?: { x, y } (0–100, where to keep in view when cropped), and for R2 images
 * srcset: [{ key, w }], width, height, ... } per image. Content refers to images by path only.
 */
function checkImages(d) {
  return Object.entries(d).flatMap(([k, v]) => {
    if (!isObject(v)) return [`image "${k}" must be an object`];
    const out = optional(v, { alt: 'string', srcset: 'array' }).map((p) => `image "${k}": ${p}`);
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
    const pct = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
    if (v.focal !== undefined && !(isObject(v.focal) && pct(v.focal.x) && pct(v.focal.y)))
      out.push(`image "${k}": "focal" must be { "x", "y" } (0 to 100)`);
    if (Array.isArray(v.srcset) && !v.srcset.every((s) => isObject(s) && typeof s.key === 'string'))
      out.push(`image "${k}": every size in "srcset" needs a "key"`);
    return out;
  });
}

/**
 * Problems with one content file's data, [] when it's fine. file: "site.json", …
 * Every file is an object with "version": 1 (VERSION, src/render/files.js) first; a source's
 * list is its "items", redirects.json's "redirects", images.json's map "images".
 */
export function checkContent(file, data) {
  warnings.length = 0;
  if (!isObject(data)) return [`must be an object, not ${typeOf(data)}`];
  if (data.version !== VERSION) return [`"version" must be ${VERSION} (the content's shape)`];
  const notes = commentKeys(data);
  if (notes.length)
    return notes.map((k) => `"${k}": no comments in content (the README documents the shape)`);
  const defaults = storedDefaults(file, data);
  if (defaults.length) return defaults;
  const { version: _v, ...d } = data; // eslint-disable-line no-unused-vars
  if (sourceIdOf(file)) {
    if (d.items === undefined) return ['"items" is missing (a list, a JSON array)'];
    if (!Array.isArray(d.items))
      return [`"items" must be a list (a JSON array), not ${typeOf(d.items)}`];
    return d.items.flatMap((item, i) =>
      isObject(item) ? [] : [`item ${i + 1} must be an object`],
    );
  }
  if (schemaIdOf(file)) return checkSchema(d);
  if (file === REDIRECTS) return checkRedirects(d.redirects);
  if (file === SITE) return checkSite(d);
  if (file === THEME) return checkTheme(d);
  if (file === ANIMATIONS) return checkAnimations(d);
  if (file === HEADER) return checkHeader(d);
  if (file === STRINGS) {
    if (d.footer !== undefined)
      gone('"footer" is gone: the footer is footer.json, sections like a page');
    if (isObject(d.header) && d.header.clock !== undefined)
      gone(
        '"header.clock" is gone: the header no longer shows a clock. Remove "clock" from strings.json "header".',
      );
    // the groups of UI text (src/render/strings.js CORE_STRINGS): objects of strings
    return optional(d, Object.fromEntries(Object.keys(CORE_STRINGS).map((g) => [g, 'object'])));
  }
  if (file === IMAGES)
    return isObject(d.images) ? checkImages(d.images) : ['"images" must be an object'];
  if (docKindOf(file)) return checkDoc(file, d);
  if (templateIdOf(file)) return checkItemTemplate(d, templateIdOf(file));
  return [];
}

const ROLE = /^[a-z][a-z0-9-]*$/;

/**
 * An item template (content/templates/tpl-….json):
 *   { kind: "template", name, basedOn?, clickable?, preview?: { from?, columns? }, style?,
 *     sections: [ { id, height?, rows?, widgets: [...] } ] }
 * name: its name in a List's Template picker; clickable: false, the item is no link to its
 * page (left out: true); preview: the template editor's sample item (from: the source it
 * comes from) and the columns of the List it is previewed in (1–6); style: the item style
 * (widgets/list/item-style.js). Exactly one section (widgets/list/item-grid.js): its widgets
 * on the page grid, as a page section's, their values {property} elements; its height "auto" (left
 * out) or "custom" with rows.min. No "source" on a widget but an inner List's (the List gives
 * each copy its item).
 */
export function checkItemTemplate(d, id = '<template id>') {
  const out = [];
  if (d.kind !== 'template') out.push('"kind" must be "template"');
  if (typeof d.name !== 'string' || !d.name.trim())
    out.push('"name" must be a text (its name in the List\'s Template picker)');
  if (d.basedOn !== undefined && !isTemplateRef(d.basedOn))
    out.push(`"basedOn" must be a preset (${PRESET_FROM.join(', ')}) or a template id ("tpl-…")`);
  if (d.clickable !== undefined && typeof d.clickable !== 'boolean')
    out.push('"clickable" must be true or false');
  out.push(...previewProblems(d.preview));
  // retired by the template grid (step I): what replaced each
  for (const [k, msg] of Object.entries(RETIRED_TEMPLATE_KEYS))
    if (d[k] !== undefined) gone(`"${k}" is gone: ${msg}`);
  if (isObject(d.style)) {
    for (const [k, msg] of Object.entries(RETIRED_STYLE_KEYS))
      if (d.style[k] !== undefined) gone(`"style.${k}" is gone: ${msg}`);
    // the item's fill: the Role colors' (one fill), its value named for the move
    for (const k of FILL_STYLE_KEYS)
      if (d.style[k] !== undefined)
        gone(
          `"style.${k}" is gone: an item's fill (on hover too) is its template's Background in` +
            ` content/theme.json, "roleColors.<theme>.templates.${id}.background" (left out or` +
            ` "transparent": no fill, the section shows through). Remove "style.${k}"` +
            ` (it was ${JSON.stringify(d.style[k])})`,
        );
  }
  out.push(
    ...styleProblems(
      isObject(d.style)
        ? Object.fromEntries(
            Object.entries(d.style).filter(
              ([k]) => !RETIRED_STYLE_KEYS[k] && !FILL_STYLE_KEYS.includes(k),
            ),
          )
        : d.style,
    ),
  );
  const known = [
    'kind',
    'name',
    'basedOn',
    'clickable',
    'preview',
    ...Object.keys(RETIRED_TEMPLATE_KEYS),
    'style',
    'sections',
  ];
  for (const k of Object.keys(d))
    if (!known.includes(k)) out.push(`"${k}" is not a template key (${known.join(', ')})`);
  if (!Array.isArray(d.sections) || d.sections.length !== 1 || !isObject(d.sections[0])) {
    out.push('"sections" must be a list of exactly one section ({ id, widgets })');
    return out;
  }
  const s = d.sections[0];
  out.push(...itemSectionProblems(s));
  if (!Array.isArray(s.widgets) || !s.widgets.length) {
    out.push('sections.0.widgets must be a list of widgets');
    return out;
  }
  s.widgets.forEach((w, i) => out.push(...checkTemplateWidget(w, `sections.0.widgets.${i}`)));
  // the grid (widgets/list/item-grid.js): ids unique, links to a widget of the template, no loops
  const ws = s.widgets.filter(isObject);
  out.push(...linkProblems(ws));
  const seen = new Set([s.id]);
  for (const w of ws)
    if (typeof w.id === 'string' && seen.has(w.id)) out.push(`the id "${w.id}" is used twice`);
    else seen.add(w.id);
  out.push(...detailsProblems(d));
  return out;
}

/** The most columns a template is previewed in (a List's most). */
const PREVIEW_COLUMNS = 6;

/** A template's "preview": { from?: a source, columns?: 1–6 } (the template editor's only). */
function previewProblems(p) {
  if (p === undefined) return [];
  if (!isObject(p)) return ['"preview" must be an object { from?, columns? }'];
  const out = [];
  for (const k of Object.keys(p))
    if (k !== 'from' && k !== 'columns')
      out.push(`"preview.${k}" is not a preview key (from, columns)`);
  if (p.from !== undefined && (typeof p.from !== 'string' || !ROLE.test(p.from)))
    out.push('"preview.from" must be a source name (the source its sample item comes from)');
  if (
    p.columns !== undefined &&
    !(Number.isInteger(p.columns) && p.columns >= 1 && p.columns <= PREVIEW_COLUMNS)
  )
    out.push(`"preview.columns" must be a whole number from 1 to ${PREVIEW_COLUMNS}`);
  return out;
}

/**
 * A template's one section: an id, its height "auto" (left out) or "custom" with rows.min (an
 * item at least that tall); none of a page section's screen heights, width, on/off or phone
 * height (the List places and sizes the item).
 */
function itemSectionProblems(s) {
  const out = [];
  const at = 'sections.0';
  if (!isId(s.id, 'sec')) out.push(`${at}.id must be a section id like "sec-k3x9"`);
  for (const k of Object.keys(s))
    if (!['id', 'height', 'rows', 'widgets'].includes(k))
      out.push(
        `${at}.${k}: a template's section has only id, height ("auto" or "custom"), rows and widgets (the List places and sizes the item)`,
      );
  if (s.height !== undefined && s.height !== 'auto' && s.height !== 'custom')
    out.push(`${at}.height must be "auto" or "custom" (an item has no screen height)`);
  const min = s.rows?.min;
  if (s.rows !== undefined && (!isObject(s.rows) || Object.keys(s.rows).some((k) => k !== 'min')))
    out.push(`${at}.rows must be an object { min } (a custom height's rows)`);
  else if (s.height === 'custom' && !(whole(min, 1) && min <= MAX_MIN_ROWS))
    out.push(`${at}.rows.min must be a whole number of rows from 1 to ${MAX_MIN_ROWS}`);
  else if (s.rows !== undefined && s.height !== 'custom')
    out.push(`${at}.rows: left out unless the height is "custom"`);
  return out;
}

/** config.needs (./layout/missing.js): a list of property names; null when fine. */
function needsProblem(v) {
  if (v === undefined) return null;
  if (!Array.isArray(v) || !v.every((k) => typeof k === 'string' && NAME.test(k)))
    return 'a list of property names (["placeholder"])';
  return null;
}

/** A template widget's When a value is missing (left out = Inherit) and config.needs. */
function missingProblems(w, at) {
  const out = [];
  if (!isObject(w.config)) return out;
  const { missing, needs } = w.config;
  if (missing !== undefined && missing !== 'hide' && missing !== 'show')
    out.push(`${at}.config.missing must be "hide" or "show" (left out: Inherit)`);
  const np = needsProblem(needs);
  if (np) out.push(`${at}.config.needs must be ${np}`);
  return out;
}

/**
 * A template widget's links (its type's config entries of type 'link', a Button's): bound
 * elements, or a fixed link; a property inside "href" is refused.
 */
function templateLinkProblems(w, def, at) {
  const out = [];
  for (const c of def.config || []) {
    if (c.type !== 'link') continue;
    const link = isObject(w.config) ? w.config[c.key] : undefined;
    if (link === undefined || isElements(link)) continue;
    const key = `${at}.config.${c.key}`;
    if (isObject(link) && (isElements(link.href) || isObject(link.href)))
      out.push(
        `${key}: a property goes in the link itself: write "${c.key}": [{ "property": "url" }], not { "href": … }`,
      );
    else {
      const p = linkProblem(link);
      if (p) out.push(`${key} must be ${p}`);
    }
  }
  return out;
}

/**
 * Keys only some types have on an item template, each declared there: a Text's "join"
 * (inTemplate.join), a Button's "itemLink" (an inTemplate.fields row). Another type's is a problem.
 */
const TEMPLATE_ONLY_KEYS = {
  join: {
    takes: (def) => def.inTemplate?.join === true,
    valid: (v) => typeof v === 'string',
    only: "only a text's, a text (its first line's properties joined by it)",
  },
  itemLink: {
    takes: (def) => (def.inTemplate?.fields || []).some((f) => f.key === 'itemLink'),
    valid: (v) => v === true,
    only: "only a button's, true (it opens the item's page)",
  },
};

/** Template keys retired by the template grid (step I), and what replaced each. */
const RETIRED_TEMPLATE_KEYS = {
  opens:
    'a "details" widget (Summary and details) on the template: its "config.template" holds the details, "config.several" is "opens.several"',
  imageFirst: 'the image\'s place is its own "layout" on the template\'s grid',
};
/** An item template's old fill keys: its Role colors' Background is its one fill now. */
const FILL_STYLE_KEYS = ['background', 'hoverBackground'];
/** Item style keys the template grid took over. */
const RETIRED_STYLE_KEYS = {
  padding: "the space inside an item is the template's grid: place the widgets where they go",
  spacing: 'the space between widgets is their rows on the template\'s grid (or a link\'s "gap")',
  imageRatio: 'the image widget\'s own size: "size": "aspect" with "aspect": "4:5"',
  imageFit: 'the image widget\'s own fit ("box")',
  imagePlacement: 'the image widget\'s "layout" (above, beside: where you place it)',
  textOverImage: 'place the text over the image on the grid (a higher "layer")',
  align: "each text widget's own alignment",
  titleSize: "the title text widget's own style",
};

/**
 * One widget of an item template at `at`: its problems. What a type adds is declared on it
 * (src/widgets/index.js): a template-only type's own check and keys (Summary and details), its
 * inTemplate.check (an inner List's source and settings, a Text's one line), whether it takes a
 * source there (inTemplate.source) and its template-only keys (TEMPLATE_ONLY_KEYS).
 */
function checkTemplateWidget(w, at) {
  const out = [];
  if (!isObject(w)) return [`${at} must be an object`];
  if (RETIRED_TEMPLATE_WIDGETS[w.type]) return [`${at}: ${RETIRED_TEMPLATE_WIDGETS[w.type]}`];
  if (w.details !== undefined)
    gone(
      `${at}.details is gone: the details are a template of their own, named by a "details" widget's "config.template"`,
    );
  const def = widgetType(w.type);
  if (def?.templateOnly) {
    out.push(...(def.check?.(w, at) || []));
    if (!isId(w.id, 'wdg')) out.push(`${at}: "id" must be a widget id like "wdg-7qpa"`);
    // its place has a height as any widget's (Rows: an item at least that tall): the one check
    out.push(...gridProblems(w).map((p) => `${at}: ${p}`));
    const keys = def.inTemplate?.keys || [];
    const extra = Object.keys(w).filter((k) => !keys.includes(k));
    if (extra.length)
      out.push(
        `${at}: ${def.label} has only ${keys.slice(0, -1).join(', ')} and ${keys.at(-1)} (not ${extra.join(', ')})`,
      );
    return out;
  }
  if (RETIRED_WIDGETS[w.type]) return [`${at}: ${RETIRED_WIDGETS[w.type]}`];
  if (!def) {
    // only a warning, as on a page and in the footer: the render skips it
    unknownType(at, w.type);
    return out;
  }
  if (w.source !== undefined && !def.inTemplate?.source)
    out.push(`${at}: no "source" in a template: the List gives each copy its item`);
  out.push(...(def.inTemplate?.check?.(w, at, { gone }) || []));
  // on the grid, as a page's widget: the one grid check (layout, size, aspect, layer, box,
  // place, scale, config.enabled)
  if (!isId(w.id, 'wdg')) out.push(`${at}: "id" must be a widget id like "wdg-7qpa"`);
  out.push(...gridProblems(w).map((p) => `${at}: ${p}`));
  if (w.role !== undefined && (typeof w.role !== 'string' || !ROLE.test(w.role)))
    out.push(`${at}.role must be a name in lowercase letters, digits and "-"`);
  for (const [k, rule] of Object.entries(TEMPLATE_ONLY_KEYS))
    if (w[k] !== undefined && (!rule.takes(def) || !rule.valid(w[k])))
      out.push(`${at}.${k}: ${rule.only}`);
  out.push(...missingProblems(w, at), ...templateLinkProblems(w, def, at));
  if (w.grow !== undefined)
    gone(
      `${at}.grow is gone (Fill the space): give the widget the columns it fills (its "layout")`,
    );
  if (def.warn) warnings.push(...def.warn(w).map((p) => `${at} (${def.label}): ${p}`));
  return out;
}

/** Keys starting with "_" (comments), anywhere in the data: their paths. */
function commentKeys(v, at = '') {
  if (Array.isArray(v)) return v.flatMap((x, i) => commentKeys(x, `${at}${at ? '.' : ''}${i}`));
  if (!isObject(v)) return [];
  return Object.entries(v).flatMap(([k, x]) => {
    const p = `${at}${at ? '.' : ''}${k}`;
    return k.startsWith('_') ? [p] : commentKeys(x, p);
  });
}

/** Throws "content/<file>: <problems>" when the data doesn't fit. */
export function assertContent(file, data) {
  const problems = checkContent(file, data);
  if (problems.length) throw new Error(`${contentPath(file)}: ${problems.join('; ')}`);
}
