/**
 * The layout engine: every page is a list of sections, each a grid of 120 square cells wide,
 * holding widgets
 * ("sections" in its file, content/en/pages/pag-<id>.json):
 *
 *   { "id": "sec-k3x9", "name": "Our people",
 *     "widgets": [{ "id": "wdg-7qpa", "type": "heading", "title": "People",
 *                  "layout": { "base": { "col": 13, "row": 4 } } }] }
 *
 * Every page is on the one grid of COLS (120) columns (not stored). An area's defaults are left
 * out (col 1, row 1, a span to the last column; no "layout": full width at row 1).
 *
 * The square grid: a section's content width is split into COLS (120) columns of one cell
 * size, --cell = width / 120, and every row is one cell tall, so every cell is exactly square
 * (no gaps either way). src/client/modules/rows.js measures the width at runtime and sets
 * --cell on the section (a ResizeObserver and the window's resize keep it current);
 * _layout.scss has a CSS-only first guess from 100vw. Phones (below 760px) use MCOLS (60)
 * square cells of their own: every widget is on that grid, at its own phone area or else
 * stacked full width in reading order (grid.js phoneStack; an Auto one pushes the rest down).
 *
 * A section:
 *   name     optional: its anchor, slugified into its HTML id ("Our people" -> id="our-people",
 *            so /page/#our-people scrolls to it, below the header); unique on its page
 *   height   'custom': exactly `rows.min` rows of square cells, its widgets at their rows from
 *            the top (not centred), the rows below the last widget empty space, more only when
 *            its content needs more; on phones half as many, rounded up, as a widget's desktop
 *            area is halved there | or a minimum, its rows centred: 'auto' (its
 *            content: its rows) | 'third' | 'half' | 'full' (a third, half or all of the
 *            screen's height, svh). Its rows are always down to its lowest widget
 *            (uniform square cells); a taller section centres them vertically, and content
 *            taller than the minimum makes it taller. The space above a section is the
 *            site's, in grid rows (theme.json layout.sectionSpace, on phones
 *            layout.sectionSpacePhone: ./space.js); a section has none of its own (more
 *            above one: empty rows above its widgets). That padding is N times the
 *            section's --cell. It is not applied to the first visible section of a page
 *            (that one already starts under the header); it is applied to the first footer
 *            section. Empty rows above a widget or below a custom height add to it.
 *   width    'contained': inside the page's side margins | 'full': edge to edge
 *   enabled  false: off: not on the public page at all; in the editor's preview rendered hidden
 *            (so it can be turned on live)
 * A widget (its content: src/widgets/index.js):
 *   layout   { base, phone? }: where it sits. base: { col, span, row, rows?, link? }: its
 *            grid area (columns 1-120, rows (cells) from 1) and its link. phone (optional,
 *            below 760px): any of the same keys over the phone grid of 60 columns: an area of
 *            its own and its phone link (without either: stacked full width in reading order,
 *            grid.js phoneStack). `rows` is stored only for size "aspect" / "rows";
 *            an auto widget's rows are measured on the page (rows.js, ./flow.js).
 *   box      'fit' | 'fill', place: its content box in it (./place.js)
 *   size     'auto' (default): as tall as its content | 'aspect': as tall as its columns'
 *            width × `aspect` ("4:5", "16:9", any "w:h") | 'rows': exactly its base rows (fixed)
 *   link     (in base / phone) optional { to, gap }: it follows widget `to` of its section, its
 *            top `gap` cells below that widget's bottom (negative: overlapping); without one it
 *            is free, at its row whatever the widgets above do (./links.js)
 *   scale    optional { on, adjust }: a text widget's text in cells (./type.js)
 *   layer    its layer when widgets overlap (higher is in front; the Layer buttons)
 *   motion   optional { animation, ...timing }: its animation from the library and its own timing
 *            (./motion.js)
 *   item     optional { source, slug }: the source item its bound settings show (./bindings.js;
 *            on a [param] page they show the page's item without one)
 * Positions become CSS variables on the elements; src/client/styles/_layout.scss lays them out.
 */
import { esc, ed, editRef, editable, setEditable, slugify, warnOnce } from '../helpers.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { newId } from './ids.js';
import { motionAttrs } from './motion.js';
import { keysOf, missingOf, resolveWidget } from './bindings.js';
import { hideMissing, missingState } from './missing.js';
import { isElements } from './elements.js';
import { widgetItems } from './source.js';
import { COLS, baseOf, phoneAreaOf, placeOf, setBase } from './grid.js';
import { linkOf, settledAreas } from './links.js';
import { scaledToFit } from './type.js';
import { placeClass, placeVars } from './place.js';
import { backgroundClass, backgroundVars, renderBackground } from './background.js';
import { contentPath, FOOTER } from '../files.js';
import { withRoleColors } from '../colors.js';

export {
  COLS,
  MCOLS,
  fitRows,
  halfArea,
  hasPhoneArea,
  phoneAreaOf,
  phoneStack,
  placeOf,
  baseOf,
  phoneOf,
  setBase,
  setPhone,
  storesRows,
} from './grid.js';
export { clampSpaceRows, siteSectionSpaceOf, siteSectionSpacePhoneOf, spaceRows } from './space.js';
export { linkOf, linkProblems, makesLoop, settledAreas } from './links.js';
export {
  autoFollowLink,
  autoFollowUnder,
  isFlushUnder,
  pickFlushLeader,
  sharedColumns,
} from './auto-follow.js';
/** A section's minimum height: its content, or a third, a half or all of the screen's. */
export const HEIGHTS = ['custom', 'auto', 'third', 'half', 'full'];
/** The most rows a custom height can ask for. */
export const MAX_MIN_ROWS = 999;
/** A custom section's minimum rows (desktop), or 0. */
export const minRowsOf = (s) =>
  s?.height === 'custom' && Number.isInteger(s.rows?.min) && s.rows.min >= 1
    ? Math.min(s.rows.min, MAX_MIN_ROWS)
    : 0;
/**
 * A section's height on phones: its own (phone.height, set in the phone preview), else its
 * desktop height.
 */
export const phoneHeightOf = (s) =>
  HEIGHTS.includes(s?.phone?.height) ? s.phone.height : heightOf(s);
/**
 * A section's phone rows when its phone height is custom: its own (phone.rows.min), or its
 * desktop rows halved, rounded up; 0 otherwise (also custom without rows: as auto).
 */
export const phoneMinRowsOf = (s) => {
  if (phoneHeightOf(s) !== 'custom') return 0;
  const own = s.phone?.rows?.min;
  if (Number.isInteger(own) && own >= 1) return Math.min(own, MAX_MIN_ROWS);
  return Math.ceil(minRowsOf(s) / 2);
};
export const WIDTHS = ['contained', 'full'];
/** Ids the page's own templates use: no section is named one of them. */
const RESERVED_IDS = ['main', 'portal', 'page-curtains', 'theme-vars', 'phone-menu'];

/** A section's height preset ('auto' when unset or unknown). */
export const heightOf = (s) => (HEIGHTS.includes(s?.height) ? s.height : 'auto');

/** A section name's anchor: "Our People" -> "our-people" ('' when it has no letters or digits). */
export const anchorOf = (name) => slugify(typeof name === 'string' ? name : '');
/** Whether an anchor can be a section's id: a letter first (a number is an album image's hash). */
const isAnchor = (a) => /^[a-z][a-z0-9-]*$/.test(a) && !RESERVED_IDS.includes(a);
/** A widget's height: its content (the default), its width × an aspect ratio, or fixed rows. */
export const SIZES = ['auto', 'aspect', 'rows'];
/**
 * The ratios the Aspect popup offers, the one list (any other "w:h" is typed as Custom). The order is
 * the popup's: square, then each portrait / landscape pair, then ultrawide. `kind` names the
 * shape: a pair is two columns, square and ultrawide each a full-width row.
 */
export const ASPECT_PRESETS = Object.freeze(
  [
    ['1:1', 'square'],
    ['4:5', 'portrait'],
    ['5:4', 'landscape'],
    ['3:4', 'portrait'],
    ['4:3', 'landscape'],
    ['2:3', 'portrait'],
    ['3:2', 'landscape'],
    ['9:16', 'portrait'],
    ['16:9', 'landscape'],
    ['21:9', 'ultrawide'],
  ].map(([value, kind]) => Object.freeze({ value, kind })),
);
export const ASPECTS = ASPECT_PRESETS.map((p) => p.value);

/** "16:9" -> [16, 9]; null unless two positive numbers. */
export function ratioOf(text) {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(text ?? '').trim());
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? [Number(m[1]), Number(m[2])] : null;
}

/** A widget's size mode ('auto' when unset or unknown). */
export const sizeOf = (widget) => (SIZES.includes(widget?.size) ? widget.size : 'auto');

/**
 * A new widget of `type`: its defaults, on, full width at `pos` (8 rows, ~90px at 1440px, from
 * row 1 by default), auto height, free (no link). taken: the ids already on the page (the new
 * one is added).
 */
export function newWidget(type, taken, pos = {}) {
  const { config = {}, ...rest } = structuredClone(WIDGET_TYPES[type].defaults || {});
  const widget = { id: newId('wdg', taken), type, ...rest, config };
  setBase(widget, { col: 1, span: COLS, row: 1, rows: 8, ...pos });
  return widget;
}

/** A new section holding `widgets`: its content's height (fit), contained, no name. */
export function newSection(taken, widgets = []) {
  return { id: newId('sec', taken), widgets };
}

/** The rows a section has: down to its lowest widget (1 when it has none). */
export function rowsOf(section) {
  const widgets = Array.isArray(section?.widgets) ? section.widgets : [];
  return Math.max(
    1,
    ...[...settledAreas(widgets).values()].map((p) => p.row + p.rows - 1),
  );
}

/**
 * The rows of a section's phone grid: as far down as its widgets' phone areas reach, and its
 * desktop rows halved (the empty rows below its widgets scale with it).
 */
export function phoneRowsOf(section) {
  const widgets = Array.isArray(section?.widgets) ? section.widgets : [];
  return Math.max(
    Math.ceil(rowsOf(section) / 2),
    ...[...settledAreas(widgets, true).values()].map((m) => m.row + m.rows - 1),
  );
}

/** The CSS variables of a section's element. */
export function sectionVars(s) {
  // custom: that many rows, its widgets where they are from the top, the rows below the last
  // one empty space (more when its content needs more); on phones its phone height's (its own
  // or the desktop's): its own phone rows, or the desktop's halved, like a widget's area there.
  // rows.js keeps it so as the content grows (--minrows / --mminrows)
  const min = minRowsOf(s);
  const m = phoneMinRowsOf(s);
  // (the space above it is the site's: --section-space / --section-space-phone on :root,
  // contain.js layoutVars; a section's old sectionSpace is ignored)
  return (
    `--rows:${Math.max(rowsOf(s), min)};--mrows:${Math.max(phoneRowsOf(s), m)}` +
    (min ? `;--minrows:${min}` : '') +
    (m ? `;--mminrows:${m}` : '') +
    // its background image's shade, place and tile (./background.js)
    backgroundVars(s)
  );
}

/** The classes of a section's element: its minimum height (sec--h-third …) and width. */
export function sectionClass(s) {
  const h = heightOf(s) === 'custom' && !minRowsOf(s) ? 'auto' : heightOf(s);
  // a phone height of its own: sec--mh-* (phones only)
  const own = HEIGHTS.includes(s?.phone?.height);
  const m = phoneHeightOf(s) === 'custom' && !phoneMinRowsOf(s) ? 'auto' : phoneHeightOf(s);
  // its role colors (src/render/colors.js): its roles, and its background edge to edge
  return withRoleColors(
    'sec' +
      (h !== 'auto' ? ` sec--h-${h}` : '') +
      (own ? ` sec--mh-${m}` : '') +
      (s?.width === 'full' ? ' sec--full' : '') +
      backgroundClass(s),
    s?.roleColorsName,
  );
}

/**
 * What is wrong with each section's name, by index ('' when nothing, or no name): text whose
 * anchor starts with a letter, isn't one of the page's own ids, and no other section on the
 * page has (src/render/validate.js; the editor's name field shows it as you type).
 */
export function nameProblems(sections) {
  const list = Array.isArray(sections) ? sections : [];
  const first = new Map();
  return list.map((s, at) => {
    const name = s?.name;
    if (name === undefined || name === '') return '';
    if (typeof name !== 'string') return 'must be text';
    const a = anchorOf(name);
    if (!a) return "needs a letter or a digit (it becomes the section's #anchor)";
    if (!/^[a-z]/.test(a)) return `#${a} must start with a letter (a number is an image's link)`;
    if (RESERVED_IDS.includes(a)) return `#${a} is taken by the page itself`;
    if (first.has(a)) return `#${a} is already section ${first.get(a) + 1}'s anchor`;
    first.set(a, at);
    return '';
  });
}

/** A section's anchor id, or '' (no name, or one that can't be an id). */
export function sectionAnchor(s) {
  const a = anchorOf(s?.name);
  return isAnchor(a) ? a : '';
}

/**
 * The classes of a widget's element: its type, size mode (wgt--aspect, wgt--auto; fixed rows:
 * neither), Shrink to fit (wgt--scale), hidden on phones.
 */
export function widgetClass(widget) {
  const size = sizeOf(widget);
  const aspect = size === 'aspect' && ratioOf(widget?.aspect);
  return (
    `wgt wgt--${widget?.type}` +
    (aspect ? ' wgt--aspect' : size === 'auto' || size === 'aspect' ? ' wgt--auto' : '') +
    (scaledToFit(widget) ? ' wgt--scale' : '') +
    placeClass(widget) +
    (widget?.layout?.phone === null ? ' wgt--m-hidden' : '')
  );
}

/**
 * The CSS variables of a widget's element: its grid area, layer, phone area (its own, or its
 * place in its section's default phone stack: `widgets`, the section's; `stacked` false: an item
 * template's, with no stack).
 */
export function widgetVars(widget, widgets, stacked = true) {
  // a follower's row is its leader's bottom plus the gap, never its own stored one (#56)
  const p = settledAreas(widgets).get(widget?.id) ?? placeOf(baseOf(widget));
  const m =
    settledAreas(widgets, true, stacked).get(widget?.id) ??
    phoneAreaOf(widget, stacked ? widgets : undefined);
  const ratio = sizeOf(widget) === 'aspect' ? ratioOf(widget?.aspect) : null;
  return (
    `--c:${p.col};--s:${p.span};--r:${p.row};--rs:${p.rows}` +
    (Number.isInteger(widget?.layer) && widget.layer !== 0 ? `;--z:${widget.layer}` : '') +
    (ratio ? `;--ar:${ratio[0]} / ${ratio[1]}` : '') +
    placeVars(widget) +
    `;--mc:${m.col};--ms:${m.span};--mr:${m.row};--mrs:${m.rows}`
  );
}

/**
 * A widget's links as attributes of its element (src/client/modules/rows.js reads them):
 * data-link="<id> <gap>" (desktop), data-mlink (the phone grid's; ./links.js linkOf).
 */
export function widgetLinks(widget, widgets) {
  const d = linkOf(widget);
  const m = linkOf(widget, true, widgets);
  return {
    'data-link': d ? `${d.to} ${d.gap}` : null,
    'data-mlink': m ? `${m.to} ${m.gap}` : null,
  };
}

const linkAttrs = (widget, widgets) =>
  Object.entries(widgetLinks(widget, widgets))
    .filter(([, v]) => v !== null)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');

/** One widget of section `at` (its index `j`), rendered with its grid area. */
function renderWidget(ctx, route, file, at, j, widget, siblings) {
  // off (config.enabled false): not on the public page, as a section that is off; the editor's
  // preview renders it hidden (so it can be turned on live)
  if (widget?.config?.enabled === false && !editable) return '';
  const t = WIDGET_TYPES[widget?.type];
  const where = `${contentPath(file)} (sections/${at}/widgets/${j})`;
  if (!t) {
    warnOnce(`${where}: unknown widget type "${widget?.type}": skipped`, 'layout');
    return '';
  }
  const parts = (path) => ['sections', at, 'widgets', j, ...[path].flat()];
  // what it shows (./source.js): its items, the first one for its bound settings
  // (a type's own items hook: the List's custom config.items)
  const shown = widgetItems(ctx, route, widget, t);
  const { item } = shown;
  if (t.item && !item) {
    warnOnce(`${where}: a "${t.type}" widget shows an item: it has none: skipped`, 'layout');
    return '';
  }
  // {items} (./elements.js): a list widget's own items
  const items = t.list ? shown.items || [] : undefined;
  const scope = { item, keys: keysOf(ctx, shown.source), sources: ctx.sources, items };
  // every property element empty (./elements.js): Hide leaves it out of the published page; Show empty
  // keeps it. The editor shows it dimmed either way, with a tag and "No value for {name}"
  // (config.missing on every widget; default Hide: ./missing.js)
  const gone = missingState(ctx, widget, t, scope, { hide: hideMissing(widget.config) });
  if (gone.skip) return '';
  const noValue = gone.attr;
  // a bound value isn't edited in the preview: data-bound instead (a click selects the widget),
  // and data-bound-missing when a property of it is empty (a dimmed {name})
  const bound = (value, path) => {
    const attr = ` data-bound="${esc(editRef(file, parts(path)))}"`;
    const miss = missingOf({ v: value }, { settings: [{ key: 'v' }] }, scope).missing.length;
    return miss ? `${attr} data-bound-missing` : attr;
  };
  // the render's `widget` (src/widgets/index.js): its id, file, ed() and what it shows
  const api = {
    id: widget.id,
    file,
    // in the page's first section: likely on screen at load, its images load first (F48)
    top: at === 0 && file !== FOOTER,
    ...shown,
    scopeItems: items,
    ed: (path, type, opts) => {
      const value = [path].flat().reduce((v, k) => v?.[k], widget);
      if (!isElements(value)) return ed(file, parts(path), type, opts);
      return editable ? bound(value, path) : '';
    },
  };
  // the widget with the item's properties in its bound settings (as it is when nothing is bound)
  const data = resolveWidget(widget, t, { ...scope, placeholders: editable });
  // a type may leave an empty or invalid widget out of the published page (Map / Video / Embed)
  if (!editable && typeof t.skipPublic === 'function' && t.skipPublic(data)) return '';
  const marker = editable ? ` data-widget="${esc(widget.id)}"` : '';
  // the public page has no data-widget: a widget others follow (their data-link / data-mlink)
  // still names itself, so rows.js can resolve the links
  const lead =
    !editable &&
    (siblings || []).some(
      (s) =>
        s !== widget &&
        Object.values(widgetLinks(s, siblings)).some((v) => v?.split(' ')[0] === widget.id),
    )
      ? ` data-lead="${esc(widget.id)}"`
      : '';
  // only in the editor (off is left out of the public page above)
  const hidden = widget.config?.enabled === false ? ' hidden' : '';
  return `<div class="${widgetClass(widget)}"${marker}${lead} style="${widgetVars(widget, siblings)}"${linkAttrs(widget, siblings)}${motionAttrs(widget)}${noValue}${hidden}>${t.render(data, ctx, api)}</div>`;
}

/**
 * Section `at` of a page file, rendered. A synced section on a page (files.js resolveSynced: it
 * has `synced`) is locked there: in the editor its widgets render as on the published page, with
 * no markers to pick or edit (it is edited in its own view, its file's own document), and the
 * section says which one it is (data-synced).
 */
export function renderSection(ctx, route, file, section, at) {
  if (section?.enabled === false && !editable) return ''; // off: not on the public page
  if (section?.missing) return ''; // a synced section that is gone (files.js resolveSynced)
  const list = Array.isArray(section?.widgets) ? section.widgets : [];
  const locked = editable && typeof section?.synced === 'string';
  if (locked) setEditable(false);
  let widgets;
  try {
    widgets = list.map((widget, j) => renderWidget(ctx, route, file, at, j, widget, list)).join('');
  } finally {
    if (locked) setEditable(true);
  }
  const marker = editable
    ? ` data-sec="${esc(section?.id ?? '')}"${locked ? ` data-synced="${esc(section.synced)}"` : ''}`
    : '';
  const anchor = sectionAnchor(section);
  const hidden = section?.enabled === false ? ' hidden' : '';
  // its background image under its widgets (./background.js), the page's first one loaded first
  const bg = renderBackground(ctx, section, { top: at === 0 && file !== FOOTER });
  return `<section${anchor ? ` id="${anchor}"` : ''} class="${sectionClass(section)}"${marker} style="${sectionVars(section)}"${hidden}>${bg}${widgets}</section>`;
}

/** The sections of a page file, rendered in order. route: the page's route (route.album on [param] pages). */
export function renderSections(ctx, route, file, sections) {
  const list = Array.isArray(sections) ? sections : [];
  return list.map((s, at) => renderSection(ctx, route, file, s, at)).join('');
}
