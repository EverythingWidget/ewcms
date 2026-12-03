/**
 * A section's pop-up in the editor (SectionPopup.svelte): its tabs (Layout | Style, the last one
 * picked kept for every section, browser-side, as a widget's: ../widget-layout.js) and what the
 * Style tab's background fields show and store (SectionStyle.svelte; the format:
 * src/render/layout/background.js).
 */
import { BACKGROUND_DEFAULTS, TILE_MAX, TILE_MIN, backgroundOf } from '../render/layout/background.js';

/** The pop-up's tabs: every section has both. */
export const SECTION_TABS = [
  ['layout', 'Layout'],
  ['style', 'Style'],
];

/** Where the last tab picked is kept: ui.sections (editor:ui, as the widget's tab), one for all. */
export const SECTION_TAB_KEY = 'sectiontab';

/** The tab a pop-up opens on: the last one picked (unknown: Layout). */
export function sectionTabOf(sections) {
  const v = sections?.[SECTION_TAB_KEY];
  return SECTION_TABS.some(([t]) => t === v) ? v : 'layout';
}

/** Fit's choices: [stored value, label]. */
export const FIT_OPTIONS = [
  ['cover', 'Cover'],
  ['contain', 'Contain'],
  ['repeat', 'Repeat'],
];

/** The sliders' ranges (Field type="slider"). */
export const SHADE_RANGE = { min: 0, max: 100, step: 1, unit: '%' };
export const TILE_RANGE = { min: TILE_MIN, max: TILE_MAX, step: 1, unit: '%' };

/**
 * What the Style tab's background fields show for a section: its image ('' none) and, with one,
 * its fit, shade, place and tile (defaults filled in); `showFields`: whether Fit, Shade and Place
 * show (only once an image is set), `showTile`: whether Tile shows (Repeat).
 */
export function backgroundFields(section) {
  const b = backgroundOf(section);
  if (!b) return { image: '', ...BACKGROUND_DEFAULTS, showFields: false, showTile: false };
  return { ...b, showFields: true, showTile: b.fit === 'repeat' };
}
