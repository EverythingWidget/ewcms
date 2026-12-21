import { html, esc } from '../../render/helpers.js';
import { hrefOf } from '../../render/hrefs.js';
import { networkOf, socialIcon } from '../../render/social-icons.js';

const SIZES = ['small', 'medium', 'large'];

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
  renderOnChange: ['config.size'],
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
  ],
  render: (s, ctx) => {
    const social = Array.isArray(ctx?.site?.social) ? ctx.site.social : [];
    if (!social.length) return '';
    const size = SIZES.includes(s?.config?.size) ? s.config.size : 'medium';
    return html`<div class="social-icons" data-size="${size}">${social.map((s) => linkOf(ctx, s))}</div>`;
  },
};

export default socialIcons;
