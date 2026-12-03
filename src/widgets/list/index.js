/**
 * The built-in List widget (list): a widget module like any custom one (../index.js has the
 * format; its look is ./style.scss, its behaviour ./client.js). It repeats an item template
 * once per item: of its source (From a source), or of config.items (Custom).
 *
 *   { "type": "list", "source": { "mode": "all", "from": "people" },
 *     "config": { "template": "preset:card", "arrangement": "grid", "columns": "3", "gap": 2 } }
 *
 *   Custom (Photography-style panels by hand):
 *   { "type": "list", "config": { "custom": true, "template": "preset:panel", "columns": "2",
 *       "items": [
 *         { "title": "People", "source": "people", "unit": "models" },
 *         { "title": "Places", "source": "places", "unit": "places" }
 *       ] } }
 *
 * template     a preset (./presets.js): preset:card | preset:plain | preset:panel | preset:row | preset:image,
 *              or a site template "tpl-…" (content/templates/tpl-….json: Duplicate preset makes one)
 * custom       true: items come from config.items (Custom); omit/false: from the source
 * items        custom entries [{ title, image?, link?, source?, unit? }]; kept when switching
 *              back to From a source (and source is kept when switching to Custom)
 * arrangement  Grid | Carousel (Layout tab: a button group).
 * columns      "1"–"6" (two on a tablet, one on a phone). Row preset defaults to "1", others "3".
 * showOnly     { field, value }: only the source's items whose field has that value (Show
 *              only, ./show-only.js); one condition, values compared as text
 * gap          between the items: a whole number of the page's cells (the grid the List sits
 *              on: --cell), 0 (default) the items side by side; the space inside an item is its
 *              template's
 *
 * A List is only its items: no heading, no See all link. A heading is a Text widget and a See
 * all a Button widget (its link written out), placed on the page's grid next to the List; a
 * leftover "heading" or config.seeAll only warns (warn below), nothing shows it.
 *
 * When a value is missing (every widget's Content tab, config.missing: hide | show): item
 * widgets inherit this List's choice unless they set their own (../../layout/missing.js).
 *
 * {items} in any element of its items is the List's own items: a list, so an element shows how many
 * (the A1 rule: an item's own "items" property wins; ../../layout/elements.js).
 * No items: the List's empty state, never nothing.
 */
import { templateClass } from '../../render/colors.js';
import {
  esc,
  ed,
  editRef,
  editable,
  itemHref,
  pad,
  warnOnce,
  creditOf,
  creditText,
} from '../../render/helpers.js';
import { contentPath, templateFile } from '../../render/files.js';
import { isObject } from '../../render/is.js';
import { t } from '../../render/strings.js';
import { keysOf, resolveWidget } from '../../render/layout/bindings.js';
import { hideMissing, missingState } from '../../render/layout/missing.js';
import { isElements, elementEmpty } from '../../render/layout/elements.js';
import { WIDGET_TYPES } from '../index.js';
import { sourcePage } from '../data.js';
import {
  PRESETS,
  PRESET_IDS,
  factsRuns,
  joinedRuns,
  presetWidgets,
  presetOf,
  templateOf,
} from './presets.js';
import { isTemplateId } from '../../render/files.js';
import { showOnlyItems, showOnlyOf, showOnlyProblem } from './show-only.js';
import { CUSTOM_ITEM, customItemProblem, customItemsOf, isCustom } from './custom.js';
import { presetStyle, styleMarkup } from './item-style.js';
import { itemGridHtml } from './item-grid-render.js';
import { gridStyle, itemSection, itemWidgets } from './item-grid.js';
import { templateOfPath } from './template-preview.js';
import { detailsOf, nameOf, opensHtml, toggleHtml } from './details.js';
import { innerItems, innerKeys } from './nested.js';
import { carouselChecks, innerListProblems } from './checks.js';
import {
  CAROUSEL,
  CAROUSEL_KEYS,
  carouselHtml,
  carouselOf,
  carouselProblems,
  withArrangement,
} from './carousel.js';

// the Carousel settings' rows (Layout tab): shown only with Carousel (Grid: hidden)
const isCarousel = (config) => config?.arrangement === 'carousel';
const CAROUSEL_ROWS = [
  { key: 'counter', label: 'Counter', type: 'boolean' },
  {
    key: 'thumbnails',
    label: 'Thumbnails',
    type: 'select',
    options: [
      ['images', 'Images'],
      ['numbers', 'Numbers'],
      ['none', 'None'],
    ],
  },
  { key: 'arrows', label: 'Arrows', type: 'boolean' },
  { key: 'credit', label: 'Credit', type: 'boolean' },
  {
    key: 'slideRatio',
    label: 'Slide ratio',
    type: 'select',
    options: CAROUSEL.slideRatio.map((r) => [r, r === 'auto' ? 'Auto (tallest image)' : r]),
  },
  { key: 'alsoGrid', label: 'Also as a grid', type: 'boolean' },
  { key: 'deepLink', label: 'Open slide from #n', type: 'boolean' },
].map((r) => ({ ...r, tab: 'layout', shownWhen: isCarousel, default: CAROUSEL[r.key][0] }));

const COLUMNS = ['1', '2', '3', '4', '5', '6'];
/** The most cells between a List's items (config.gap). */
export const MAX_GAP = 24;
/** A List's gap in cells (config.gap): a whole number from 0, else 0. */
export const gapOf = (c) => (Number.isInteger(c?.gap) && c.gap >= 0 ? Math.min(c.gap, MAX_GAP) : 0);
/** What is wrong with a List's config.gap, '' when nothing (left out: 0). */
export const gapProblem = (gap) =>
  gap === undefined || (Number.isInteger(gap) && gap >= 0 && gap <= MAX_GAP)
    ? ''
    : `config.gap must be a whole number of cells from 0 to ${MAX_GAP} (0: the items side by side)`;
/** A phone's columns (config.phoneColumns; left out: 1). */
const PHONE_COLUMNS = ['1', '2', '3'];

/**
 * In the template editor's preview only: the item's widgets edit the template file
 * (data-edit / data-bound), as a page widget's. A List on a page stays one widget (ed: none).
 */
function itemEd(file, j, widget) {
  if (!file || j < 0) return () => '';
  return (path, type, opts) => {
    const keys = [path].flat();
    const value = keys.reduce((v, k) => v?.[k], widget);
    const parts = ['sections', 0, 'widgets', j, ...keys];
    if (!isElements(value)) return ed(file, parts, type, opts);
    if (!editable) return '';
    return ` data-bound="${esc(editRef(file, parts))}"`;
  };
}

/** One widget of an item's template, filled from `item` (scope); '' when it is left out. */
function itemWidget(w, ctx, scope, { hide, api, cls = '' }) {
  const def = WIDGET_TYPES[w.type];
  // Summary and details: its +/× (./details.js)
  if (w.type === 'details') return { html: toggleHtml(w), missing: [] };
  if (w.type === 'list') {
    // an inner List (./nested.js): its items from this item; a third level never renders
    if (api.depth >= 2) {
      warnOnce(
        `${contentPath(api.file)}: List ${api.id}: a list inside a list's template can't hold another list (two levels at most)`,
        'layout',
      );
      return { html: '', missing: [] };
    }
    const { source, items } = innerItems(ctx, w.source, scope.item);
    const out = def.render(w, ctx, {
      id: `${api.id}-${w.role || 'list'}`,
      file: api.file,
      source,
      items,
      item: items[0] ?? null,
      index: 0,
      indexOf: (it) => items.indexOf(it),
      parent: scope.item,
      keys: innerKeys(w.source),
      depth: 2,
      ed: () => '',
    });
    return {
      html: `<div class="li__w li__inner${w.role ? ` li__${w.role}` : ''}">${out}</div>`,
      missing: [],
    };
  }
  const gone = missingState(ctx, w, def, scope, { hide });
  if (gone.skip) return { html: '', missing: gone.missing };
  const data = resolveWidget(w, def, { ...scope, placeholders: editable });
  const out = def.render(data, ctx, { ...api, scopeItems: scope.items, ed: api.ed || (() => '') });
  return {
    html: `<div class="li__w${w.role ? ` li__${w.role}` : ''}${cls}"${gone.attr}>${out}</div>`,
    missing: gone.all ? gone.missing : [],
  };
}

/**
 * A template widget for one item: facts joined; item link; custom Panel count from the
 * pointed source + unit (absent when there is nothing to count).
 */
function forItem(w, scope, link, sep, { custom = false, href = '' } = {}) {
  if (w.customCount) {
    // the item's own count (resolveCustomItem: the pointed source's, "04"), then its unit
    const unit = scope.item?.unit;
    if (!scope.item?.count) return null; // no count overlay
    const runs = [{ property: 'count' }];
    if (unit) runs.push({ t: unit.startsWith(' ') ? unit : ` ${unit}` });
    return { type: 'text', role: 'count', body: [{ style: 'label', text: runs }] };
  }
  if (w.facts)
    return {
      ...w,
      body: [{ ...w.body[0], text: factsRuns(w.facts, (p) => elementEmpty(p, scope), sep) }],
    };
  // a template's joined line ("join": " · "): its properties with a value and the text typed
  // between them (none typed: the join); an empty one takes no separator with it
  if (typeof w.join === 'string' && w.body?.[0]) {
    const { join, ...rest } = w;
    return {
      ...rest,
      body: [
        { ...w.body[0], text: joinedRuns(w.body[0].text, (p) => elementEmpty(p, scope), join) },
        ...w.body.slice(1),
      ],
    };
  }
  if (w.itemLink) {
    // custom: the button uses the resolved href (no source-item id)
    if (custom && href) return { ...w, config: { ...w.config, link: { href } } };
    return { ...w, config: { ...w.config, link } };
  }
  return w;
}

/** An inner List's "Items from" as the editor shows it (one item of a source shows as A source). */
const innerMode = (w) => (w.source?.mode === 'item' ? 'all' : w.source?.mode);

/**
 * Its template-only Content rows in an item template (TemplateWidgetFields.svelte); its
 * Template row is its config entry's inTemplate (../index.js templateFields).
 */
const TEMPLATE_FIELDS = [
  {
    key: 'source/mode',
    label: 'Items from',
    type: 'select',
    options: 'itemsFrom',
    value: innerMode,
    replace: 'source',
  },
  {
    key: 'source/property',
    label: 'Property',
    type: 'select',
    options: 'listProps',
    value: (w) => w.source?.property || '',
    disabled: (w) => innerMode(w) !== 'property',
    structure: true,
  },
  {
    key: 'source/from',
    label: 'Source',
    type: 'select',
    options: 'sources',
    value: (w) => w.source?.from || '',
    disabled: (w) => innerMode(w) === 'property',
    structure: true,
  },
  {
    type: 'match',
    theirs: 'Match: their property',
    ours: 'Property',
    between: 'is this item’s',
  },
];

export const list = {
  type: 'list',
  // added from the editor: Auto, as tall as what it holds; all columns wide, its tiles a
  // useful size (a third, 40, made them tiny: F81)
  added: { size: 'auto', span: 'all' },
  list: true,
  // not offered in a template that already sits inside another List (a third level)
  noNesting: true,
  // Content tab: From a source | Custom (ListLead.svelte); items at config.items
  customItems: true,
  // widgetItems (../../layout/source.js): custom items instead of the source's
  items: (ctx, widget) => (isCustom(widget) ? customItemsOf(ctx, widget) : undefined),
  // widgetItems: Show only (config.showOnly), the source's items whose field has its value
  showOnly: (widget, items) => showOnlyItems(items, showOnlyOf(widget)),
  label: 'List',
  icon: 'table-list',
  line: 'An item per entry of a source, or items you add by hand, in a look you pick',
  sketch: 'list',
  // the Add widget modal's drawing of it (WidgetsModal.svelte): grey shapes, classes there; { grid: 3 }: a row of 3
  drawing: [{ grid: 3 }, 'w40 h4'],
  // in an item template (the Template editor): Items from, its source, and its inner template
  // (Arrangement, Columns, Space between items and the Carousel's: the Layout tab)
  // on an item template, an inner List: its own source, template and settings (ewcms check)
  inTemplate: {
    fields: TEMPLATE_FIELDS,
    source: true,
    check: (w, at) => innerListProblems(w, at, gapProblem),
  },
  // a Custom List shows its own items: a source left on it is unused (../../render/layout/bindings.js)
  ownItems: isCustom,
  // a carousel against its template (../../render/layout/bindings.js)
  checkBindings: carouselChecks,
  // the items, their template and how they are arranged are the render's (the gap is a CSS
  // variable, written in place)
  renderOnChange: [
    'config.custom',
    'config.items',
    'config.template',
    'config.arrangement',
    'config.columns',
    'config.phoneColumns',
    'config.showOnly',
    ...CAROUSEL_KEYS.map((k) => `config.${k}`),
  ],
  // the item template it uses (the editor's template uses: src/editor/lib/template-origin.js)
  templateOf: (w) => w?.config?.template,
  config: [
    // custom + items: Content tab via ListLead (not the generic settings loop)
    { key: 'custom', type: 'boolean' },
    {
      key: 'items',
      label: 'Items',
      list: {
        title: { type: 'text', label: 'Title', width: 'half' },
        unit: { type: 'text', label: 'Unit (after the count)', width: 'half' },
        image: { type: 'image', label: 'Image' },
        link: { type: 'link', label: 'Link' },
        source: { type: 'source', label: 'Source' },
      },
      item: { ...CUSTOM_ITEM },
    },
    {
      key: 'template',
      label: 'Template',
      type: 'select',
      // the Content tab's template picker (ListLead.svelte): presets, then the site's templates
      lead: true,
      // besides the presets: a site template (content/templates/tpl-….json)
      also: isTemplateId,
      options: PRESETS.map((p) => [p.id, p.label]),
      // an inner List's Template in an item template: the templates it may hold, with
      // Duplicate template / Edit template under the picker (TemplateWidgetFields)
      inTemplate: {
        type: 'select',
        options: 'innerTemplates',
        value: (w) => w.config?.template || 'preset:card',
        structure: true,
        editTemplate: true,
      },
    },
    {
      key: 'arrangement',
      label: 'Arrangement',
      type: 'seg',
      tab: 'layout',
      default: 'grid',
      options: [
        ['grid', 'Grid'],
        ['carousel', 'Carousel'],
      ],
      // changing it writes the whole config (Grid drops the carousel settings)
      writeConfig: withArrangement,
    },
    {
      key: 'columns',
      label: 'Columns',
      type: 'select',
      tab: 'layout',
      width: 'half',
      options: COLUMNS.map((n) => [n, n]),
      // per layout (the editor's phone view): its phone value under its own key
      phone: {
        key: 'phoneColumns',
        label: 'Phone columns',
        options: PHONE_COLUMNS.map((n) => [n, n]),
        default: '1',
      },
    },
    {
      key: 'gap',
      label: 'Space between items',
      type: 'number',
      tab: 'layout',
      width: 'half',
      // a whole number of the page's cells (0: side by side; WidgetLayout.svelte)
      min: 0,
      max: MAX_GAP,
      // the editor writes it in place, as render() does: --list-gap on the grid, none at 0
      inPlace: { on: '.list__items--grid', var: '--list-gap', value: (c) => gapOf(c) || null },
    },
    ...CAROUSEL_ROWS,
  ],
  defaults: {
    source: { mode: 'all', from: 'people' },
    config: {
      template: 'preset:card',
      arrangement: 'grid',
      columns: '3',
    },
    motion: { animation: 'grid-reveal' },
  },
  // not problems: a leftover key from an older shape (ewcms check shows it, Save keeps it)
  warn: (widget) => [
    ...(widget.config?.properties !== undefined
      ? [
          'config.properties is no longer used (the List has no property mapping): its item template names the properties it shows; Duplicate the template to show others',
        ]
      : []),
    ...(widget.heading !== undefined
      ? [
          '"heading" is no longer used (a List has no heading): a Text widget above the List shows it; remove the key',
        ]
      : []),
    ...(widget.config?.seeAll !== undefined
      ? [
          'config.seeAll is no longer used (a List has no See all link): a Button widget links to the page; remove the key',
        ]
      : []),
  ],
  // arrangement "rows" is gone; custom items shape
  check: (widget) => {
    const out = [];
    if (widget.config?.arrangement === 'rows')
      out.push(
        'config.arrangement "rows" is gone: write "columns": "1" (Arrangement: "grid" or "carousel")',
      );
    out.push(...carouselProblems(widget.config));
    const gp = gapProblem(widget.config?.gap);
    if (gp) out.push(gp);
    const so = showOnlyProblem(widget.config?.showOnly);
    if (so) out.push(so);
    if (
      widget.config?.custom !== undefined &&
      widget.config.custom !== true &&
      widget.config.custom !== false
    )
      out.push('config.custom must be true (Custom) or left out (From a source)');
    const tpl = widget.config?.template;
    if (tpl !== undefined && !PRESET_IDS.includes(tpl) && !isTemplateId(tpl))
      out.push(
        `config.template must be a preset (${PRESET_IDS.join(', ')}) or a site template ("tpl-" and 4–12 letters or digits, content/templates)`,
      );
    const items = widget.config?.items;
    if (items !== undefined) {
      if (!Array.isArray(items)) out.push('config.items must be a list');
      else
        items.forEach((it, i) => {
          const p = customItemProblem(it, `config.items.${i}`);
          if (p) out.push(p);
        });
    }
    return out;
  },
  render: (s, ctx, widget) => {
    // `s` is the content widget (resolveWidget); `widget` is the render api (id, items, …)
    const c = s.config || {};
    const custom = isCustom(s);
    const source = custom ? '' : widget.source || ''; // None / custom: no source list
    // config.template: a preset ("preset:card"), or a site template ("tpl-…", content/templates)
    const own = templateOf(ctx, c.template);
    if (isTemplateId(c.template) && !own)
      warnOnce(
        `${contentPath(widget.file)}: List ${widget.id}: template "${c.template}" is missing (content/templates/${c.template}.json): it shows Card`,
        'layout',
      );
    // a template's look is its own style alone ("basedOn" is only a note); the columns'
    // default and the item class are Card's then
    const preset = presetOf(own ? 'preset:card' : c.template);
    const columns = COLUMNS.includes(String(c.columns)) ? String(c.columns) : preset.columns || '3';
    const gap = gapOf(c);
    const phoneCols = PHONE_COLUMNS.includes(String(c.phoneColumns)) ? String(c.phoneColumns) : '';
    // this List's choice; each item widget may override (hideMissing on its own config)
    const listHide = hideMissing(c);
    // items from layout (widgetItems: source list or resolved config.items)
    const items = widget.items || [];
    // {number}: every item's place in the List as shown ("01", "02" … "100"; an item's own
    // "number" property wins)
    const keys = new Set([
      ...(custom
        ? ['title', 'image', 'unit', 'count', 'source']
        : widget.keys || keysOf(ctx, source) || []),
      'number',
      'back',
      'credit',
      'creditUrl',
    ]);
    // {back}: the page around this one (a [param] page's), else the page of all of the source
    const back = ctx.route?.parent ?? (source ? sourcePage(ctx, source) : '') ?? '';
    const shape = own ? 'template' : preset.id.slice('preset:'.length);
    const sep = t(ctx, 'list.sep');
    // the template, once per List: its widgets (a site template's: its one section's), and
    // whether its image sits apart from the text
    const template = own
      ? structuredClone(itemWidgets(own))
      : presetWidgets(preset.id, ctx, source, {
          open: t(ctx, 'list.open'),
          // an inner List on a property ({ image, title, index } items): named as custom
          custom: custom || !!widget.keys,
        });
    // the image an item shows: its template's first image's property (its {credit} is that one's)
    const imageKey = template.find((w) => w?.type === 'image')?.src?.[0]?.property || 'image';
    const imageOfItem = (o) => (typeof o?.[imageKey] === 'string' ? o[imageKey] : undefined);
    const creditsOf = (o) => {
      const p = imageOfItem(o);
      if (!p) return {};
      const cr = creditOf(ctx, p);
      return { credit: creditText(cr), creditUrl: cr?.source || '' };
    };
    // Summary and details (./details.js): the template is the summary, the "details" widget
    // names the details' template (not in an inner List)
    const dw = own && (widget.depth || 1) < 2 ? detailsOf(own) : null;
    const detTpl = dw ? templateOf(ctx, dw.config?.template) : null;
    const opens = !!detTpl;
    const several = opens && dw.config?.several === true;
    const detailsTpl = opens ? structuredClone(itemWidgets(detTpl)) : [];
    const link = opens ? false : own ? own.clickable !== false : preset.link;
    // the item style (./item-style.js): the template's own, else the preset's
    // a site template's style without the keys the grid took over (gone: ewcms check warns, the
    // render ignores them; a fill key is no style key at all)
    const look = styleMarkup(own ? gridStyle(own.style) : presetStyle(preset.id));
    // tpl-<id>: its colors, the Role colors' sub-roles of this template (src/render/colors.js)
    const tplClass = templateClass(own ? c.template : preset.id);
    const liClass = ['li', `li--${shape}`, tplClass, ...look.cls].join(' ');
    const liStyle = look.vars ? ` style="${esc(look.vars)}"` : '';
    const imageFirst = !opens && !own && preset.imageFirst && template[0]?.type === 'image';
    const siteTemplate = !!own; // (`own` below is each item's own properties)
    // its one section (./item-grid.js): an item's height (fit, or custom: at least its rows)
    const itemSec = own ? itemSection(own) : null;
    const detailsSec = detTpl ? itemSection(detTpl) : null;
    const missing = new Map(); // name -> how many items have no value for it
    const out = items.map((item, i) => {
      const at = widget.indexOf ? widget.indexOf(item) : i;
      const itemHrefLink = !custom && item?.id ? { item: { source, id: item.id } } : undefined;
      const customHref = custom ? item.href || '' : '';
      // parent: an inner List's outer item ({ of: "parent" } parts, ./nested.js)
      const own = isObject(item) ? item : {};
      // {number}, {back}, an image's {credit} / {creditUrl}: an item's own property wins
      const numbered = { number: pad(i + 1), back: back || '', ...creditsOf(own), ...own };
      const scope = { item: numbered, keys, sources: ctx.sources, items, parent: widget.parent };
      const api = {
        id: widget.id,
        file: widget.file,
        source,
        items: [numbered],
        item: numbered,
        index: at,
        parent: widget.parent,
        depth: widget.depth || 1,
      };
      // the template being previewed: its own widgets (not a details template, not a List on a page)
      const previewId = templateOfPath(ctx.route?.path || '');
      const editFile =
        editable && previewId && c.template === previewId ? templateFile(previewId) : '';
      const one = (w, cls = '', j = -1) => {
        // off: not on the public page; in the editor the item grid renders it hidden
        if (w?.config?.enabled === false && !editable) return { html: '', missing: [] };
        const filled = forItem(w, scope, itemHrefLink, sep, { custom, href: customHref });
        if (!filled) return { html: '', missing: [] };
        // item widgets inherit the List's missing choice unless they set their own
        const hide = filled.config?.missing !== undefined ? hideMissing(filled.config) : listHide;
        return itemWidget(filled, ctx, scope, {
          hide,
          api: { ...api, ed: itemEd(editFile, j, filled) },
          cls,
        });
      };
      const ws = [...template, ...detailsTpl].map((w, j) =>
        one(w, '', j < template.length ? j : -1),
      );
      ws.forEach((w) => w.missing.forEach((n) => missing.set(n, (missing.get(n) || 0) + 1)));
      const all = ws.map((w) => w.html);
      const parts = all.slice(0, template.length);
      const [first, ...rest] = parts;
      // "open": "first" (and the editor, so its details can be edited): the first item open
      const open = opens && i === 0 && (editable || dw.config?.open === 'first');
      // a site template: the item is a grid of its own, as a page's section (./item-grid.js)
      const inner = opens
        ? opensHtml(
            `${widget.id}-${i + 1}`,
            itemGridHtml(template, parts, itemSec),
            itemGridHtml(detailsTpl, all.slice(template.length), detailsSec),
            open,
            nameOf(dw.config?.screenReaderName, numbered),
          )
        : siteTemplate
          ? itemGridHtml(template, parts, itemSec)
          : imageFirst
            ? `${first}<div class="li__text">${rest.join('')}</div>`
            : `<div class="li__text">${parts.join('')}</div>`;
      const url = custom ? customHref : itemHrefLink ? itemHref(ctx, source, item) : '';
      const tag = link && url ? 'a' : 'div';
      const ref = tag === 'a' ? ` href="${esc(url)}"` : '';
      const opensAttr = opens
        ? ` data-opens${open ? ' data-open' : ''}${item?.slug ? ` data-slug="${esc(item.slug)}"` : ''}`
        : '';
      return `<${tag} class="${liClass}${opens ? ' li--opens' : ''}"${liStyle}${ref}${opensAttr} data-list-item data-anim-item>${inner}</${tag}>`;
    });
    if (!editable)
      for (const [name, n] of missing)
        warnOnce(
          `${contentPath(widget.file)}: List ${widget.id}: ${n} of ${items.length} items have no {${name}}: ${listHide ? 'its widget is hidden there' : 'it shows empty'}`,
          'layout',
        );
    const gridHtml = `<div class="list__items list__items--grid" style="--list-cols:${columns}${gap ? `;--list-gap:${gap}` : ''}${phoneCols ? `;--list-mcols:${phoneCols}` : ''}" data-cols="${columns}"${opens ? ` data-opens="${several ? 'several' : 'one'}"` : ''}>${out.join('')}</div>`;
    const carousel = c.arrangement === 'carousel' && items.length && !opens;
    if (c.arrangement === 'carousel' && opens)
      warnOnce(
        `${contentPath(widget.file)}: List ${widget.id}: a template whose items open can't be a carousel: it shows as a grid`,
        'layout',
      );
    const set = carouselOf(c);
    const body = !items.length
      ? `<p class="list__empty label muted" data-list-empty>${esc(t(ctx, 'list.empty'))}</p>`
      : carousel
        ? carouselHtml(ctx, {
            id: widget.id,
            label: t(ctx, 'carousel.carousel'),
            slides: out,
            items: items.map((it) => {
              const o = isObject(it) ? it : {};
              const own = { ...creditsOf(o), ...o };
              return { image: imageOfItem(o), credit: own.credit, creditUrl: own.creditUrl };
            }),
            grid: set.alsoGrid ? gridHtml : '',
            set,
            t: (k, v) => t(ctx, k, v),
          })
        : gridHtml;
    return `<div class="list list--${shape}" data-arrangement="${carousel ? 'carousel' : 'grid'}" data-cols="${columns}">${body}</div>`;
  },
};

export default list;
