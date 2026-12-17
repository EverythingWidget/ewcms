import { BACKGROUND_DEFAULTS, TILE_MAX, TILE_MIN, backgroundOf } from '../render/layout/background.js';

export const SECTION_TABS = [
  ['layout', 'Layout'],
  ['style', 'Style'],
];

/** The open tab of a section's form, read from the open form path (ui.form: sec-ud3l/style[/field]); Layout when it names none (#174). */
export function sectionTabOf(form) {
  const [id, tab] = String(form || '').split('/');
  return id.startsWith('sec-') && SECTION_TABS.some(([t]) => t === tab) ? tab : 'layout';
}

export const SIZE_OPTIONS = [
  ['cover', 'Cover'],
  ['contain', 'Contain'],
  ['repeat', 'Repeat'],
];

export const SHADE_RANGE = { min: 0, max: 100, step: 1, unit: '%' };
export const TILE_RANGE = { min: TILE_MIN, max: TILE_MAX, step: 1, unit: '%' };

export function backgroundFields(section) {
  const b = backgroundOf(section);
  if (!b) return { image: '', ...BACKGROUND_DEFAULTS, showFields: false, showTile: false };
  return { ...b, showFields: true, showTile: b.size === 'repeat' };
}
