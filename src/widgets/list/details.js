import { isObject } from '../../render/is.js';
import { isTemplateId } from '../../render/content/files.js';
import { itemWidgets } from './item-grid.js';
import { segmentText } from '../../render/layout/segments.js';
import { esc } from '../../render/helpers.js';

export const DETAILS_KEYS = ['template', 'several', 'icon', 'screenReaderName', 'open'];
export const ICONS = ['plus', 'none'];
export const OPENS = ['none', 'first'];

export const details = {
  type: 'details',
  label: 'Summary and details',
  icon: 'plus-minus',
  line: 'An item that opens, with its details below',
  sketch: 'details',
  drawing: ['width-70 height-8', 'pill'],
  templateOnly: true,
  renderOnChange: [
    'config.template',
    'config.several',
    'config.icon',
    'config.screenReaderName',
    'config.open',
  ],
  onePerTemplate: true,
  noNesting: true,
  clearsClickable: true,
  check: (w, at) => detailsWidgetProblems(w, at),
  inTemplate: {
    keys: ['id', 'type', 'role', 'layout', 'layer', 'size', 'aspect', 'config'],
    fields: [
      {
        key: 'config/template',
        label: 'Details template',
        type: 'select',
        options: 'detailsTemplates',
        empty: 'Pick a template',
        help: 'What opens below the summary, filled from the same item',
        value: (w) => w.config?.template || '',
        write: (v) => v || undefined,
        editTemplate: true,
      },
      {
        key: 'config/several',
        label: 'Several open at once',
        type: 'boolean',
        help: 'Off: opening one closes the open one',
        value: (w) => w.config?.several === true,
      },
      {
        key: 'config/icon',
        label: 'Icon',
        type: 'select',
        options: [
          ['plus', '+ / ×'],
          ['none', 'None'],
        ],
        value: (w) => w.config?.icon || 'plus',
      },
      {
        key: 'config/screenReaderName',
        label: 'Screen reader name',
        type: 'select',
        options: 'propertiesOrSummary',
        value: (w) => w.config?.screenReaderName?.[0]?.property || '',
        write: (v) => (v ? [{ property: v }] : undefined),
      },
      {
        key: 'config/open',
        label: 'First item open',
        type: 'boolean',
        help: 'Off: every item starts closed',
        value: (w) => w.config?.open === 'first',
        write: (v) => (v ? 'first' : undefined),
      },
    ],
  },
};

export const detailsOf = (tpl) => itemWidgets(tpl).find((w) => w?.type === 'details') || null;

export const toggleHtml = (w) =>
  w?.config?.icon === 'none'
    ? ''
    : `<div class="li__toggle" aria-hidden="true"><i></i><i></i></div>`;

export function nameOf(segments, item) {
  if (typeof segments === 'string') return segments;
  if (!Array.isArray(segments)) return '';
  return segments
    .map((p) =>
      typeof p?.t === 'string'
        ? p.t
        : typeof p?.property === 'string'
          ? segmentText(p, { item })
          : '',
    )
    .join('')
    .trim();
}

export function opensHtml(id, summary, details, open, name = '') {
  const label = name ? ` aria-label="${esc(name)}"` : '';
  const sum = typeof summary === 'string' ? { body: summary, style: '' } : summary;
  const det = typeof details === 'string' ? { body: details, style: '' } : details;
  const sumCls = sum.style ? ' sec sec--item' : '';
  const sumStyle = sum.style ? ` style="${esc(sum.style)}"` : '';
  const detCls = det.style ? ' sec sec--item' : '';
  const detStyle = det.style ? ` style="${esc(det.style)}"` : '';
  return (
    `<div class="li__summary${sumCls}" id="${id}-s" role="button" tabindex="0" aria-expanded="${open}" aria-controls="${id}-d"${label}${sumStyle}>${sum.body}</div>` +
    `<div class="li__details" id="${id}-d" role="region" aria-labelledby="${id}-s"${open ? '' : ' inert'}><div class="li__details-in${detCls}"${detStyle}>${det.body}</div></div>`
  );
}

const isSegments = (v) => Array.isArray(v) && v.every((p) => typeof p === 'string' || isObject(p));

export function detailsWidgetProblems(w, at) {
  const out = [];
  const c = w.config;
  if (!isObject(c)) return [`${at}.config must be an object: { "template": "tpl-…" }`];
  for (const k of Object.keys(c))
    if (!DETAILS_KEYS.includes(k))
      out.push(
        `${at}.config.${k} is not a Summary and details setting (${DETAILS_KEYS.join(', ')})`,
      );
  if (!isTemplateId(c.template))
    out.push(`${at}.config.template must be the details' template id ("tpl-…")`);
  if (c.several !== undefined && typeof c.several !== 'boolean')
    out.push(`${at}.config.several must be true or false`);
  if (c.icon !== undefined && !ICONS.includes(c.icon))
    out.push(`${at}.config.icon must be ${ICONS.join(' or ')}`);
  if (c.open !== undefined && !OPENS.includes(c.open))
    out.push(`${at}.config.open must be ${OPENS.join(' or ')}`);
  if (
    c.screenReaderName !== undefined &&
    typeof c.screenReaderName !== 'string' &&
    !isSegments(c.screenReaderName)
  )
    out.push(
      `${at}.config.screenReaderName must be a text or segments ([{ "property": "title" }])`,
    );
  if (c.label !== undefined) out.push(`${at}.config.label is "screenReaderName"`);
  return out;
}

export function detailsProblems(d) {
  const out = [];
  const ws = itemWidgets(d);
  const at = ws.flatMap((w, i) => (w?.type === 'details' ? [i] : []));
  if (!at.length) return out;
  if (at.length > 1) out.push('One "details" widget per template');
  if (d.clickable !== false)
    out.push(
      'An item with Summary and details can\'t also be a link: set "clickable": false (a button in its details can link)',
    );
  ws.forEach((w, i) => {
    if (w?.type === 'button')
      out.push(
        `sections.0.widgets.${i}: no button in the summary (the summary is the item's button)`,
      );
  });
  return out;
}

const hasSegments = (v) =>
  Array.isArray(v)
    ? v.some(
        (x) => (x && typeof x === 'object' && typeof x.property === 'string') || hasSegments(x),
      )
    : isObject(v)
      ? Object.values(v).some(hasSegments)
      : false;

const canHide = (w) =>
  !(w?.type === 'details' && w.config?.icon !== 'none') &&
  w?.config?.missing !== 'show' &&
  (w?.type === 'details' ||
    hasSegments(w) ||
    (Array.isArray(w?.config?.needs) && w.config.needs.length > 0));

export function detailsWarnings(templates = {}) {
  const out = [];
  for (const [id, tpl] of Object.entries(templates || {})) {
    const dw = detailsOf(tpl);
    if (!dw || !isTemplateId(dw.config?.template)) continue;
    if (itemWidgets(tpl).every(canHide))
      out.push({
        level: 'warning',
        message: `templates/${id}.json: Its summary can be empty: an item could have nothing to click (every summary widget can be hidden; the +/× icon, or a widget set to Show empty, keeps it)`,
      });
    const inner = templates[dw.config.template];
    if (!inner)
      out.push({
        level: 'error',
        message: `templates/${id}.json: its details' template "${dw.config.template}" is missing (content/templates/${dw.config.template}.json)`,
      });
    else if (detailsOf(inner))
      out.push({
        level: 'error',
        message: `templates/${id}.json: its details' template "${dw.config.template}" has Summary and details of its own (one level only)`,
      });
  }
  return out;
}
