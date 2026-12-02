import { esc, editable } from '../helpers.js';
import { cookieBannerOn } from '../consent.js';
import { FOOTER } from '../files.js';
import { t } from '../strings.js';
import { renderSections } from '../layout/index.js';

/**
 * The footer: footer.json's sections, on the page grid like a page's, under every
 * page. Outside the view (layout.js body): page transitions swap the view, not the footer.
 * Empty, it renders nothing visible (the editor gives it a placeholder to click).
 */
export function footer(ctx, route) {
  const sections = ctx.footer?.sections;
  const file = editable ? ` data-page-file="${esc(FOOTER)}"` : '';
  // published only, and only when the banner is on: always in the flow (no jump when the
  // visitor has already chosen). Clicking it reopens the banner (client/consent.js).
  const cookies =
    !editable && cookieBannerOn(ctx.site)
      ? `<p class="site-footer__consent"><button type="button" class="site-footer__cookies" data-consent-settings>${esc(t(ctx, 'consent.settings'))}</button></p>`
      : '';
  return `<footer class="site-footer" data-footer${file}>${renderSections(ctx, route, FOOTER, sections)}${cookies}</footer>`;
}
