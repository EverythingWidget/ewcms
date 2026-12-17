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
import { storedDefaults } from './defaults.js';
import {
  ANIMATIONS,
  HEADER,
  LANG_HEADER,
  LANG_ROUTES,
  LANG_SITE,
  IMAGES,
  ROUTES,
  SITE,
  STRINGS,
  THEME,
  VERSION,
  isParamName,
  isSlug,
  docKindOf,
  schemaIdOf,
  sourceIdOf,
  contentPath,
  templateIdOf,
  isSyncedId,
  isSyncedRef,
  syncedFile,
  FOOTER,
} from './files.js';
import { CORE_STRINGS } from './strings.js';
import { checkTheme } from './theme.js';
import { checkSchema } from './schemas.js';
import { WIDGET_TYPES } from '../widgets/index.js';
import {
  COLS,
  HEIGHTS,
  MAX_MIN_ROWS,
  WIDTHS,
  nameProblems,
  sectionAnchor,
  spaceRows,
} from './layout/index.js';
import { linkProblems } from './layout/links.js';
import { overlaps } from './layout/overlap.js';
import { isId, idWant } from './layout/ids.js';
import { linkProblem } from './hrefs.js';
import { checkMotion } from './layout/motion.js';
import { checkBackdrop } from './backdrop.js';
import { backgroundOf, backgroundProblems } from './layout/background.js';
import { propertyTypeOf } from './layout/bindings.js';
import { isPropertySegment, isSegments, isWhole, NAME } from './layout/segments.js';
import { FORMAT_TYPES, storedAs } from './property-types.js';
import { isObject, unsafeImageValue } from './is.js';
import { checkPagePalette, roleColorsProblems } from './colors.js';
import { jsonError } from './json-error.js';
import {
  typeOf,
  optional,
  checkSite,
  checkHeader,
  checkLangHeader,
  checkLangSite,
  checkLangRoutes,
  checkRoutes,
  routeChecks,
  menuLabelProblems,
  labelIdProblems,
  listedFolderProblems,
  languageFolderWarnings,
  checkAnimations,
  checkImages,
} from './check-files.js';
import { checkItemTemplate } from '../widgets/list/template-check.js';
import {
  gridProblems,
  needsProblem,
  unknownKeyProblems,
  unknownType,
  checkOnly,
  checkProblems,
  unfinishedProblems,
  warnings,
  whole,
  widgetKeyProblems,
} from './check-helpers.js';

export {
  routeChecks,
  menuLabelProblems,
  labelIdProblems,
  listedFolderProblems,
  languageFolderWarnings,
  checkItemTemplate,
};

/**
 * JSON.parse with the file and the line and column of the mistake in the error. The mistake is
 * found by json-error.js, not read from the engine's message (Node and Bun word it differently).
 */
export function parseContent(text, file) {
  try {
    return JSON.parse(text);
  } catch (err) {
    const at = jsonError(text);
    const why = at ? `${at.message} (line ${at.line}, column ${at.column})` : err.message;
    throw new Error(`${contentPath(file)}: invalid JSON, ${why}`, { cause: err });
  }
}

/** A page's search and share meta (src/render/seo.js). */
function checkMeta(meta) {
  if (!isObject(meta)) return [];
  return [
    ...optional(meta, {
      title: 'string',
      description: 'string',
      socialImage: 'string',
      canonical: 'string',
      noindex: 'boolean',
    }).map((p) => `meta: ${p}`),
    // a path or URL (docs/seo.md): anything else would be glued onto the site URL
    ...(typeof meta.canonical === 'string' &&
    meta.canonical &&
    !/^(\/(?!\/)|https:\/\/)/.test(meta.canonical)
      ? ['meta: "canonical" must be a path starting with "/" or an https:// URL']
      : []),
  ];
}

/**
 * A document (src/render/files.js docKindOf): its sections, and what its file has: a page its
 * "kind": "page", id, meta, backdrop, transition and main; the footer only sections (no "kind").
 */
function checkDoc(file, d) {
  const kind = docKindOf(file);
  const out = optional(d, { sections: 'array' });
  if (kind === 'synced') return checkSynced(d);
  if (kind === 'footer') {
    for (const k of Object.keys(d))
      if (k !== 'sections') out.push(`"${k}" must be left out: the footer has only "sections"`);
    if (Array.isArray(d.sections) && d.sections.some(isSyncedRef))
      out.push('a synced section goes on a page, not in the footer');
    return [...out, ...checkSections(d.sections)];
  }
  out.push(
    ...unknownKeyProblems(
      d,
      [
        'kind',
        'id',
        'curtainText',
        'view',
        'meta',
        'backdrop',
        'transition',
        'main',
        'ownPage',
        'palette',
        'sections',
        // refused with their own message
        'customCode',
        'grid',
      ],
      'page key',
    ),
  );
  if (d.kind !== 'page') out.push('"kind" must be "page" (a page file)');
  out.push(...optional(d, { meta: 'object' }), ...checkMeta(d.meta), ...checkBackdrop(d.backdrop));
  if (d.customCode !== undefined)
    out.push(
      '"customCode" must be left out: Custom code is site-wide (Site settings, content/site.json), not per page. Remove "customCode".',
    );
  // its own palette (the page's Style tab: colors.js pagePaletteOf); left out, the site's
  out.push(...checkPagePalette(d.palette));
  // its stable id: what links point at (its folder, the URL, can change)
  if (!isId(d.id, 'pag')) out.push(`"id" must be ${idWant('pag', d.id)}`);
  // the grid is always COLS (120) columns: not stored
  if (d.grid !== undefined) out.push(`"grid" must be left out: the page grid is always ${COLS}`);
  // its page transition: none (the site's curtain) or { curtain: "off" } (no curtain)
  const t = d.transition;
  if (t !== undefined && !(isObject(t) && t.curtain === 'off' && Object.keys(t).length === 1))
    out.push('"transition" must be { "curtain": "off" } or left out (the site\'s curtain)');
  if (d.main !== undefined && !isId(d.main, 'wdg'))
    out.push(`"main" must be the id of one of its widgets, ${idWant('wdg', d.main)}`);
  if (d.ownPage !== undefined && d.ownPage !== false)
    out.push('"ownPage" must be false (its URL opens its first sub page) or left out');
  return [...out, ...checkSections(d.sections)];
}

/**
 * A synced section's file (content/en/synced/sy-….json, files.js): { kind: "synced", name,
 * sections: [ exactly one section ] }, the section checked as a page's (it can't be a reference).
 */
function checkSynced(d) {
  const out = [];
  if (d.kind !== 'synced') out.push('"kind" must be "synced"');
  if (typeof d.name !== 'string' || !d.name.trim())
    out.push('"name" must be a text (its name in the pages list and the Add section dialog)');
  for (const k of Object.keys(d))
    if (!['kind', 'name', 'sections'].includes(k))
      out.push(`"${k}" is not a synced section key (kind, name, sections)`);
  if (!Array.isArray(d.sections) || d.sections.length !== 1 || !isObject(d.sections[0]))
    return [...out, '"sections" must be a list of exactly one section ({ id, widgets })'];
  if (isSyncedRef(d.sections[0]))
    return [...out, "section 1: a synced section can't be a reference to another one"];
  return [...out, ...checkSections(d.sections)];
}

/**
 * A page's reference to a synced section: { id, synced, enabled? } and nothing else (a synced
 * section has no per-page changes but its place and Hide / Show: anything else means Detach).
 */
function checkSyncedRef(s, at) {
  const where = `section ${at + 1}`;
  const out = [];
  if (!isId(s.id, 'sec')) out.push(`${where}: "id" must be ${idWant('sec', s.id)}`);
  if (!isSyncedId(s.synced)) out.push(`${where}: "synced" must be ${idWant('sy', s.synced)}`);
  if (s.enabled !== undefined && s.enabled !== false)
    out.push(`${where}: "enabled" must be false (hidden on this page) or left out`);
  for (const k of Object.keys(s))
    if (!['id', 'synced', 'enabled'].includes(k))
      out.push(
        `${where}: "${k}" must be left out: a synced section has only id, synced and enabled on a page (Detach it to change it here)`,
      );
  return out;
}

/**
 * The references to synced sections that point at none (`files`: every content file by path, as
 * the store and readContentDir have them): "<page file>: section N: synced section "sy-…" does not
 * exist". The one check that needs more than one file.
 */
export function syncedRefProblems(files) {
  const out = [];
  for (const [file, d] of Object.entries(files || {})) {
    if (docKindOf(file) !== 'page' || !Array.isArray(d?.sections)) continue;
    d.sections.forEach((s, at) => {
      if (isSyncedRef(s) && isSyncedId(s.synced) && !files[syncedFile(s.synced)])
        out.push(
          `${contentPath(file)}: section ${at + 1}: synced section "${s.synced}" does not exist`,
        );
    });
  }
  return out;
}

/**
 * Ids and anchors across the files one published page is made of: the page's own, its synced
 * sections' and the footer's are one HTML document, so a widget id or a section name (its #anchor)
 * used in two of them clashes (the build only warns for the anchor). Within one file the checks
 * of its own sections say it. `files`: every content file by path. Messages name the second file.
 */
export function idClashes(files) {
  const out = [];
  const told = new Set();
  const toldIds = new Set();
  const footer = files?.[FOOTER];
  for (const [file, page] of Object.entries(files || {})) {
    if (docKindOf(file) !== 'page' || !Array.isArray(page?.sections)) continue;
    // [file, its ids, its anchors]: the page, then each synced section it shows, then the footer
    const parts = [[file, [], []]];
    const add = (part, s, own) => {
      if (own && s?.id) part[1].push(s.id);
      for (const w of Array.isArray(s?.widgets) ? s.widgets : []) if (w?.id) part[1].push(w.id);
      const a = sectionAnchor(s);
      if (a) part[2].push(a);
    };
    for (const s of page.sections) {
      if (!isSyncedRef(s)) add(parts[0], s, true);
      else {
        if (s.id) parts[0][1].push(s.id);
        const sf = syncedFile(s.synced);
        const own = files[sf]?.sections?.[0];
        if (own && !parts.some((p) => p[0] === sf)) {
          parts.push([sf, [], []]);
          add(parts.at(-1), own, false);
        }
      }
    }
    if (Array.isArray(footer?.sections)) {
      parts.push([FOOTER, [], []]);
      for (const s of footer.sections) add(parts.at(-1), s, true);
    }
    const seen = [new Map(), new Map()]; // id -> file, anchor -> file
    for (const part of parts)
      [part[1], part[2]].forEach((list, k) => {
        for (const value of new Set(list)) {
          const first = seen[k].get(value);
          if (first === undefined) seen[k].set(value, part[0]);
          else if (first !== part[0] && !told.has(`${k}|${value}|${first}|${part[0]}`)) {
            told.add(`${k}|${value}|${first}|${part[0]}`);
            out.push(
              k === 0
                ? `${contentPath(part[0])}: the id "${value}" is also used in ${contentPath(first)}: a page, its synced sections and the footer are one document, so give one of them a new id`
                : `${contentPath(part[0])}: a section's name makes the anchor #${value}, which ${contentPath(first)} has too (they are on one page): rename one of the sections`,
            );
            if (k === 0) toldIds.add(value);
          }
        }
      });
  }
  out.push(...languageIdClashes(files, toldIds));
  return out;
}

const STORED_ID = /^(pag|sec|wdg|tpl|sy|mn)-[a-z0-9]+$/;

/** Every stored id (an "id" key with a pag-/sec-/wdg-/tpl-/sy-/mn- prefix) anywhere in a file. */
function storedIds(value, out = new Set()) {
  if (Array.isArray(value)) for (const v of value) storedIds(v, out);
  else if (value && typeof value === 'object') {
    if (typeof value.id === 'string' && STORED_ID.test(value.id)) out.add(value.id);
    for (const v of Object.values(value)) if (v && typeof v === 'object') storedIds(v, out);
  }
  return out;
}

/**
 * Ids across every file of one language (#176): a page, section, widget, template, synced section
 * or menu item id names one thing in the language's pages, footer, header, templates and synced
 * sections, so the editor's `form=<id>` finds it. `files` is one language's files, so the same id
 * in another language folder (a translation, #164) is no clash. Ids `skip` names are told already.
 */
function languageIdClashes(files, skip = new Set()) {
  const out = [];
  const first = new Map();
  for (const [file, data] of Object.entries(files || {})) {
    if (file.startsWith('sources/')) continue;
    for (const id of storedIds(data)) {
      const was = first.get(id);
      if (was === undefined) first.set(id, file);
      else if (!skip.has(id)) {
        skip.add(id);
        out.push(
          `${contentPath(file)}: the id "${id}" is also used in ${contentPath(was)}: an id is used once across all files of a language, so give one of them a new id`,
        );
      }
    }
  }
  return out;
}

/** The pages (their files) that show synced section `id`, sorted. */
export const syncedUsers = (files, id) =>
  Object.keys(files || {})
    .filter(
      (f) => docKindOf(f) === 'page' && (files[f]?.sections || []).some((s) => s?.synced === id),
    )
    .sort();

/** A document's sections: each one, their names, links and ids. */
function checkSections(sections) {
  const out = [];
  if (!Array.isArray(sections)) return out;
  out.push(
    ...sections.flatMap((s, at) => (isSyncedRef(s) ? checkSyncedRef(s, at) : checkSection(s, at))),
  );
  // the same synced section twice on one page: its widget ids and anchor would clash
  const shown = new Set();
  sections.forEach((s, at) => {
    if (!isSyncedRef(s)) return;
    if (shown.has(s.synced))
      out.push(`section ${at + 1}: synced section "${s.synced}" is on this page twice`);
    shown.add(s.synced);
  });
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
function checkSection(s, at) {
  const where = `section ${at + 1}`;
  if (!isObject(s)) return [`${where} must be an object`];
  const out = [];
  const bad = (key, want) => out.push(`${where}: "${key}" must be ${want}`);
  if (!isId(s.id, 'sec')) bad('id', idWant('sec', s.id));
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
  if (s.spaceBelow !== undefined && spaceRows(s.spaceBelow) === null)
    bad('spaceBelow', 'a whole number of rows from 0 to 999 (the space under the section)');
  out.push(...roleColorsProblems(s.roleColorsName).map((p) => `${where}: ${p}`));
  out.push(...backgroundProblems(s.background).map((p) => `${where}: ${p}`));
  if (s.enabled !== undefined && typeof s.enabled !== 'boolean') bad('enabled', 'true or false');
  out.push(
    ...unknownKeyProblems(
      s,
      [
        'id',
        'name',
        'height',
        'rows',
        'phone',
        'width',
        'spaceBelow',
        'roleColorsName',
        'background',
        'enabled',
        'widgets',
      ],
      'section setting',
    ).map((p) => `${where}: ${p}`),
  );
  if (!Array.isArray(s.widgets)) return [...out, `${where}: "widgets" must be a list`];
  // a negative layer (the editor's Send to back) sits under the section's background layer
  if (backgroundOf(s))
    s.widgets.forEach((w, j) => {
      if (Number.isInteger(w?.layer) && w.layer < 0)
        out.push(
          `${where}, widget ${j + 1}: "layer" ${w.layer} puts the widget behind the section's background: use 0 or more`,
        );
    });
  // widgets on the same cells: allowed (layers, a negative gap), so only a warning
  for (const o of overlaps(s.widgets))
    warnings.push(
      `${where}: widgets "${o.a}" and "${o.b}" overlap on the ${o.grid} grid (${span('row', o.rows)}, ${span('column', o.cols)}): move one, or link one under the other`,
    );
  return [
    ...out,
    ...s.widgets.flatMap((widget, j) => checkWidget(widget, `${where}, widget ${j + 1}`)),
  ];
}

/** "rows 1–4", or "row 3" for one. */
const span = (name, [first, last]) =>
  first === last ? `${name} ${first}` : `${name}s ${first}–${last}`;

/** Does a property segment's default fit its setting's bind type (propertyTypeOf)? */
const defaultFits = (d, type) =>
  type === 'images'
    ? Array.isArray(d) && d.every((x) => typeof x === 'string')
    : type === 'link'
      ? typeof d === 'string' || (isObject(d) && !linkProblem(d))
      : typeof d === storedAs(type);

const IMAGE_VALUE = 'an image path or URL without quotes, spaces or "<"';

/** A widget's "source" (layout/source.js) against its type: list widgets All, others Item. */
function sourceProblems(src, t) {
  const SHAPE =
    '"source" must be { "mode": "item", "from", "id" }, { "mode": "all", "from" } or { "mode": "url", "where" } (its list: the route\'s source)';
  if (!isObject(src)) return [SHAPE];
  const keys = { item: ['from', 'id'], all: ['from'], url: ['where'] }[src.mode];
  if (!keys || (src.mode !== 'url' && !isSlug(src.from))) return [SHAPE];
  if (src.mode === 'all' && src.where !== undefined)
    return [
      '"source.where" is only for "mode": "url": to show only some items of the source, write "config.showOnly": { "property": "<name>", "value": "<value>" }',
    ];
  if (Object.keys(src).some((k) => !['mode', ...keys].includes(k))) return [SHAPE];
  if (src.mode === 'all' && !t.list)
    return ['"source": "all" is for list widgets (Item: one item)'];
  if (src.mode === 'item' && t.list) return ['"source": "item" is for one item (a list: "all")'];
  if (src.mode === 'item' && !isSlug(src.id))
    return ['"source.id" must be an item id ("noor-vermeer")'];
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

export const contentWarnings = () => [...warnings];
/** The last checkContent's problems that only `ewcms check` refuses (check-helpers.js checkProblems). */
export const checkOnlyProblems = () => [...checkProblems];
function checkWidget(widget, where) {
  if (!isObject(widget)) return [`${where} must be an object`];
  if (typeof widget.type !== 'string') return [`${where} needs a "type"`];
  const t = WIDGET_TYPES[widget.type];
  const name = t ? `${where} (${t.label})` : where;
  const out = [];
  const bad = (key, want) => out.push(`${name}: "${key}" must be ${want}`);
  if (!isId(widget.id, 'wdg')) bad('id', idWant('wdg', widget.id));
  out.push(...gridProblems(widget).map((p) => `${name}: ${p}`));
  out.push(...widgetKeyProblems(widget).map((p) => `${name}: ${p}`));
  // a setting's own check of its value (its declaration's check(value); the Hero's images)
  for (const f of t?.settings || [])
    if (f?.check) out.push(...f.check(widget[f.key]).map((p) => `${name}: ${p}`));
  if (widget.motion !== undefined)
    out.push(...checkMotion(widget.motion).map((p) => `${name}: ${p}`));
  if (!t) {
    unknownType(name, widget.type); // the render skips it: only the check refuses it
    return out;
  }
  checkOnly(name, [...unfinishedProblems(widget), ...(t.unfinished?.(widget) || [])]);
  if (widget.item !== undefined) bad('item', 'left out: its "source" says which item');
  if (widget.source !== undefined)
    out.push(...sourceProblems(widget.source, t).map((p) => `${name}: ${p}`));
  // a value can show the item's properties, as segments (../layout/segments.js): [{ t } | { property, format? }]
  const segmentsShape = (key, v, type) => {
    v.forEach((p, k) => {
      const extra = Object.keys(p).filter((x) =>
        isPropertySegment(p) ? !['property', 'format', 'default'].includes(x) : x !== 't',
      );
      if (extra.length || (isPropertySegment(p) && !NAME.test(p.property)))
        bad(
          `${key}.${k}`,
          '{ "t": "<text>" } or { "property": "<name>", "format"?: "… {value} …", "default"?: <value> }',
        );
      else if (p.default !== undefined && !defaultFits(p.default, isWhole(v) ? type : 'text'))
        bad(`${key}.${k}.default`, `a value of its setting (${isWhole(v) ? type : 'text'})`);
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
  // the old { "bind": "<name>", "format" } (before segments) and segments' old { "field" }: the
  // new shape instead
  const oldBind = (v, key) => {
    if (isObject(v) && typeof v.bind === 'string') {
      bad(
        key,
        `segments now: [{ "property": "${v.bind}"${v.format ? `, "format": ${JSON.stringify(v.format)}` : ''} }] (not { "bind" })`,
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
    if (isSegments(v)) segmentsShape(`config.${c.key}`, v, propertyTypeOf(c, { config: true }));
  }
  for (const f of t.settings || []) {
    const v = widget[f.key];
    if (v === undefined || old.has(f.key)) continue;
    if (isSegments(v)) {
      segmentsShape(f.key, v, propertyTypeOf(f));
      continue;
    }
    if (Array.isArray(v) && isObject(f.list))
      v.forEach((e, i) =>
        Object.entries(isObject(e) ? e : {}).forEach(([k, sv]) => {
          const sub = f.list[k];
          const type = (isObject(sub) ? sub.type : sub) || 'text';
          if (isSegments(sv))
            segmentsShape(`${f.key}.${i}.${k}`, sv, FORMAT_TYPES.includes(type) ? type : null);
          else if (type === 'link' && sv !== undefined && linkProblem(sv))
            bad(`${f.key}.${i}.${k}`, linkProblem(sv));
          // an image value is written into <img src/srcset>, like a source item's image
          else if (type === 'image' && typeof sv === 'string' && unsafeImageValue(sv))
            bad(`${f.key}.${i}.${k}`, IMAGE_VALUE);
        }),
      );
    if (f.type === 'rich') continue; // a Text widget's body: its type's check (../text.js)
    if (!f.list) {
      if (typeof v !== storedAs(f.type)) bad(f.key, `a ${storedAs(f.type)}`);
      // an image value is written into <img src/srcset>, like a source item's image
      else if (f.type === 'image' && unsafeImageValue(v)) bad(f.key, IMAGE_VALUE);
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
    if (v === undefined || (c.empty && v === '') || isSegments(v) || old.has(`config.${c.key}`))
      continue;
    // a list in config (List custom items): shape is the type's check(), not a string
    if (c.list) continue;
    if (c.type === 'link') {
      const p = linkProblem(v, c.newTab ? ['newTab'] : []);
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
 * Problems with one content file's data, [] when it's fine. file: "site.json", …
 * Every file is an object with "version": 1 (VERSION, src/render/files.js) first; a source's
 * list is its "items", images.json's map "images".
 */
export function checkContent(file, data) {
  warnings.length = 0;
  checkProblems.length = 0;
  if (!isObject(data)) return [`must be an object, not ${typeOf(data)}`];
  if (data.version !== VERSION) return [`"version" must be ${VERSION} (the content's shape)`];
  const notes = commentKeys(data);
  if (notes.length)
    return notes.map((k) => `"${k}": no comments in content (docs/content.md documents the shape)`);
  const defaults = storedDefaults(file, data);
  const { version: _v, ...d } = data; // eslint-disable-line no-unused-vars
  const rest = checkRest(file, d);
  return [...defaults, ...rest];
}

function checkRest(file, d) {
  if (sourceIdOf(file)) {
    if (d.items === undefined) return ['"items" is missing (a list, a JSON array)'];
    if (!Array.isArray(d.items))
      return [`"items" must be a list (a JSON array), not ${typeOf(d.items)}`];
    return d.items.flatMap((item, i) =>
      isObject(item) ? [] : [`item ${i + 1} must be an object`],
    );
  }
  if (schemaIdOf(file)) return checkSchema(d);
  if (file === ROUTES) return checkRoutes(d);
  if (file === SITE) return checkSite(d);
  if (file === THEME) return checkTheme(d);
  if (file === ANIMATIONS) return checkAnimations(d);
  if (file === HEADER) return checkHeader(d);
  if (file === LANG_HEADER) return checkLangHeader(d);
  if (file === LANG_SITE) return checkLangSite(d);
  if (file === LANG_ROUTES) return checkLangRoutes(d);
  if (file === STRINGS) {
    // the groups of UI text (src/render/strings.js CORE_STRINGS): objects of strings
    return optional(d, Object.fromEntries(Object.keys(CORE_STRINGS).map((g) => [g, 'object'])));
  }
  if (file === IMAGES)
    return isObject(d.images) ? checkImages(d.images) : ['"images" must be an object'];
  if (docKindOf(file)) return checkDoc(file, d);
  if (templateIdOf(file)) return checkItemTemplate(d);
  return [];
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
