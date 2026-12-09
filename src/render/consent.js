/**
 * Cookie banner and consented Custom code, as written into the published page
 * (the runtime is src/client/consent.js). Off by default: `cookieBanner` is
 * left out of site.json. The banner always works with Google Consent Mode: Google
 * tags load at once with consent denied and are granted on Accept; other Needs
 * consent snippets run only after Accept. Banner off: every snippet loads as
 * written, with no consent defaults.
 *
 * Look: `cookieBannerStyle` "bar" (default) or "pill", `cookieBannerPlace` "top" or
 * "bottom" (default), and for a pill `cookieBannerSide` "left" or "right" (default).
 */
import { esc } from './helpers.js';
import { consentCode, hasGoogleTag, needsConsentCode } from './custom-code.js';
import { t, CORE_STRINGS } from './strings.js';

/** localStorage key on the published site's origin. Values: "accept" | "decline". */
export const CONSENT_KEY = 'ewcms:consent';

/** JSON blob of gated snippets, when the banner is on and any slot is gated. */
export const CONSENT_CODE_ID = 'ewcms-consent-code';

export const DEFAULT_BANNER_TEXT = CORE_STRINGS.consent.text;

export const cookieBannerOn = (site) => site?.cookieBanner === true;

/** The banner's look keys of site.json: each its choices, the first the default left out. */
export const BANNER_LOOK = Object.freeze({
  cookieBannerStyle: ['bar', 'pill'],
  cookieBannerPlace: ['bottom', 'top'],
  cookieBannerSide: ['right', 'left'],
});

/** One look key's value: the site's, or its default when left out or not one of the choices. */
export function bannerLook(site, key) {
  const choices = BANNER_LOOK[key];
  return choices.includes(site?.[key]) ? site[key] : choices[0];
}

/** The Google signals Consent Mode sets (Accept grants all, until then all are denied). */
export const CONSENT_SIGNALS = Object.freeze([
  'ad_storage',
  'ad_user_data',
  'ad_personalization',
  'analytics_storage',
]);

const signals = (value) => `{${CONSENT_SIGNALS.map((k) => `${k}:'${value}'`).join(',')}}`;

/**
 * The inline script before any Custom code (banner on, a Google tag present, else ''): the
 * Consent Mode defaults, all denied; a visitor who accepted earlier is granted at once, before
 * the tag runs. Accept and Decline update it later (client/consent.js).
 */
export function consentModeScript(site, { editable = false } = {}) {
  if (editable || !cookieBannerOn(site) || !hasGoogleTag(site)) return '';
  return `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',${signals('denied')});try{if(localStorage.getItem('${CONSENT_KEY}')==='accept')gtag('consent','update',${signals('granted')})}catch(e){}</script>`;
}

/** The editor's warning: Custom code that needs consent while the banner is off, else ''. */
export const bannerOffWarning = (site) =>
  !cookieBannerOn(site) && needsConsentCode(site)
    ? 'The cookie banner is off, so Custom code that needs consent (a Needs consent snippet or a Google tag) loads for every visitor without asking. Turn the banner on, or leave it off on purpose.'
    : '';

export function bannerText(ctx) {
  const site = ctx?.site ?? ctx;
  const own = typeof site?.cookieBannerText === 'string' ? site.cookieBannerText.trim() : '';
  return own || t(ctx?.site ? ctx : { site }, 'consent.text');
}

/**
 * Banner bar + optional gated-code JSON blob. Empty in the editor preview, and
 * when the banner is off (gated snippets are not shipped, so they never run).
 * `editable`: same rule as Custom code.
 */
export function consentMarkup(ctx, { editable = false } = {}) {
  if (editable) return '';
  const site = ctx?.site ?? ctx;
  const view = ctx?.site ? ctx : { site };
  if (!cookieBannerOn(site)) return '';
  const gated = consentCode(site);
  const blob = gated
    ? `<script type="application/json" id="${CONSENT_CODE_ID}">${JSON.stringify(gated).replace(/</g, '\\u003c')}</script>`
    : '';
  const text = bannerText(view);
  const style = bannerLook(site, 'cookieBannerStyle');
  const classes = [
    'consent',
    `consent--${style}`,
    `consent--${bannerLook(site, 'cookieBannerPlace')}`,
    style === 'pill' && `consent--${bannerLook(site, 'cookieBannerSide')}`,
  ]
    .filter(Boolean)
    .join(' ');
  const bar = `<div class="${classes}" id="ewcms-consent" hidden>
  <p class="consent__text">${esc(text)}</p>
  <div class="consent__actions">
    <button type="button" class="btn glass consent__accept" data-consent="accept">${esc(t(view, 'consent.accept'))}</button>
    <button type="button" class="consent__decline" data-consent="decline">${esc(t(view, 'consent.decline'))}</button>
  </div>
</div>`;
  return blob + bar;
}
