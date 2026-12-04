/**
 * The list + detail explorer window (ExplorerSplit.svelte): below this width the window shows
 * one pane at a time, the detail sliding in from the right over the list. At this width and
 * above the two panes sit side by side. The Sources window is min(1100px, 92vw); that is 640px
 * when the viewport is about 696px.
 */
export const EXPLORER_SPLIT = 640;

/** Is a window of width `w` (px) in the one-pane layout? */
export const isExplorerNarrow = (w) => w < EXPLORER_SPLIT;

/**
 * The usual explorer window's width (Sources, Media: min(1100px or 1040px, 92vw)). Used to
 * pick the first paint's layout before ResizeObserver measures the real window.
 */
export const explorerWindowWidth = (max = 1100) =>
  typeof window === 'undefined' ? max : Math.min(max, window.innerWidth * 0.92);
