import { esc, editable } from '../helpers.js';
import { cookieBannerOn } from '../consent.js';
import { FOOTER } from '../content/files.js';
import { withRoleColors } from '../theme/colors.js';
import { t } from '../content/strings.js';
import { followsDivider, lastShownSection, renderSections } from '../layout/index.js';

export function footer(ctx, route) {
  const sections = ctx.footer?.sections;
  const file = editable ? ` data-page-file="${esc(FOOTER)}"` : '';
  const cookies =
    !editable && cookieBannerOn(ctx.site)
      ? `<p class="${withRoleColors('site-footer__consent', lastShownSection(sections)?.roleColorsName)}"><button type="button" class="site-footer__cookies" data-consent-settings>${esc(t(ctx, 'consent.settings'))}</button></p>`
      : '';
  const above = lastShownSection(ctx.pages?.[route.id]?.sections);
  const under = followsDivider(above, sections) ? ' site-footer--under-divider' : '';
  return `<footer class="site-footer${under}" data-footer${file}>${renderSections(
    ctx,
    route,
    FOOTER,
    sections,
    {
      above,
    },
  )}${cookies}</footer>`;
}
