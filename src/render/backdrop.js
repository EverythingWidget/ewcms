import { esc, html, img } from './helpers.js';
import { isObject } from './is.js';

export const EFFECTS = ['scroll', 'fade'];
export const DIRECTIONS = ['vertical', 'horizontal'];
export const THROUGH = ['none', 'black'];
export const BACKDROP_DEFAULTS = {
  effect: 'scroll',
  direction: 'vertical',
  through: 'black',
  parallax: false,
  scrub: false,
  shade: 0.45,
  enabled: true,
};
export const BACKDROP = '__backdrop';

export const SHADE_MAX = 0.8;
const OWN = { scroll: ['direction'], fade: ['through', 'parallax', 'scrub'] };
const KEYS = ['images', ...Object.keys(BACKDROP_DEFAULTS)];

export function backdropOf(b) {
  if (!isObject(b)) return null;
  const images = Array.isArray(b.images) ? b.images.filter((p) => typeof p === 'string' && p) : [];
  const v = { ...BACKDROP_DEFAULTS, ...b, images };
  return v.enabled === false || !images.length ? null : v;
}

export function checkBackdrop(b) {
  if (b === undefined) return [];
  if (!isObject(b)) return ['"backdrop" must be an object { images, effect, ... }'];
  const out = [];
  const bad = (key, want) => out.push(`backdrop: "${key}" must be ${want}`);
  if (!Array.isArray(b.images) || b.images.some((p) => typeof p !== 'string' || !p.trim()))
    bad('images', 'a list of images (media/ paths or R2 keys)');
  if (b.effect !== undefined && !EFFECTS.includes(b.effect)) bad('effect', EFFECTS.join(' or '));
  if (b.direction !== undefined && !DIRECTIONS.includes(b.direction))
    bad('direction', DIRECTIONS.join(' or '));
  if (b.through !== undefined && !THROUGH.includes(b.through)) bad('through', THROUGH.join(' or '));
  if (
    b.shade !== undefined &&
    !(typeof b.shade === 'number' && b.shade >= 0 && b.shade <= SHADE_MAX)
  )
    bad('shade', `a number from 0 to ${SHADE_MAX}`);
  for (const k of ['parallax', 'scrub', 'enabled'])
    if (b[k] !== undefined && typeof b[k] !== 'boolean') bad(k, 'true or false');
  const t = EFFECTS.includes(b.effect) ? b.effect : 'scroll';
  for (const [other, keys] of Object.entries(OWN))
    if (other !== t)
      for (const k of keys)
        if (b[k] !== undefined) out.push(`backdrop: "${k}" is only for the ${other} effect`);
  for (const k of Object.keys(b))
    if (!KEYS.includes(k)) out.push(`backdrop: "${k}" is not a backdrop setting`);
  return out;
}

export function tidyBackdrop(page, found = () => {}) {
  const b = page?.backdrop;
  if (!isObject(b)) return;
  if (Array.isArray(b.images)) b.images = b.images.filter((p) => typeof p === 'string' && p);
  if (!Array.isArray(b.images) || !b.images.length) {
    delete page.backdrop;
    return;
  }
  const t = EFFECTS.includes(b.effect) ? b.effect : 'scroll';
  for (const [other, keys] of Object.entries(OWN))
    if (other !== t) for (const k of keys) delete b[k];
  for (const [k, v] of Object.entries(BACKDROP_DEFAULTS))
    if (b[k] === v) {
      found(`"${k}" is the default (${JSON.stringify(v)}): leave it out`);
      delete b[k];
    }
}

export function renderBackdrop(ctx, b) {
  const v = backdropOf(b);
  if (!v) return '';
  const opts = {
    effect: v.effect,
    ...(v.effect === 'scroll'
      ? { direction: v.direction }
      : { through: v.through, parallax: v.parallax, scrub: v.scrub }),
  };
  const dir = v.effect === 'scroll' ? ` backdrop--${v.direction}` : '';
  const black = v.effect === 'fade' && v.through === 'black' ? ' backdrop--black' : '';
  return html`<div
    class="backdrop backdrop--${v.effect}${dir}${black}"
    data-backdrop="${esc(JSON.stringify(opts))}"
    style="--n:${v.images.length}"
    aria-hidden="true"
  >
    <div class="backdrop__track">
      ${v.images
        .map(
          (src, i) =>
            html`<div class="backdrop__image">
              ${img(ctx, src, {
                decorative: true,
                loading: i < 2 ? 'eager' : 'lazy',
                priority: i === 0,
              })}
            </div>`,
        )
        .join('')}
    </div>
    <div class="backdrop__shade" style="opacity:${v.shade}"></div>
  </div>`;
}
