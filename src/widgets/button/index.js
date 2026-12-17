import { html, esc } from '../../render/helpers.js';
import { hrefOf, newTabAttrs } from '../../render/hrefs.js';
import { hasValue } from '../../render/is.js';

export const button = {
  type: 'button',
  added: { size: 'auto', lang: { nl: { label: 'Knop' } } },
  label: 'Button',
  icon: 'arrow-right',
  line: 'A link to a page or a site',
  sketch: 'button',
  drawing: ['pill'],
  goneIfEmpty: ['label', 'config.link'],
  inTemplate: {
    missing: true,
  },
  placement: { axes: 'both', box: true, place: 'left top' },
  renderOnChange: [],
  settings: [{ key: 'label', label: 'Label', blank: 'keep', inTemplate: { properties: true } }],
  config: [
    {
      key: 'link',
      label: 'Link',
      type: 'link',
      newTab: true,
      inPlace: { on: '.buttonwidget .btn', href: true },
      inTemplate: {
        properties: true,
        value: (w) => (Array.isArray(w.config?.link) ? w.config.link : []),
        write: (v) => {
          const runs = Array.isArray(v) ? v : typeof v === 'string' && v ? [{ t: v }] : [];
          return runs.length ? runs : undefined;
        },
        structure: true,
        itemLinkChoice: true,
        help: (w) => (w.itemLink === true ? 'It opens the item’s page' : 'A property: {url}'),
      },
    },
    {
      key: 'style',
      label: 'Style',
      type: 'seg',
      default: 'primary',
      options: [
        ['primary', 'Primary'],
        ['secondary', 'Secondary'],
        ['tertiary', 'Tertiary'],
      ],
      inPlace: {
        on: '.buttonwidget .btn',
        classes: [
          ['btn--secondary', 'secondary'],
          ['btn--tertiary', 'tertiary'],
        ],
      },
    },
    {
      key: 'textOverflow',
      label: 'Text',
      type: 'seg',
      tab: 'layout',
      default: 'clip',
      options: [
        ['wrap', 'Wrap'],
        ['clip', 'Clip'],
      ],
      inPlace: { on: '.buttonwidget', class: 'buttonwidget--wrap', when: 'wrap' },
    },
  ],
  defaults: {
    label: 'Button',
    config: { link: { href: '' } },
    motion: { animation: 'fade-in' },
  },
  unfinished: (w) =>
    hasValue(w.label) ? [] : ['"label" is missing: a button needs its label text'],
  render: (s, ctx, widget) => {
    const href = hrefOf(ctx, s.config?.link, 'a button');
    const label = html`<span${widget?.ed('label') ?? ''}>${esc(s.label)}</span> <span aria-hidden="true">→</span>`;
    const wrap = s.config?.textOverflow === 'wrap' ? ' buttonwidget--wrap' : '';
    const style = ['secondary', 'tertiary'].includes(s.config?.style)
      ? ` btn--${s.config.style}`
      : '';
    return html` <div class="buttonwidget${wrap}">
      ${
        href
          ? html`<a class="btn glass${style}" href="${esc(href)}" ${newTabAttrs(s.config?.link, href)}>${label}</a>`
          : html`<span class="btn glass${style}">${label}</span>`
      }
    </div>`;
  },
};

export default button;
