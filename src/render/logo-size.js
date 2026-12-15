/**
 * The header logo's size, header.json "logoSize": a step, not free px. It sizes the site name
 * and an image logo alike (_chrome.scss: an image logo is 1em high). Left out: the theme's
 * --logo-size (22px unless the site's tokens.scss sets it).
 */
export const LOGO_SIZES = { small: 22, medium: 30, large: 40 };

/** The logo's style attribute value for header.json "logoSize", or '' when unset or unknown. */
export const logoSizeStyle = (size) =>
  Object.hasOwn(LOGO_SIZES, size) ? `--logo-size: ${LOGO_SIZES[size]}px` : '';

/** What is wrong with header.json "logoSize" (left out is fine). */
export const logoSizeProblems = (size) =>
  size === undefined || Object.hasOwn(LOGO_SIZES, size)
    ? []
    : [`"logoSize" must be one of ${Object.keys(LOGO_SIZES).join(', ')} (the header logo's size)`];
