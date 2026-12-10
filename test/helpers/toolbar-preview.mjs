// A fake preview frame in a stage, for the widget toolbar's placement (toolbar-place.svelte.js).
globalThis.CSS ??= { escape: (s) => s };
const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

/** A preview frame at (100, 50) in a stage at (20, 10), 800×600; a widget at (30, 200) in it. */
export function previewDoc({ widget = rect(30, 200, 400, 100), hold = null, template = false } = {}) {
  const attrs = { 'data-flow-hold': hold };
  const stage = { parentElement: null, getBoundingClientRect: () => rect(20, 10, 900, 700) };
  const frame = { parentElement: stage, getBoundingClientRect: () => rect(100, 50, 800, 600) };
  const win = {
    frameElement: frame,
    getComputedStyle: (el) =>
      el === parent
        ? { gridTemplateColumns: 'repeat(120, 1fr)', gridTemplateRows: 'repeat(40, 1fr)' }
        : { gridColumnStart: '3', gridColumnEnd: 'span 60', gridRowStart: '5', gridRowEnd: 'span 8' },
  };
  const parent = {};
  const el = {
    parentElement: parent,
    style: { getPropertyValue: () => '' },
    getBoundingClientRect: () => widget,
  };
  const doc = {
    defaultView: win,
    documentElement: { getAttribute: (k) => attrs[k] ?? null },
    querySelector: (sel) =>
      sel.startsWith('[data-tw=') === template && sel.includes('"wdg-a"') ? el : null,
  };
  return doc;
}


/** A widget box in the stage, as widgetBox gives it: overridable per key. */
export const box = (more = {}) => ({
  x: 110,
  y: 240,
  w: 400,
  h: 100,
  frameTop: 40,
  frameBottom: 640,
  frameLeft: 80,
  frameRight: 880,
  ...more,
});
