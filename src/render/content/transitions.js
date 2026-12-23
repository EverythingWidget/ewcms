export const PAGE_MODES = ['none', 'fade', 'curtain'];

export function pageMode(page) {
  if (PAGE_MODES.includes(page?.mode)) return page.mode;
  return page?.curtain ? 'curtain' : 'fade';
}

export const curtainMode = (transition) => (transition?.curtain === 'off' ? 'off' : 'global');

export function curtainForMode(page, own) {
  if (pageMode(page) !== 'curtain' || curtainMode(own) === 'off') return null;
  return page?.mode === 'curtain' ? page.curtain || true : page?.curtain;
}

export const curtainFor = (transition, global) =>
  curtainMode(transition) === 'off' ? null : global;
