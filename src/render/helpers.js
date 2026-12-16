/**
 * Tiny, dependency-free helpers shared by every template. Templates are plain functions that
 * run in Node (prerender) and in the browser (the editor's preview), so nothing in src/render
 * may use Node APIs.
 */
import { PHONE_MQ } from './layout/grid.js';
import { isExternal } from './is.js';
import { IMAGES, contentPath } from './files.js';

/** Escape text for HTML text/attribute context. Always use for content values. */

export const esc = (value = '') =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** A CSS string token ("..." with quotes, backslashes and line breaks escaped): safe inside url(). */
export const cssString = (value = '') =>
  '"' + String(value ?? '').replace(/[\\"\n\r\f]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') + '"';

/** Join template parts: arrays are concatenated, null/false/undefined are dropped. */
const part = (v) =>
  Array.isArray(v)
    ? v.map(part).join('')
    : v === null || v === undefined || v === false
      ? ''
      : String(v);

/** Tagged template literal: html`<p>${esc(text)}</p>` (does NOT auto-escape). */
export const html = (strings, ...values) =>
  strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ''), '');

/** JSON written inside a <script>: "<" as \u003c, so a value can't close the script. */
export const jsonInScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export const lines = (text) => esc(text).replace(/\r?\n/g, '<br>');

/**
 * One <span> per word ("Eeliya Rasta" -> "<span>Eeliya</span> <span>Rasta</span>"), escaped.
 * Used for the big hero name, whose layout (and SplitText animation) works per word.
 * The editor re-renders edited values with the same function.
 */
export const words = (text) =>
  String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `<span>${esc(w)}</span>`)
    .join(' ');

/** JSON Pointer (RFC 6901) from path parts: ['about', 'facts', 0] -> "/about/facts/0". */
export const pointer = (parts) =>
  parts.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');

/** An edit reference "file#/json/pointer" (data-edit, data-bound, a curtain's edit). */
export const editRef = (file, parts) => `${file}#${pointer(parts)}`;

/** "pages/pag-boha.json#/sections/0/title" -> { file: 'pages/pag-boha.json', ptr: '/sections/0/title' } */
export function splitEdit(edit) {
  const i = edit.indexOf('#');
  return { file: edit.slice(0, i), ptr: edit.slice(i + 1) };
}

/**
 * Editor markers (data-edit, data-edit-type, data-edit-inline, data-section, data-section-kind,
 * data-curtain-edit) are only rendered for the dev server, where the editor's preview needs
 * them; the build leaves them out (the public site never reads them). renderRoute sets this
 * for each page it renders (rendering is synchronous).
 */
export let editable = false;
export const setEditable = (on) => (editable = !!on);
/** Runs fn with the editor-marker switch set to `on`, then puts the old value back (even if fn throws). */
export function withEditable(on, fn) {
  const was = editable;
  editable = !!on;
  try {
    return fn();
  } finally {
    editable = was;
  }
}

/**
 * Visual-editor marker: maps an element's text to a value in a content file (content/<folder>/<name>.json).
 *   ed('pages/pag-boha.json', ['hero', 'title'])  ->  data-edit="pages/pag-boha.json#/hero/title"
 * type: 'text' (single line, default), 'multiline' (multi-line, \n <-> <br>), 'number', or
 * 'words' (single line rendered with words(), e.g. the hero name).
 * data-edit only says "this element shows that value": the editor puts an edited value in it
 * (and a double click opens its field). { inline: true } adds data-edit-inline: the element is
 * edited in place in the preview. Only a Text widget's body is (src/widgets/text).
 * The editor (src/editor) finds these in its preview; '' when not editable (the build).
 */
export const ed = (file, parts, type = 'text', { inline = false } = {}) =>
  editable
    ? ` data-edit="${esc(editRef(file, parts))}"${type === 'text' ? '' : ` data-edit-type="${type}"`}${inline ? ' data-edit-inline' : ''}`
    : '';

/** "Noor Vermeer" -> "noor-vermeer". */
export const slugify = (text) =>
  String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * URL of a source item's page, from the routes (ctx.routes): the template route of its
 * source (its [param] route's page) or the fixed page that replaced it.
 * itemHref(ctx, 'people', item) -> "/photography/people/noor-vermeer/"; in another language with
 * no [param] page for that source, its default-language page (ctx.defaultPaths); "#" (and a
 * warning) when none shows it.
 */
export const itemHref = (ctx, source, item) => {
  const routes = (ctx.routes || []).filter((r) => r.source === source && r.template);
  // its own page (in a template in a template, the first one it has)
  const own =
    item?.id &&
    (routes.find((r) => r.album?.id === item.id) ||
      routes.find((r) => r.members?.includes(item.id))); // one of a page's items (by year)
  if (own) return own.path;
  // else (a fixed page replaced it): its id under the template's folder, at the top level
  const top = routes.find((r) => Object.keys(r.params || {}).length <= 1);
  if (top) return `${top.parent}${item?.id}/`;
  // another language with no [param] page for it: the item's default-language page
  const fallback = item?.id && ctx.defaultPaths?.items?.[source]?.[item.id];
  if (fallback) return fallback;
  warnOnce(`no [param] page shows source "${source}": its links go nowhere`, 'routes');
  return '#';
};

export const pad = (n, len = 2) => String(n).padStart(len, '0');

/** Is this an external (absolute http) URL? */
export { isExternal };

export const NEW_TAB = ' target="_blank" rel="noopener"';
/** Attributes for links that leave the site. */
export const extAttrs = (url) => (isExternal(url) ? NEW_TAB : '');

/**
 * URL of an image in the content. `src` is one of:
 *   "people/x/01.jpg"               a file in media/, resized by src/cli/images.mjs: /media/...
 *   "photos/x-3f9a0c1b2d-1600.webp" an object in Cloudflare R2 (uploaded and resized in the
 *                                   editor, src/cli/r2.mjs): site.mediaUrl (site.json)
 *                                   + "/" + key; its other sizes are in ctx.images
 *   "https://..."                a full URL, as is
 * Files in the media manifest are local; anything else is read from site.mediaUrl, so an image
 * moved from media/ to R2 under the same key needs no content change. The content keeps keys,
 * not URLs: the image domain can change in one place.
 */
export function mediaUrl(ctx, src = '') {
  if (isExternal(src)) return src;
  const m = ctx.media?.[src];
  if (m) return m.src;
  const base = String(ctx.site?.mediaUrl || '').replace(/\/+$/, '');
  return base ? `${base}/${String(src).replace(/^\/+/, '')}` : `/media/${src}`;
}

/** Warn once per message (./warn.js: files.js uses it too, without this module's imports). */
import { warnOnce, warnProblem, atPlace } from './warn.js';
export { warnOnce, warnProblem, atPlace };

/**
 * Sizes of an image, the same shape for both kinds: { src, srcset: [{ url, w }], width, height,
 * color, lqip }, or null when there are none (a full URL, or a key missing from images.json).
 *   media/ images: the generated manifest (.generated/media.json, src/cli/images.mjs)
 *   R2 images:     content/images.json (written by the upload), keys made URLs here
 */
export function imageOf(ctx, src) {
  if (!src || isExternal(src)) return null;
  // the path is inside media/: "media/a.jpg" would become /media/media/a.jpg (#153)
  if (src.startsWith('media/')) {
    warnProblem(
      `image "${src}": write the path inside media/ (${src.slice(6)})`,
      'images',
    );
    return null;
  }
  const local = ctx.media?.[src];
  if (local) return local;
  const r2 = ctx.images?.[src];
  if (!r2?.srcset) {
    warnProblem(
      `image "${src}" is not in media/ (run ewcms images after adding a file) or ${contentPath(IMAGES)} (R2): use an image that exists; until then it is a plain <img>, no sizes`,
      'images',
    );
    return null;
  }
  if (!ctx.site?.mediaUrl)
    warnProblem(
      `image "${src}" is in R2, but no Images address is set: set "mediaUrl" in site.json (Site settings › Images)`,
      'images',
    );
  return {
    ...r2,
    src: mediaUrl(ctx, src),
    srcset: r2.srcset.map((s) => ({ url: mediaUrl(ctx, s.key), w: s.w })),
  };
}

/**
 * Loading of the i-th image at the top of a page (the hero, the first cards of a grid, the
 * photography panels): the first is the likely LCP (eager + fetchpriority="high"), the next
 * two are eager too (the rest of the first row), everything after that is lazy.
 * img(ctx, src, { ...firstImages(i) }). Album slides and the About image set their own.
 */
export const firstImages = (i) => ({ priority: i === 0, loading: i < 3 ? 'eager' : 'lazy' });

/**
 * An image's alt text: it belongs to the image, in content/images.json ({ alt } per
 * media/ path or R2 key), not to the page using it. Missing: '' and a build warning.
 */
export function altOf(ctx, src) {
  const alt = ctx.images?.[src]?.alt;
  if (typeof alt === 'string' && alt.trim()) return alt;
  if (src && !isExternal(src))
    warnOnce(
      `"${src}" has no alt text (Media window in the editor, ${contentPath(IMAGES)})`,
      'alt',
    );
  return '';
}

/**
 * Responsive <img> for an image (`src`: see mediaUrl): srcset, intrinsic size and blurred
 * placeholder from imageOf(), for media/ and R2 images alike. The alt text is the image's own
 * (altOf); `decorative` images (thumbnails next to their text, repeats) get alt="".
 */
/** An <img> sizes: its width on phones (PHONE_MQ), else on wider screens. */
export const sizes = (phone, wider) => `${PHONE_MQ} ${phone}, ${wider}`;

export function img(
  ctx,
  src,
  {
    decorative = false,
    sizes = '100vw',
    cls = '',
    loading = 'lazy',
    attrs = '',
    priority = false,
  } = {},
) {
  const alt = decorative ? '' : altOf(ctx, src);
  const m = imageOf(ctx, src);
  const url = m?.src || mediaUrl(ctx, src);
  const srcset = m && m.srcset.length > 1 ? m.srcset.map((s) => `${s.url} ${s.w}w`).join(', ') : '';
  const dims = m && m.width ? ` width="${m.width}" height="${m.height}"` : '';
  const lqip = m?.lqip ? ` style="${esc(`background-image:url(${m.lqip})`)}"` : '';
  return html`<img
    class="${esc(cls)}"
    src="${esc(url)}"
    ${srcset ? ` srcset="${esc(srcset)}" sizes="${esc(sizes)}"` : ''}${dims}
    alt="${esc(alt)}"
    loading="${priority ? 'eager' : loading}"
    decoding="async"
    ${priority ? ' fetchpriority="high"' : ''}${lqip}${attrs ? ' ' + attrs : ''}
  />`;
}

/** Aspect ratio of an image (w/h), fallback 4/5. */
export const ratio = (ctx, src) => {
  const m = imageOf(ctx, src);
  return m && m.width ? m.width / m.height : 0.8;
};

/* ---------- color helpers for album accents ---------- */

const hexToRgb = (hex) => {
  const h = hex.replace('#', '');
  const n = parseInt(
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h,
    16,
  );
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHsl = ([r, g, b]) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h = 0,
    s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
};
/** HSL → #rrggbb (hex keeps GSAP color tweening of --accent simple). */
const hsl = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};

/**
 * Accent color for an album: explicit `accent` (#rrggbb) wins, otherwise the dominant
 * color of the cover image (from the image pipeline), normalised so it works
 * as a soft tint on black. Greyscale covers (or no color) leave --accent to
 * the theme (theme/tokens.scss).
 */
export function accentOf(ctx, album) {
  // only a color (#rrggbb, the same rule as theme colors, isThemeColor in ./theme.js; not
  // imported here, theme.js leads back to this file): anything else is ignored, the cover's color is used
  if (typeof album?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(album.accent)) return album.accent;
  const cover = coverOf(album);
  const color = cover && imageOf(ctx, cover)?.color;
  if (!color) return '';
  const [h, s] = rgbToHsl(hexToRgb(color));
  if (s < 0.12) return '';
  return hsl(h, Math.min(0.55, Math.max(0.3, s)), 0.66);
}

/**
 * Images of an album: their paths ([] when it has none yet, e.g. a person just added in the
 * editor). Alt text and credits belong to the image (content/images.json).
 */
export const imagesOf = (album) =>
  Array.isArray(album?.images) ? album.images.filter((p) => typeof p === 'string' && p) : [];

/** Cover image of an album, its path (undefined when it has no images). */
export const coverOf = (album) =>
  imagesOf(album).find((p) => album?.cover && p === album.cover) || imagesOf(album)[0];

/** An image's credit ({ name, url, source, license }), from images.json; undefined: none. */
export const creditOf = (ctx, src) => ctx.images?.[src]?.credit;

/** "Image: Name / Unsplash" credit line (placeholder images). */
export const creditText = (credit) =>
  credit ? `Image: ${credit.name}${credit.license ? ' / Unsplash' : ''}` : '';
