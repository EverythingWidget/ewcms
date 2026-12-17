import { esc, html, editable } from '../../render/helpers.js';
import { PLACEHOLDER, checkBody, lineText, renderBody } from '../../render/text.js';
import { knownName, segmentLabel, segmentText } from '../../render/layout/segments.js';
import { keysOf } from '../../render/layout/bindings.js';
import { hrefOf } from '../../render/hrefs.js';

const setsOf = (ctx) =>
  Object.fromEntries(
    Object.entries(ctx.sources || {})
      .filter(([, list]) => Array.isArray(list))
      .map(([set, list]) => [
        set,
        { ids: list.map((it) => it?.id).filter(Boolean), keys: [...(keysOf(ctx, set) || [])] },
      ]),
  );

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
  renderOnChange: ['body'],
  config: [],
  defaults: { body: [{ style: 'paragraph', text: [] }], config: {} },
  check: (widget) => (widget.body === undefined ? [] : checkBody(widget.body)),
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
    return html`<div class="text">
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
