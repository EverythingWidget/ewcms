import { html, esc } from '../../render/helpers.js';
import { hrefOf } from '../../render/hrefs.js';
import { networkOf, socialIcon } from '../../render/social-icons.js';

const SIZES = ['small', 'medium', 'large'];
const STYLES = ['plain', 'filled'];
const SHAPES = ['circle', 'rounded', 'square'];

const linkOf = (ctx, social) => {
  const name = String(social?.label ?? '');
  const href = hrefOf(ctx, String(social?.url ?? ''), 'a social link');
  const icon = socialIcon(networkOf(href));
  const inside = icon || esc(name);
  if (!href || href === '#')
    return html`<span class="social-icons__link${icon ? '' : ' social-icons__link--text'}">${inside}</span>`;
  return html`<a class="social-icons__link${icon ? '' : ' social-icons__link--text'}" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(name)}">${inside}</a>`;
};

export const socialIcons = {
  type: 'social-icons',
  label: 'Social icons',
  icon: 'share-nodes',
  line: 'The social links from Site settings, as icons',
  sketch: 'social-icons',
  drawing: [{ grid: 4 }],
  placement: { axes: 'both', box: true, place: 'left top' },
  renderOnChange: ['config.size', 'config.style', 'config.shape'],
  config: [
    {
      key: 'size',
      label: 'Size',
      type: 'seg',
      default: 'medium',
      options: [
        ['small', 'Small'],
        ['medium', 'Medium'],
        ['large', 'Large'],
      ],
    },
    {
      key: 'style',
      label: 'Style',
      type: 'seg',
      default: 'plain',
      options: [
        ['plain', 'Plain'],
        ['filled', 'Filled'],
      ],
    },
    {
      key: 'shape',
      label: 'Shape',
      type: 'seg',
      default: 'circle',
      options: [
        ['circle', 'Circle'],
        ['rounded', 'Rounded'],
        ['square', 'Square'],
      ],
      when: { pointer: '/config/style', is: 'filled' },
    },
  ],
  render: (s, ctx) => {
    const social = Array.isArray(ctx?.site?.social) ? ctx.site.social : [];
    if (!social.length) return '';
    const size = SIZES.includes(s?.config?.size) ? s.config.size : 'medium';
    const style = STYLES.includes(s?.config?.style) ? s.config.style : 'plain';
    const filled = style === 'filled' ? ' social-icons--filled' : '';
    const shape = SHAPES.includes(s?.config?.shape) ? s.config.shape : 'circle';
    const shapeAttr = style === 'filled' ? ` data-shape="${shape}"` : '';
    return html`<div class="social-icons${filled}" data-size="${size}"${shapeAttr}>${social.map((s) => linkOf(ctx, s))}</div>`;
  },
};

export default socialIcons;
