export const LOGO_SIZES = { small: 22, medium: 30, large: 40 };

const isPixels = (size) => typeof size === 'number' && Number.isFinite(size) && size > 0;

export const logoSizeStyle = (size) =>
  Object.hasOwn(LOGO_SIZES, size)
    ? `--logo-size: ${LOGO_SIZES[size]}px`
    : isPixels(size)
      ? `--logo-size: ${size}px`
      : '';

export const logoSizeProblems = (size) =>
  size === undefined || Object.hasOwn(LOGO_SIZES, size) || isPixels(size)
    ? []
    : [
        `"logoSize" must be one of ${Object.keys(LOGO_SIZES).join(', ')} or a pixel number above 0 (the header logo's size)`,
      ];
