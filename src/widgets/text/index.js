import { esc, html, editable } from '../../render/helpers.js';
import { PLACEHOLDER, checkBody, lineText, renderBody } from '../../render/text.js';
import { knownName, segmentLabel, segmentText } from '../../render/layout/segments.js';
import { keysOf } from '../../render/layout/bindings.js';
import { hrefOf } from '../../render/hrefs.js';
import { ROLES, roleOf } from '../../render/colors-model.js';
import { STYLE_KEYS } from '../list/item-style.js';

const setsOf = (ctx) =>
  Object.fromEntries(
    Object.entries(ctx.sources || {})
      .filter(([, list]) => Array.isArray(list))
      .map(([set, list]) => [
        set,
        { ids: list.map((it) => it?.id).filter(Boolean), keys: [...(keysOf(ctx, set) || [])] },
      ]),
  );

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const GAP = 'gap';
const px = (list) => list.map((n) => [n, `${n} px`]);
export const cardFillCss = (fill) =>
  roleOf(fill)
    ? `var(${roleOf(fill).css})`
    : typeof fill === 'string' && HEX.test(fill)
      ? fill
      : '';

function cardProblems(config) {
  const c = config && typeof config === 'object' ? config : {};
  const out = [];
  if (c.fill !== undefined && !cardFillCss(c.fill))
    out.push(
      `"config.fill" must be a theme role (${ROLES.map((r) => r.key).join(', ')}) or a hex color (#rrggbb), or left out for no card`,
    );
  if (
    c.opacity !== undefined &&
    !(Number.isInteger(c.opacity) && c.opacity >= 0 && c.opacity <= 100)
  )
    out.push('"config.opacity" must be a whole number from 0 to 100');
  for (const key of ['padding', 'radius'])
    if (c[key] !== undefined && !STYLE_KEYS[key].includes(c[key]))
      out.push(`"config.${key}" must be one of ${STYLE_KEYS[key].join(', ')}`);
  return out;
}

function cardStyle(config) {
  const c = config && typeof config === 'object' ? config : {};
  const fill = cardFillCss(c.fill);
  if (!fill) return '';
  const pct = Number.isInteger(c.opacity) ? Math.min(100, Math.max(0, c.opacity)) : 100;
  const bg = pct < 100 ? `color-mix(in srgb, ${fill} ${pct}%, transparent)` : fill;
  const vars = [`--text-card-fill:${bg}`];
  if (STYLE_KEYS.padding.includes(c.padding)) vars.push(`--text-card-pad:${c.padding}px`);
  if (STYLE_KEYS.radius.includes(c.radius)) vars.push(`--text-card-radius:${c.radius}px`);
  return vars.join(';');
}

export const text = {
  type: 'text',
  pageItem: true,
  // 80 of 120 columns, so a heading or a paragraph does not wrap at every word.
  added: { size: 'auto', span: 80 },
  label: 'Text',
  icon: 'font',
  line: 'Titles, paragraphs, labels: any text',
  sketch: 'text',
  drawing: ['width-40 height-4', 'width-70 height-12', 'width-90 height-4', 'width-60 height-4'],
  placement: { axes: 'v', box: false, place: 'top' },
  fitWidth: true,
  settings: [{ key: 'body', label: 'Text', type: 'rich' }],
  inTemplate: {
    missing: true,
    join: true,
    check: (w, at) =>
      Array.isArray(w.body) && w.body.length > 1
        ? [
            `${at}: a template's Text has one line (this one has ${w.body.length}): place each line as a Text of its own on the template's grid`,
          ]
        : [],
  },
  hint:
    'Type the text in the preview: with the widget picked, just type (or press Enter, or ' +
    'double-click it). Styles, bold, links and Full-width line are in its toolbar.',
  renderOnChange: ['body', 'config.fill', 'config.opacity', 'config.padding', 'config.radius'],
  config: [
    {
      key: 'fill',
      label: 'Fill',
      type: 'select',
      tab: GAP,
      options: ROLES.map((r) => [r.key, r.label]),
      also: (v) => !!cardFillCss(v),
    },
    { key: 'opacity', label: 'Opacity', type: 'number', tab: GAP, min: 0, max: 100, default: 100 },
    { key: 'padding', label: 'Padding', type: 'select', tab: GAP, options: px(STYLE_KEYS.padding) },
    { key: 'radius', label: 'Radius', type: 'select', tab: GAP, options: px(STYLE_KEYS.radius) },
  ],
  defaults: { body: [{ style: 'paragraph', text: [] }], config: {} },
  check: (widget) => [
    ...(widget.body === undefined ? [] : checkBody(widget.body)),
    ...cardProblems(widget.config),
  ],
  // A title with a property in it names the item, not the page.
  pageTitle: (widget) =>
    Array.isArray(widget.body) && widget.body.some((l) => l?.style === 'title')
      ? { title: lineText(widget.body, 'title') }
      : null,
  render: (s, ctx, widget) => {
    const body = Array.isArray(s.body) ? s.body : [];
    const scope = {
      item: widget.item,
      sources: ctx.sources,
      keys: keysOf(ctx, widget.source),
      items: widget.scopeItems,
      parent: widget.parent,
      keysOfSet: (set) => keysOf(ctx, set),
    };
    const known = editable ? (name) => knownName(name, scope) : null;
    const names = editable
      ? ` data-names="${[...new Set([...(scope.keys || []), ...Object.keys(widget.item || {}), ...(widget.scopeItems ? ['items'] : [])])].join(' ')}" data-sets="${esc(JSON.stringify(setsOf(ctx)))}"`
      : '';
    const value = (r) => segmentText(r, scope) || (editable ? segmentLabel(r) : '');
    const firstTitle = body.findIndex((l) => l?.style === 'title');
    const hasOwnMotion = typeof s.motion?.animation === 'string';
    const attrs = (i, style) =>
      style === 'title' && i === firstTitle
        ? ' data-anim="page.title"'
        : !hasOwnMotion && firstTitle >= 0 && i > firstTitle
          ? ' data-anim="page.intro"'
          : '';
    const card = cardStyle(s.config);
    return html`<div class="text${card ? ' text--card' : ''}"${
      card ? ` style="${esc(card)}"` : ''
    }>
      <div class="text__body" ${widget.ed('body', 'rich', { inline: true })}${names}>
        ${renderBody(body, {
          value,
          known,
          href: (link) => hrefOf(ctx, link, 'a text link') || '#',
          attrs,
          placeholder: editable ? PLACEHOLDER : '',
        })}
      </div>
    </div>`;
  },
};

export default text;
