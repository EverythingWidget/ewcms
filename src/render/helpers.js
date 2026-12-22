import { PHONE_MQ } from './layout/grid.js';
import { isExternal, isThemeColor } from './is.js';
import { IMAGES, contentPath, isTemplate } from './content/files.js';

export const esc = (value = '') =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// A space ends the hex escape, so the next character is not consumed.
export const cssString = (value = '') =>
  '"' +
  String(value ?? '').replace(/[\\"\n\r\f]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') +
  '"';

const part = (v) =>
  Array.isArray(v)
    ? v.map(part).join('')
    : v === null || v === undefined || v === false
      ? ''
      : String(v);

// Values are inserted as given. Escape text with esc() first.
export const html = (strings, ...values) =>
  strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ''), '');

// "<" would end the script element. JSON writes it as \u003c.
export const jsonInScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

// "<" would end a style element. CSS writes it as \3c , and the space ends the escape.
export const cssInStyle = (css) => String(css).replace(/</g, '\\3c ');

export const lines = (text) => esc(text).replace(/\r?\n/g, '<br>');

export const words = (text) =>
  String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `<span>${esc(w)}</span>`)
    .join(' ');

// RFC 6901: escape "~" before "/", or a "~1" made for "/" is escaped again.
export const pointer = (parts) =>
  parts.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');

export const editRef = (file, parts) => `${file}#${pointer(parts)}`;

export function splitEdit(edit) {
  const i = edit.indexOf('#');
  return { file: edit.slice(0, i), ptr: edit.slice(i + 1) };
}

export let editable = false;
export const setEditable = (on) => (editable = !!on);
export function withEditable(on, fn) {
  const was = editable;
  editable = !!on;
  try {
    return fn();
  } finally {
    editable = was;
  }
}

export const ed = (file, parts, type = 'text', { inline = false } = {}) =>
  editable
    ? ` data-edit="${esc(editRef(file, parts))}"${type === 'text' ? '' : ` data-edit-type="${type}"`}${inline ? ' data-edit-inline' : ''}`
    : '';

export const slugify = (text) =>
  String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const itemHref = (ctx, source, item, sub = null, where = 'a link') => {
  if (sub) {
    const subs = (ctx.routes || []).filter(
      (r) => r.pid === sub && r.template && !isTemplate(r.id) && r.source === source,
    );
    const enabled = subs.filter((r) => r.enabled !== false);
    if (subs.length && !enabled.length) {
      warnProblem(
        `${where} points at sub-page "${sub}", which is disabled: enable it in its page settings, or remove the link ("#" until then)`,
        'links',
      );
      return '#';
    }
    const own =
      item?.id &&
      (enabled.find((r) => r.album?.id === item.id) ||
        enabled.find((r) => r.members?.includes(item.id)));
    if (own) return own.path;
    warnProblem(
      `${where} points at sub-page "${sub}", which is not a sub-page of "${source}": pick a sub-page under its [param] page, or remove it ("#" until then)`,
      'links',
    );
    return '#';
  }
  const routes = (ctx.routes || []).filter(
    (r) => r.source === source && r.template && isTemplate(r.id) && r.enabled !== false,
  );
  const own =
    item?.id &&
    (routes.find((r) => r.album?.id === item.id) ||
      routes.find((r) => r.members?.includes(item.id)));
  if (own) return own.path;
  const top = routes.find((r) => Object.keys(r.params || {}).length <= 1);
  if (top) return `${top.parent}${item?.id}/`;
  const fallback = item?.id && ctx.defaultPaths?.items?.[source]?.[item.id];
  if (fallback) return fallback;
  warnOnce(`no [param] page shows source "${source}": its links go nowhere`, 'routes');
  return '#';
};

export const pad = (n, len = 2) => String(n).padStart(len, '0');

export { isExternal };

export const NEW_TAB = ' target="_blank" rel="noopener"';
export const extAttrs = (url) => (isExternal(url) ? NEW_TAB : '');

export function mediaUrl(ctx, src = '') {
  if (isExternal(src)) return src;
  const m = ctx.media?.[src];
  if (m) return m.src;
  const base = String(ctx.site?.mediaUrl || '').replace(/\/+$/, '');
  return base ? `${base}/${String(src).replace(/^\/+/, '')}` : `/media/${src}`;
}

import { warnOnce, warnProblem, atPlace } from './warn.js';
export { warnOnce, warnProblem, atPlace };

export function imageOf(ctx, src) {
  if (!src || isExternal(src)) return null;
  if (src.startsWith('media/')) {
    warnProblem(`image "${src}": write the path inside media/ (${src.slice(6)})`, 'images');
    return null;
  }
  const local = ctx.media?.[src];
  if (local) return /\.svg$/i.test(src) ? { ...local, srcset: [] } : local;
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

export const firstImages = (i) => ({ priority: i === 0, loading: i < 3 ? 'eager' : 'lazy' });

export function altOf(ctx, src) {
  const entry = ctx.images?.[src];
  if (entry?.decorative === true) return '';
  const alt = entry?.alt;
  if (typeof alt === 'string' && alt.trim()) return alt;
  if (src && !isExternal(src))
    warnOnce(
      `"${src}" has no alt text (Media window in the editor, ${contentPath(IMAGES)})`,
      'alt',
    );
  return '';
}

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
  const srcset = m?.srcset?.length > 1 ? m.srcset.map((s) => `${s.url} ${s.w}w`).join(', ') : '';
  const dims = m && m.width && m.height ? ` width="${m.width}" height="${m.height}"` : '';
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

export const ratio = (ctx, src) => {
  const m = imageOf(ctx, src);
  return m && m.width && m.height ? m.width / m.height : 0.8;
};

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

export function accentOf(ctx, album) {
  if (isThemeColor(album?.accent)) return album.accent;
  const cover = coverOf(album);
  const color = cover && imageOf(ctx, cover)?.color;
  if (!color) return '';
  const [h, s] = rgbToHsl(hexToRgb(color));
  if (s < 0.12) return '';
  return hsl(h, Math.min(0.55, Math.max(0.3, s)), 0.66);
}

export const imagesOf = (album) =>
  Array.isArray(album?.images) ? album.images.filter((p) => typeof p === 'string' && p) : [];

export const coverOf = (album) =>
  imagesOf(album).find((p) => album?.cover && p === album.cover) || imagesOf(album)[0];

export const creditOf = (ctx, src) => ctx.images?.[src]?.credit;

export const creditText = (credit) =>
  credit ? `Image: ${credit.name}${credit.license ? ' / Unsplash' : ''}` : '';
