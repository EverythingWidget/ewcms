export const EXPLORER_SPLIT = 640;

export const isExplorerNarrow = (w) => w < EXPLORER_SPLIT;

export const explorerWindowWidth = (max = 1100) =>
  typeof window === 'undefined' ? max : Math.min(max, window.innerWidth * 0.92);
