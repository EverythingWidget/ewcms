/**
 * The built-in List widget (list): a widget module like any custom one (../index.js, docs/widgets.md;
 * its look is ./style.scss, its behaviour ./client.js). It repeats an item template once per item
 * of its source. Its config (template, arrangement, columns, showOnly, gap, enlarge), its empty state and
 * {items}: docs/list-widget.md.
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
  warnProblem,
  creditOf,
  creditText,
  img,
} from '../../render/helpers.js';
import { contentPath, templateFile } from '../../render/files.js';
import { isObject } from '../../render/is.js';
import { t } from '../../render/strings.js';
import { keysOf, resolveWidget } from '../../render/layout/bindings.js';
import { hideMissing, missingState } from '../../render/layout/missing.js';
import { isSegments, segmentEmpty } from '../../render/layout/segments.js';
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
import { hrefOf } from '../../render/hrefs.js';
import { hasLinkProperty } from './item-link.js';
import { showOnlyItems, showOnlyOf, showOnlyProblem } from './show-only.js';
import { presetStyle, styleMarkup } from './item-style.js';
import { itemGridHtml } from './item-grid-render.js';
import { gridStyle, itemSection, itemWidgets } from './item-grid.js';
import { templateOfPath } from './template-preview.js';
import { detailsOf, nameOf, opensHtml, toggleHtml } from './details.js';
import { innerItems, innerKeys } from './nested.js';
import { enlargeProblem, innerListProblems, listChecks } from './checks.js';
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
// Click to enlarge (Layout tab): shown only with Grid
const ENLARGE_ROW = {
  key: 'enlarge',
  label: 'Click to enlarge',
  type: 'boolean',
  tab: 'layout',
  shownWhen: (config) => !isCarousel(config),
  default: false,
};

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
    if (!isSegments(value)) return ed(file, parts, type, opts);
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
 * A template widget for one item: facts joined; item link.
 */
function forItem(w, scope, link, sep) {
  if (w.facts)
    return {
      ...w,
      body: [{ ...w.body[0], text: factsRuns(w.facts, (p) => segmentEmpty(p, scope), sep) }],
    };
  // a template's joined line ("join": " · "): its properties with a value and the text typed
  // between them (none typed: the join); an empty one takes no separator with it
  if (typeof w.join === 'string' && w.body?.[0]) {
    const { join, ...rest } = w;
    return {
      ...rest,
      body: [
        { ...w.body[0], text: joinedRuns(w.body[0].text, (p) => segmentEmpty(p, scope), join) },
        ...w.body.slice(1),
      ],
    };
  }
  if (w.itemLink) {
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
  // useful size
  added: { size: 'auto', span: 'all' },
  list: true,
  // not offered in a template that already sits inside another List (a third level)
  noNesting: true,
  // Content tab: the template picker, Source and Show only (ListLead.svelte)
  listLead: true,
  // widgetItems: Show only (config.showOnly), the source's items whose property has its value
  showOnly: (widget, items) => showOnlyItems(items, showOnlyOf(widget)),
  label: 'List',
  icon: 'table-list',
  line: 'An item per entry of a source, in a look you pick',
  sketch: 'list',
  // the Add widget dialog's drawing of it (WidgetsDialog.svelte): grey shapes, classes there; { grid: 3 }: a row of 3
  drawing: [{ grid: 3 }, 'width-40 height-4'],
  // in an item template (the Template editor): Items from, its source, and its inner template
  // (Arrangement, Columns, Space between items and the Carousel's: the Layout tab)
  // on an item template, an inner List: its own source, template and settings (ewcms check)
  inTemplate: {
    fields: TEMPLATE_FIELDS,
    source: true,
    check: (w, at) => innerListProblems(w, at, gapProblem),
  },
  // show only against its source, a carousel against its template (../../render/layout/bindings.js)
  checkBindings: listChecks,
  // the items, their template and how they are arranged are the render's (the gap is a CSS
  // variable, written in place)
  renderOnChange: [
    'config.template',
    'config.arrangement',
    'config.columns',
    'config.phoneColumns',
    'config.showOnly',
    ...CAROUSEL_KEYS.map((k) => `config.${k}`),
    'config.enlarge',
  ],
  // the item template it uses (the editor's template uses: src/editor/lib/template-origin.js)
  templateOf: (w) => w?.config?.template,
  config: [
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
    ENLARGE_ROW,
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
  check: (widget) => {
    const out = [];
    out.push(...carouselProblems(widget.config));
    const ep = enlargeProblem(widget.config);
    if (ep) out.push(ep);
    const gp = gapProblem(widget.config?.gap);
    if (gp) out.push(gp);
    const so = showOnlyProblem(widget.config?.showOnly);
    if (so) out.push(so);
    // a List's items come from a source, never from config.custom / config.items
    for (const k of ['custom', 'items'])
      if (widget.config?.[k] !== undefined)
        out.push(`config.${k} is no longer used: a List's items come from a source (remove it)`);
    const tpl = widget.config?.template;
    if (tpl !== undefined && !PRESET_IDS.includes(tpl) && !isTemplateId(tpl))
      out.push(
        `config.template must be a preset (${PRESET_IDS.join(', ')}) or a site template ("tpl-" and 4–12 letters or digits, content/templates)`,
      );
    return out;
  },
  render: (data, ctx, widget) => {
    const c = data.config || {};
    const source = widget.source || ''; // None: no source list
    // config.template: a preset ("preset:card"), or a site template ("tpl-…", content/templates)
    const siteTpl = templateOf(ctx, c.template);
    if (isTemplateId(c.template) && !siteTpl)
      warnProblem(
        `template "${c.template}" is missing (content/templates/${c.template}.json): pick another template or add that file; until then it shows Card`,
      );
    // a template's look is its own style alone ("basedOn" is only a note); the columns'
    // default and the item class are Card's then
    const preset = presetOf(siteTpl ? 'preset:card' : c.template);
    const columns = COLUMNS.includes(String(c.columns)) ? String(c.columns) : preset.columns || '3';
    const gap = gapOf(c);
    const phoneCols = PHONE_COLUMNS.includes(String(c.phoneColumns)) ? String(c.phoneColumns) : '';
    // this List's choice; each item widget may override (hideMissing on its own config)
    const listHide = hideMissing(c);
    // items from layout (widgetItems: the source's list)
    const items = widget.items || [];
    // {number}: every item's place in the List as shown ("01", "02" … "100"; an item's own
    // "number" property wins)
    const keys = new Set([
      ...(widget.keys || keysOf(ctx, source) || []),
      'number',
      'back',
      'credit',
      'creditUrl',
    ]);
    // {back}: the page around this one (a [param] page's), else the page of all of the source
    const back = ctx.route?.parent ?? (source ? sourcePage(ctx, source) : '') ?? '';
    const shape = siteTpl ? 'template' : preset.id.slice('preset:'.length);
    const sep = t(ctx, 'list.sep');
    // the template, once per List: its widgets (a site template's: its one section's), and
    // whether its image sits apart from the text
    const template = siteTpl
      ? structuredClone(itemWidgets(siteTpl))
      : presetWidgets(preset.id, ctx, source, {
          open: t(ctx, 'list.open'),
          // an inner List on a property ({ image, title, index } items)
          propertyItems: !!widget.keys,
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
    const dw = siteTpl && (widget.depth || 1) < 2 ? detailsOf(siteTpl) : null;
    const detTpl = dw ? templateOf(ctx, dw.config?.template) : null;
    const opens = !!detTpl;
    const several = opens && dw.config?.several === true;
    const detailsTpl = opens ? structuredClone(itemWidgets(detTpl)) : [];
    const link = opens ? false : siteTpl ? siteTpl.clickable !== false : preset.link;
    // the item style (./item-style.js): the template's own, else the preset's
    // a site template's style without the keys the grid took over (gone: ewcms check warns, the
    // render ignores them; a fill key is no style key at all)
    const look = styleMarkup(siteTpl ? gridStyle(siteTpl.style) : presetStyle(preset.id));
    // tpl-<id>: its colors, the Role colors' sub-roles of this template (src/render/colors.js)
    const tplClass = templateClass(siteTpl ? c.template : preset.id);
    const liClass = ['li', `li--${shape}`, tplClass, ...look.cls].join(' ');
    const liStyle = look.vars ? ` style="${esc(look.vars)}"` : '';
    const imageFirst = !opens && !siteTpl && preset.imageFirst && template[0]?.type === 'image';
    const siteTemplate = !!siteTpl;
    // Click to enlarge (config.enlarge): a grid on a page whose items neither link nor open;
    // each item with an image gets a button to it in the viewer (photoAt: its place there)
    const wantsEnlarge =
      c.enlarge === true && c.arrangement !== 'carousel' && (widget.depth || 1) < 2;
    const enlarge = wantsEnlarge && !opens && !link;
    if (wantsEnlarge && !enlarge)
      warnOnce(
        `${contentPath(widget.file)}: List ${widget.id}: Click to enlarge can't use items that link or open: it shows as a plain grid`,
        'layout',
      );
    let photoCount = 0;
    const photoAt = items.map((it) => (enlarge && imageOfItem(it) ? photoCount++ : -1));
    // its one section (./item-grid.js): an item's height (fit, or custom: at least its rows)
    const itemSec = siteTpl ? itemSection(siteTpl) : null;
    const detailsSec = detTpl ? itemSection(detTpl) : null;
    const missing = new Map(); // name -> how many items have no value for it
    const out = items.map((item, i) => {
      const at = widget.indexOf ? widget.indexOf(item) : i;
      const itemHrefLink = item?.id ? { item: { source, id: item.id } } : undefined;
      // parent: an inner List's outer item ({ of: "parent" } parts, ./nested.js)
      const own = isObject(item) ? item : {};
      // a source with no [param] page: the item's own link property, when it has one
      const ownLink = hasLinkProperty(ctx, source) ? own.link : undefined;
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
      // the item itself a link (Whole item clickable): a Button inside it is no link of its own,
      // or the browser splits the nested <a> and breaks the item's grid (#82)
      const url = ownLink
        ? hrefOf(ctx, ownLink, 'a List item') || ''
        : link && itemHrefLink
          ? itemHref(ctx, source, item)
          : '';
      // the stretched link (#83): the item is a div; one real <a class="li__link"> inside it
      // covers the whole item, so a Button inside keeps its own link
      const linked = !!(link && url);
      const one = (w, cls = '', j = -1) => {
        // off: not on the public page; in the editor the item grid renders it hidden
        if (w?.config?.enabled === false && !editable) return { html: '', missing: [] };
        // a Button with itemLink ("Item's link"): the item's link, its link property or its page
        const filled = forItem(w, scope, ownLink ?? itemHrefLink, sep);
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
      // the item link: on the title (its .li__w becomes the <a>), else an empty <a class="li__link">
      let body = inner;
      if (linked) {
        const href = ` href="${esc(url)}"`;
        const title = /<div class="li__w li__(?:title|name)[^"]*"[^>]*>(?:(?!<a[\s>])[\s\S])*?<\/div>\s*<\/div>\s*<\/div>/.exec(body);
        if (title) {
          const t = title[0];
          const open = t.indexOf('>') + 1;
          const attrs = t.slice(4, open - 1).replace('class="', 'class="li__link ');
          const a = `<a${attrs}${href}>` + t.slice(open, t.lastIndexOf('</div>')) + '</a>';
          body = body.slice(0, title.index) + a + body.slice(title.index + t.length);
        } else body += `<a class="li__link li__link--cover" aria-label="${esc(nameOf(dw?.config?.screenReaderName, numbered) || '')}"${href}></a>`;
      }
      const opensAttr = opens
        ? ` data-opens${open ? ' data-open' : ''}${item?.id ? ` data-item="${esc(item.id)}"` : ''}`
        : '';
      // hidden until the client wires it: without JavaScript the grid stays a plain grid
      const photo = photoAt[i];
      if (photo >= 0)
        body += `<button class="li__enlarge" type="button" data-enlarge="${photo}" aria-haspopup="dialog" aria-label="${esc(t(ctx, 'enlarge.open', { n: photo + 1 }))}" hidden></button>`;
      return `<div class="${liClass}${linked ? ' li--link' : ''}${opens ? ' li--opens' : ''}${photo >= 0 ? ' li--enlarge' : ''}"${liStyle}${opensAttr} data-list-item data-anim-item>${body}</div>`;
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
    const photoOf = (o) => {
      const own = { ...creditsOf(o), ...o };
      return { image: imageOfItem(o), credit: own.credit, creditUrl: own.creditUrl };
    };
    // the viewer: the carousel's own markup in a dialog, each photo at a large size
    const photos = items.filter((_, i) => photoAt[i] >= 0).map((it) => photoOf(it));
    const viewer = photos.length
      ? `<dialog class="list__enlarge" data-enlarge-viewer aria-label="${esc(t(ctx, 'enlarge.viewer'))}"><button class="list__enlarge-close glass" type="button" data-enlarge-close>${esc(t(ctx, 'enlarge.close'))}</button>${carouselHtml(
          ctx,
          {
            id: `${widget.id}-enlarge`,
            label: t(ctx, 'enlarge.viewer'),
            slides: photos.map((p) => img(ctx, p.image, { sizes: '100vw' })),
            items: photos,
            grid: '',
            set: { ...carouselOf({}), thumbnails: 'none' },
            t: (k, v) => t(ctx, k, v),
          },
        )}</dialog>`
      : '';
    const body = !items.length
      ? `<p class="list__empty label muted" data-list-empty>${esc(t(ctx, 'list.empty'))}</p>`
      : carousel
        ? carouselHtml(ctx, {
            id: widget.id,
            label: t(ctx, 'carousel.carousel'),
            slides: out,
            items: items.map((it) => photoOf(isObject(it) ? it : {})),
            grid: set.alsoGrid ? gridHtml : '',
            set,
            t: (k, v) => t(ctx, k, v),
          })
        : gridHtml + viewer;
    return `<div class="list list--${shape}" data-arrangement="${carousel ? 'carousel' : 'grid'}" data-cols="${columns}">${body}</div>`;
  },
};

export default list;
