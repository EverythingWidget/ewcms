import { html, esc } from '../../render/helpers.js';
import { hrefOf } from '../../render/hrefs.js';
import { networkOf, socialIcon } from '../../render/social-icons.js';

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
  renderOnChange: [],
  render: (_s, ctx) => {
    const social = Array.isArray(ctx?.site?.social) ? ctx.site.social : [];
    if (!social.length) return '';
    return html`<div class="social-icons">${social.map((s) => linkOf(ctx, s))}</div>`;
  },
};

export default socialIcons;
