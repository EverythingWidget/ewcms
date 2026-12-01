/**
 * Cookie banner and consented Custom code, as written into the published page
 * (the runtime is src/client/consent.js). Off by default: `cookieBanner` is
 * left out of site.json. Gated snippets run only after Accept, and never when
 * the banner is off.
 */
import { esc } from './helpers.js';
import { consentCode } from './custom-code.js';

/** localStorage key on the published site's origin. Values: "accept" | "decline". */
export const CONSENT_KEY = 'ewcms:consent';

/** JSON blob of gated snippets, when the banner is on and any slot is gated. */
export const CONSENT_CODE_ID = 'ewcms-consent-code';

export const DEFAULT_BANNER_TEXT =
  'We use cookies to run optional tools, like analytics. You can accept or decline.';

export const cookieBannerOn = (site) => site?.cookieBanner === true;

export function bannerText(site) {
  const t = typeof site?.cookieBannerText === 'string' ? site.cookieBannerText.trim() : '';
  return t || DEFAULT_BANNER_TEXT;
}

/**
 * Banner bar + optional gated-code JSON blob. Empty in the editor preview, and
 * when the banner is off (gated snippets are not shipped, so they never run).
 * `editable`: same rule as Custom code.
 */
export function consentMarkup(site, page, { editable = false } = {}) {
  if (editable) return '';
  const gated = consentCode(site, page);
  if (!cookieBannerOn(site)) {
    return gated
      ? '<!-- ewcms: gated custom code not shipped: cookie banner is off -->'
      : '';
  }
  const blob = gated
    ? `<script type="application/json" id="${CONSENT_CODE_ID}">${JSON.stringify(gated).replace(/</g, '\\u003c')}</script>`
    : '';
  const text = bannerText(site);
  const bar = `<div class="consent" id="ewcms-consent" hidden>
  <p class="consent__text">${esc(text)}</p>
  <div class="consent__actions">
    <button type="button" class="btn glass consent__accept" data-consent="accept">Accept</button>
    <button type="button" class="consent__decline" data-consent="decline">Decline</button>
  </div>
</div>`;
  return blob + bar;
}

