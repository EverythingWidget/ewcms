import { templateClass } from '../../render/theme/colors.js';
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
import { contentPath, templateFile } from '../../render/content/files.js';
import { isObject } from '../../render/is.js';
import { t } from '../../render/content/strings.js';
import { keysOf, resolveWidget } from '../../render/layout/resolve.js';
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
import { isTemplateId } from '../../render/content/files.js';
import { hrefOf, newTabAttrs } from '../../render/hrefs.js';
import { hasLinkProperty } from './item-link.js';
import { showOnlyItems, showOnlyOf, showOnlyProblem } from './show-only.js';
import { presetStyle, styleMarkup } from './item-style.js';
import { itemGridBody, itemGridVars } from './item-grid-render.js';
import { withRootAttrs } from '../../render/layout/root-attrs.js';
import { gridStyle, itemSection, itemWidgets } from './item-grid.js';
import { templateOfPath } from './template-preview.js';
import { detailsOf, nameOf, opensHtml, toggleHtml } from './details.js';
import { innerItems, innerKeys } from './nested.js';
import {
  enlargeBackgroundProblem,
  enlargeProblem,
  innerListProblems,
  listChecks,
} from './checks.js';
import {
  CAROUSEL,
  CAROUSEL_KEYS,
  VISIBLE_KEYS,
  carouselHtml,
  carouselOf,
  carouselProblems,
  withArrangement,
} from './carousel.js';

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
  {
    key: 'visible',
    label: 'Visible slides',
    type: 'number',
    min: 1,
    step: 0.5,
  },
  { key: 'visiblePhone', label: 'Phone visible slides', type: 'number', min: 1, step: 0.5 },
].map((r) => ({
  ...r,
  tab: 'layout',
  when: { pointer: '/config/arrangement', is: 'carousel' },
  default: r.type === 'number' ? 1 : CAROUSEL[r.key][0],
}));
const ENLARGE_ROW = {
  key: 'enlarge',
  label: 'Click to enlarge',
  type: 'boolean',
  tab: 'layout',
  when: { pointer: '/config/arrangement', not: 'carousel' },
  default: false,
};
const ENLARGE_BACKGROUND_ROW = {
  key: 'enlargeBackground',
  label: 'Viewer background',
  type: 'select',
  options: [
    ['dark', 'Dark'],
    ['light', 'Light'],
  ],
  tab: 'layout',
  when: [
    { pointer: '/config/arrangement', not: 'carousel' },
    { pointer: '/config/enlarge', is: true },
  ],
  default: 'dark',
};

const COLUMNS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
export const MAX_GAP = 24;
const gapOf = (c) => (Number.isInteger(c?.gap) && c.gap >= 0 ? Math.min(c.gap, MAX_GAP) : 0);
const phoneGapOf = (c) =>
  Number.isInteger(c?.phoneGap) && c.phoneGap >= 0 && c.phoneGap <= MAX_GAP ? c.phoneGap : null;
const gapProblem = (gap, key = 'gap') =>
  gap === undefined || (Number.isInteger(gap) && gap >= 0 && gap <= MAX_GAP)
    ? ''
    : `config.${key} must be a whole number of cells from 0 to ${MAX_GAP} (0: the items side by side)`;
const PHONE_COLUMNS = ['1', '2', '3', '4', '5', '6'];

function linkOnTitleOrCover(body, hrefAttr, coverLabel) {
  const title =
    /<div class="[^"]*\bli__(?:title|name)\b[^"]*"[^>]*>(?:(?!<a[\s>])[\s\S])*?<\/div>/.exec(
      body,
    );
  if (!title) {
    return (
      body +
      `<a class="li__link li__link--cover" aria-label="${esc(coverLabel)}"${hrefAttr}></a>`
    );
  }
  const t = title[0];
  const open = t.indexOf('>') + 1;
  const attrs = t.slice(4, open - 1).replace('class="', 'class="li__link ');
  const a = `<a${attrs}${hrefAttr}>` + t.slice(open, t.lastIndexOf('</div>')) + '</a>';
  return body.slice(0, title.index) + a + body.slice(title.index + t.length);
}

function itemEd(file, sectionId, widget) {
  if (!file || !sectionId || !widget?.id) return () => '';
  return (path, type, opts) => {
    const keys = [path].flat();
    const value = keys.reduce((v, k) => v?.[k], widget);
    const parts = ['sections', sectionId, 'widgets', widget.id, ...keys];
    if (!isSegments(value)) return ed(file, parts, type, opts);
    if (!editable) return '';
    return ` data-bound="${esc(editRef(file, parts))}"`;
  };
}

function itemWidget(w, ctx, scope, { hide, api, cls = '' }) {
  const def = WIDGET_TYPES[w.type];
  if (w.type === 'details') return { html: toggleHtml(w), missing: [] };
  if (w.type === 'list') {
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
      html: withRootAttrs(out, { cls: `li__inner${w.role ? ` li__${w.role}` : ''}` }),
      missing: [],
    };
  }
  const gone = missingState(ctx, w, def, scope, { hide });
  if (gone.skip) return { html: '', missing: gone.missing };
  const data = resolveWidget(w, def, { ...scope, placeholders: editable });
  const out = def.render(data, ctx, { ...api, scopeItems: scope.items, ed: api.ed || (() => '') });
  return {
    html: withRootAttrs(out, { cls: `${w.role ? `li__${w.role}` : ''}${cls}`, attrs: gone.attr }),
    missing: gone.all ? gone.missing : [],
  };
}

function forItem(w, scope, link, sep) {
  if (w.facts)
    return {
      ...w,
      body: [{ ...w.body[0], text: factsRuns(w.facts, (p) => segmentEmpty(p, scope), sep) }],
    };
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

const innerMode = (w) => (w.source?.mode === 'item' ? 'all' : w.source?.mode);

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

const list = {
  type: 'list',
  added: { size: 'auto', span: 'all' },
  list: true,
  noNesting: true,
  listLead: true,
  showOnly: (widget, items) => showOnlyItems(items, showOnlyOf(widget)),
  label: 'List',
  icon: 'table-list',
  line: 'An item per entry of a source, in a look you pick',
  sketch: 'list',
  drawing: [{ grid: 3 }, 'width-40 height-4'],
  inTemplate: {
    fields: TEMPLATE_FIELDS,
    source: true,
    check: (w, at) => innerListProblems(w, at, gapProblem),
  },
  checkBindings: listChecks,
  renderOnChange: [
    'config.template',
    'config.arrangement',
    'config.columns',
    'config.phoneColumns',
    'config.phoneGap',
    'config.showOnly',
    ...CAROUSEL_KEYS.map((k) => `config.${k}`),
    ...VISIBLE_KEYS.map((k) => `config.${k}`),
    'config.enlarge',
    'config.enlargeBackground',
  ],
  templateOf: (w) => w?.config?.template,
  config: [
    {
      key: 'template',
      label: 'Template',
      type: 'select',
      lead: true,
      also: isTemplateId,
      options: PRESETS.map((p) => [p.id, p.label]),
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
      writeConfig: withArrangement,
    },
    {
      key: 'columns',
      label: 'Columns',
      type: 'select',
      tab: 'layout',
      width: 'half',
      options: COLUMNS.map((n) => [n, n]),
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
      min: 0,
      max: MAX_GAP,
      inPlace: { on: '.list__items--grid', var: '--list-gap', value: (c) => gapOf(c) || null },
      phone: {
        key: 'phoneGap',
        label: 'Phone space between items',
        min: 0,
        max: MAX_GAP,
      },
    },
    ENLARGE_ROW,
    ENLARGE_BACKGROUND_ROW,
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
    const ebp = enlargeBackgroundProblem(widget.config);
    if (ebp) out.push(ebp);
    const gp = gapProblem(widget.config?.gap);
    if (gp) out.push(gp);
    const pgp = gapProblem(widget.config?.phoneGap, 'phoneGap');
    if (pgp) out.push(pgp);
    const so = showOnlyProblem(widget.config?.showOnly);
    if (so) out.push(so);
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
    const source = widget.source || '';
    const siteTpl = templateOf(ctx, c.template);
    if (isTemplateId(c.template) && !siteTpl)
      warnProblem(
        `template "${c.template}" is missing (content/templates/${c.template}.json): pick another template or add that file; until then it shows Card`,
      );
    const preset = presetOf(siteTpl ? 'preset:card' : c.template);
    const columns = COLUMNS.includes(String(c.columns)) ? String(c.columns) : preset.columns || '3';
    const gap = gapOf(c);
    const phoneGap = phoneGapOf(c);
    const phoneCols = PHONE_COLUMNS.includes(String(c.phoneColumns)) ? String(c.phoneColumns) : '';
    const listHide = hideMissing(c);
    const items = widget.items || [];
    const keys = new Set([
      ...(widget.keys || keysOf(ctx, source) || []),
      'number',
      'back',
      'credit',
      'creditUrl',
    ]);
    const back = ctx.route?.parent ?? (source ? sourcePage(ctx, source) : '') ?? '';
    const shape = siteTpl ? 'template' : preset.id.slice('preset:'.length);
    const sep = t(ctx, 'list.sep');
    const template = siteTpl
      ? structuredClone(itemWidgets(siteTpl))
      : presetWidgets(preset.id, ctx, source, {
          open: t(ctx, 'list.open'),
          propertyItems: !!widget.keys,
        });
    const imageKey = template.find((w) => w?.type === 'image')?.src?.[0]?.property || 'image';
    const imageOfItem = (o) => (typeof o?.[imageKey] === 'string' ? o[imageKey] : undefined);
    const creditsOf = (o) => {
      const p = imageOfItem(o);
      if (!p) return {};
      const cr = creditOf(ctx, p);
      return { credit: creditText(cr), creditUrl: cr?.source || '' };
    };
    const dw = siteTpl && (widget.depth || 1) < 2 ? detailsOf(siteTpl) : null;
    const detTpl = dw ? templateOf(ctx, dw.config?.template) : null;
    const opens = !!detTpl;
    const several = opens && dw.config?.several === true;
    const detailsTpl = opens ? structuredClone(itemWidgets(detTpl)) : [];
    const link = opens ? false : siteTpl ? siteTpl.clickable !== false : preset.link;
    const look = styleMarkup(siteTpl ? gridStyle(siteTpl.style) : presetStyle(preset.id));
    const tplClass = templateClass(siteTpl ? c.template : preset.id);
    const liClass = ['li', `li--${shape}`, tplClass, ...look.cls].join(' ');
    const imageFirst = !opens && !siteTpl && preset.imageFirst && template[0]?.type === 'image';
    const siteTemplate = !!siteTpl;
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
    const itemSec = siteTpl ? itemSection(siteTpl) : null;
    const detailsSec = detTpl ? itemSection(detTpl) : null;
    const missingCountByName = new Map();
    const out = items.map((item, i) => {
      const at = widget.indexOf ? widget.indexOf(item) : i;
      const itemHrefLink = item?.id ? { item: { source, id: item.id } } : undefined;
      const own = isObject(item) ? item : {};
      const ownLink = hasLinkProperty(ctx, source) ? own.link : undefined;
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
      const previewId = templateOfPath(ctx.route?.path || '');
      const editFile =
        editable && previewId && c.template === previewId ? templateFile(previewId) : '';
      const url = ownLink
        ? hrefOf(ctx, ownLink, 'a List item') || ''
        : link && itemHrefLink
          ? itemHref(ctx, source, item)
          : '';
      const linked = !!(link && url);
      const one = (w, cls = '', sectionId = '') => {
        if (w?.config?.enabled === false && !editable) return { html: '', missing: [] };
        const resolvedLink = w.sub
          ? itemHrefLink
            ? { ...itemHrefLink, sub: w.sub }
            : undefined
          : (ownLink ?? itemHrefLink);
        const filled = forItem(w, scope, resolvedLink, sep);
        if (!filled) return { html: '', missing: [] };
        const hide = filled.config?.missing !== undefined ? hideMissing(filled.config) : listHide;
        return itemWidget(filled, ctx, scope, {
          hide,
          api: { ...api, ed: itemEd(editFile, sectionId, filled) },
          cls,
        });
      };
      const ws = [...template, ...detailsTpl].map((w, j) =>
        one(w, '', j < template.length ? itemSec?.id || '' : ''),
      );
      ws.forEach((w) => w.missing.forEach((n) => missingCountByName.set(n, (missingCountByName.get(n) || 0) + 1)));
      const all = ws.map((w) => w.html);
      const parts = all.slice(0, template.length);
      const [first, ...rest] = parts;
      const open = opens && i === 0 && (editable || dw.config?.open === 'first');
      const directGrid = siteTemplate && !opens;
      const needsTextWrap =
        imageFirst && (look.cls.includes('li--over-bottom') || look.cls.includes('li--beside'));
      const inner = opens
        ? opensHtml(
            `${widget.id}-${i + 1}`,
            { body: itemGridBody(template, parts), style: itemGridVars(template, itemSec) },
            {
              body: itemGridBody(detailsTpl, all.slice(template.length)),
              style: itemGridVars(detailsTpl, detailsSec),
            },
            open,
            nameOf(dw.config?.screenReaderName, numbered),
          )
        : directGrid
          ? itemGridBody(template, parts)
          : needsTextWrap
            ? `${first}<div class="li__text">${rest.join('')}</div>`
            : parts.join('');
      let body = inner;
      if (linked) {
        body = linkOnTitleOrCover(
          body,
          ` href="${esc(url)}"${ownLink ? newTabAttrs(ownLink, url) : ''}`,
          nameOf(dw?.config?.screenReaderName, numbered) || '',
        );
      }
      const opensAttr = opens
        ? ` data-opens${open ? ' data-open' : ''}${item?.id ? ` data-item="${esc(item.id)}"` : ''}`
        : '';
      const photo = photoAt[i];
      if (photo >= 0) {
        body += `<button class="li__enlarge" type="button" data-enlarge="${photo}" aria-haspopup="dialog" aria-label="${esc(t(ctx, 'enlarge.open', { n: photo + 1 }))}" hidden></button>`;
      }
      const gridVars = directGrid ? itemGridVars(template, itemSec) : '';
      const combinedVars = [look.vars, gridVars].filter(Boolean).join(';');
      const itemStyleAttr = combinedVars ? ` style="${esc(combinedVars)}"` : '';
      return `<div class="${liClass}${directGrid ? ' sec sec--item' : ''}${linked ? ' li--link' : ''}${opens ? ' li--opens' : ''}${photo >= 0 ? ' li--enlarge' : ''}"${itemStyleAttr}${opensAttr} data-list-item data-anim-item>${body}</div>`;
    });
    if (!editable)
      for (const [name, n] of missingCountByName)
        warnOnce(
          `${contentPath(widget.file)}: List ${widget.id}: ${n} of ${items.length} items have no {${name}}: ${listHide ? 'its widget is hidden there' : 'it shows empty'}`,
          'layout',
        );
    const gridHtml = `<div class="list__items list__items--grid" style="--list-cols:${columns}${gap ? `;--list-gap:${gap}` : ''}${phoneCols ? `;--list-mcols:${phoneCols}` : ''}${phoneGap !== null ? `;--list-mgap:${phoneGap}` : ''}" data-cols="${columns}" data-phone-cols="${phoneCols || '1'}"${opens ? ` data-opens="${several ? 'several' : 'one'}"` : ''}>${out.join('')}</div>`;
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
    const photos = items.filter((_, i) => photoAt[i] >= 0).map((it) => photoOf(it));
    const enlargeBg = c.enlargeBackground === 'light' ? 'light' : 'dark';
    const viewer = photos.length
      ? `<dialog class="list__enlarge" data-enlarge-viewer data-enlarge-bg="${enlargeBg}" aria-label="${esc(t(ctx, 'enlarge.viewer'))}">${carouselHtml(
          ctx,
          {
            id: `${widget.id}-enlarge`,
            label: t(ctx, 'enlarge.viewer'),
            slides: photos.map((p) => img(ctx, p.image, { sizes: '100vw' })),
            items: photos,
            grid: '',
            set: { ...carouselOf({}), thumbnails: 'none' },
            t: (k, v) => t(ctx, k, v),
            viewer: true,
            closeLabel: t(ctx, 'enlarge.close'),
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
            set: { ...set, visible: c.visible, visiblePhone: c.visiblePhone, gap: gapOf(c), phoneGap },
            t: (k, v) => t(ctx, k, v),
          })
        : gridHtml + viewer;
    return `<div class="list list--${shape}" data-arrangement="${carousel ? 'carousel' : 'grid'}" data-cols="${columns}">${body}</div>`;
  },
};

export default list;
