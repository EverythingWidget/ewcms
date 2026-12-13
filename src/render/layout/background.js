/**
 * A section's background image (page and footer sections):
 *
 *   "background": {
 *     "image": "places/x/01.jpg",     media/ path or R2 key (helpers.js mediaUrl); none: no background
 *     "size":  "cover" | "contain" | "repeat",   default "cover" (the editor's Size: Cover / Contain / Repeat)
 *     "shade": 50,                     the veil over the image, 0 to 100 (%), default 50
 *     "place": "center",               one of PLACES (./place.js), default "center"
 *     "tile":  25                      repeat only: each copy's width, 5 to 100 (% of the section), default 25
 *   }
 *
 * The veil is the section's role Background (its role colors', else the site's) mixed with
 * nothing (color-mix, not opacity: the veil is a color, the widgets above it stay at full
 * strength). Contain: the role Background fills the bands around the image. Rendered as a layer
 * under the section's widgets (.sec__bg, src/client/styles/_layout.scss): the image (cover /
 * contain: an <img>; repeat: a tiled CSS background) and the veil. The shade, place and tile are
 * CSS variables of the section (sectionVars), so the editor changes them without a render; a
 * new image or size is rendered again (src/editor/layout-sync.js keyOf).
 *
 * Defaults are left out on save (BACKGROUND_DEFAULTS, src/render/defaults.js), and so is a
 * background without an image, and a tile when the size isn't repeat. A section without a
 * background is as before.
 */
import { esc, html, img, imageOf, mediaUrl, cssString } from '../helpers.js';
import { isObject, unsafeImageValue } from '../is.js';
import { PLACES } from './place.js';

export const BG_SIZES = ['cover', 'contain', 'repeat'];
export const BACKGROUND_DEFAULTS = { size: 'cover', shade: 50, place: 'center', tile: 25 };
export const TILE_MIN = 5;
export const TILE_MAX = 100;
const PLACE_VALUES = PLACES.map(([v]) => v);
const KEYS = ['image', ...Object.keys(BACKGROUND_DEFAULTS)];

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** A section's background with every value filled in (bad values: the default), or null: no image. */
export function backgroundOf(s) {
  const b = s?.background;
  if (!isObject(b) || typeof b.image !== 'string' || !b.image) return null;
  const d = BACKGROUND_DEFAULTS;
  return {
    image: b.image,
    size: BG_SIZES.includes(b.size) ? b.size : d.size,
    shade: num(b.shade, 0, 100) ? b.shade : d.shade,
    place: PLACE_VALUES.includes(b.place) ? b.place : d.place,
    tile: num(b.tile, TILE_MIN, TILE_MAX) ? b.tile : d.tile,
  };
}

/**
 * The section's own keys whose change needs a render, like a widget type's renderOnChange
 * (src/widgets/index.js): the image and the size are markup (an <img>, a tiled CSS background);
 * the shade, place and tile are CSS variables the editor writes in place (sectionVars).
 */
export const SECTION_RENDER_ON_CHANGE = Object.freeze(['background.image', 'background.size']);

/** The section's values at SECTION_RENDER_ON_CHANGE, as one string: equal, no render needed. */
export const sectionRenderKey = (s) => {
  const bg = backgroundOf(s);
  return JSON.stringify(
    SECTION_RENDER_ON_CHANGE.map((key) => bg?.[key.slice('background.'.length)] ?? null),
  );
};

/** Problems of a section's "background" (validate.js): ['"background.size" must be …'].. */
export function backgroundProblems(b) {
  if (b === undefined) return [];
  const shape = `"background" must be an object { ${KEYS.join(', ')} }`;
  if (!isObject(b)) return [shape];
  const out = [];
  const bad = (key, want) => out.push(`"background.${key}" must be ${want}`);
  const extra = Object.keys(b).filter((k) => !KEYS.includes(k));
  if (extra.length) out.push(`${shape}, not ${extra.map((k) => JSON.stringify(k)).join(', ')}`);
  if (typeof b.image !== 'string' || !b.image)
    bad('image', 'an image (a media/ path or R2 key); no image: leave "background" out');
  else if (unsafeImageValue(b.image)) bad('image', 'an image path or URL without quotes, spaces or "<"');
  if (b.fit !== undefined)
    out.push('"background.fit" is now "background.size" (cover, contain or repeat): rename it');
  if (b.size !== undefined && !BG_SIZES.includes(b.size)) bad('size', BG_SIZES.join(', ') + ' or left out');
  if (b.shade !== undefined && !num(b.shade, 0, 100)) bad('shade', 'a number from 0 to 100');
  if (b.place !== undefined && !PLACE_VALUES.includes(b.place))
    bad('place', `one of ${PLACE_VALUES.map((p) => JSON.stringify(p)).join(', ')}`);
  if (b.tile !== undefined && !num(b.tile, TILE_MIN, TILE_MAX))
    bad('tile', `a number from ${TILE_MIN} to ${TILE_MAX}`);
  else if (b.tile !== undefined && b.size !== 'repeat') bad('tile', 'left out unless "size" is "repeat"');
  return out;
}

/**
 * A section's background without what says nothing, in place (s: the section; found(message)
 * for each default left out): no default values, no tile unless repeat, no background without
 * an image.
 */
export function tidyBackground(s, found = () => {}) {
  const b = s?.background;
  if (!isObject(b)) return;
  for (const [k, v] of Object.entries(BACKGROUND_DEFAULTS))
    if (b[k] === v) {
      found(`"background.${k}" is the default (${JSON.stringify(v)}): leave it out`);
      delete b[k];
    }
  if (b.tile !== undefined && b.size !== 'repeat') delete b.tile;
  if (typeof b.image !== 'string' || !b.image) delete s.background;
}

/** The section classes of its background: ' sec--bg sec--bg-cover' (none: ''). */
export function backgroundClass(s) {
  const b = backgroundOf(s);
  return b ? ` sec--bg sec--bg-${b.size}` : '';
}

/** The section CSS variables of its background (none: ''): its shade, place and tile. */
export function backgroundVars(s) {
  const b = backgroundOf(s);
  if (!b) return '';
  return `;--bg-shade:${b.shade}%;--bg-place:${b.place}` + (b.size === 'repeat' ? `;--bg-tile:${b.tile}%` : '');
}

/**
 * The background layer's HTML, the section's first child ('' without one): the image (cover and
 * contain: an <img>, sized to the section; repeat: tiles, a CSS background) and the veil.
 * top: the page's first section (its image loads first).
 */
export function renderBackground(ctx, s, { top = false } = {}) {
  const b = backgroundOf(s);
  if (!b) return '';
  // (a tiled one is a CSS background: the image's own check, as <img> has)
  if (b.size === 'repeat') imageOf(ctx, b.image);
  const image =
    b.size === 'repeat'
      ? html`<div class="sec__tiles" style="background-image:url(${esc(cssString(mediaUrl(ctx, b.image)))})"></div>`
      : img(ctx, b.image, {
          decorative: true,
          cls: 'sec__img',
          loading: top ? 'eager' : 'lazy',
          priority: top,
        });
  return html`<div class="sec__bg" aria-hidden="true">${image}<div class="sec__veil"></div></div>`;
}
