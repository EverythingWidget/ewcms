export const LOGO_SIZES = { small: 22, medium: 30, large: 40 };

export const logoSizeStyle = (size) =>
  Object.hasOwn(LOGO_SIZES, size) ? `--logo-size: ${LOGO_SIZES[size]}px` : '';

export const logoSizeProblems = (size) =>
  size === undefined || Object.hasOwn(LOGO_SIZES, size)
    ? []
    : [`"logoSize" must be one of ${Object.keys(LOGO_SIZES).join(', ')} (the header logo's size)`];
