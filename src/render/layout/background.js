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

export const SECTION_RENDER_ON_CHANGE = Object.freeze(['background.image', 'background.size']);

export const sectionRenderKey = (s) => {
  const bg = backgroundOf(s);
  return JSON.stringify(
    SECTION_RENDER_ON_CHANGE.map((key) => bg?.[key.slice('background.'.length)] ?? null),
  );
};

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
  else if (unsafeImageValue(b.image))
    bad('image', 'an image path or URL without quotes, spaces or "<"');
  if (b.fit !== undefined)
    out.push('"background.fit" is now "background.size" (cover, contain or repeat): rename it');
  if (b.size !== undefined && !BG_SIZES.includes(b.size))
    bad('size', BG_SIZES.join(', ') + ' or left out');
  if (b.shade !== undefined && !num(b.shade, 0, 100)) bad('shade', 'a number from 0 to 100');
  if (b.place !== undefined && !PLACE_VALUES.includes(b.place))
    bad('place', `one of ${PLACE_VALUES.map((p) => JSON.stringify(p)).join(', ')}`);
  if (b.tile !== undefined && !num(b.tile, TILE_MIN, TILE_MAX))
    bad('tile', `a number from ${TILE_MIN} to ${TILE_MAX}`);
  else if (b.tile !== undefined && b.size !== 'repeat')
    bad('tile', 'left out unless "size" is "repeat"');
  return out;
}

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

export function backgroundClass(s) {
  const b = backgroundOf(s);
  return b ? ` sec--bg sec--bg-${b.size}` : '';
}

export function backgroundVars(s) {
  const b = backgroundOf(s);
  if (!b) return '';
  return (
    `;--bg-shade:${b.shade}%;--bg-place:${b.place}` +
    (b.size === 'repeat' ? `;--bg-tile:${b.tile}%` : '')
  );
}

export function renderBackground(ctx, s, { top = false } = {}) {
  const b = backgroundOf(s);
  if (!b) return '';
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
