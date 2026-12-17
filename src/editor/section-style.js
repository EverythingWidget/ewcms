import { BACKGROUND_DEFAULTS, TILE_MAX, TILE_MIN, backgroundOf } from '../render/layout/background.js';

export const SECTION_TABS = [
  ['layout', 'Layout'],
  ['style', 'Style'],
];

// The open tab of the section form: Form keeps it in ui.form and the session key formTab
// (#173 Part 3); this key and the function below stay as thin wrappers, one tab for every
// section, until #174 moves target-nav onto ui.form and removes them.
export const SECTION_TAB_KEY = 'sectiontab';

export function sectionTabOf(sections) {
  const v = sections?.[SECTION_TAB_KEY];
  return SECTION_TABS.some(([t]) => t === v) ? v : 'layout';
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
