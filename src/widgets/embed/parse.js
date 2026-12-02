/**
 * Parse a Map, Video or Embed widget's value: one mechanism, three presets (the type
 * picks the parser). Empty is empty, not invalid. Invalid: the editor shows a Hint,
 * the published page leaves the widget out. Failures carry a `code` so check can
 * branch without matching the human error text.
 */
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d+$/;
const VIMEO_HASH = /^[A-Za-z0-9]+$/;

const YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/** The stored JSON key for each preset's value (Photo keeps `src`). Video is `url`, not
 * `link`: a widget's top-level `link` is reserved for layout (layout.base.link). */
export const EMBED_KEYS = Object.freeze({ map: 'address', video: 'url', embed: 'code' });

/** The value the parser and renderer read from a widget's data. */
export function embedValue(type, data) {
  const key = EMBED_KEYS[type];
  return key ? data?.[key] : undefined;
}

/**
 * @typedef {{ ok: true, empty: true } | { ok: true, url: string, titleKey?: string, title?: string, ratio?: string, start?: number } | { ok: false, code: string, error: string }} Parsed
 */

/** A Video, Map or Embed value. `type` is `video` | `map` | `embed`. */
export function parseEmbed(type, value) {
  if (type === 'video') return parseVideo(value);
  if (type === 'map') return parseMap(value);
  return parseHtmlOrUrl(value);
}

/** True when this value should not appear on the published page (empty or invalid). */
export function isEmbedEmpty(type, value) {
  const r = parseEmbed(type, value);
  return !r.ok || r.empty === true;
}

export function parseVideo(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  if (s.startsWith('<')) return parseVideoPaste(s);
  const href = withHttps(s);
  let u;
  try {
    u = new URL(href);
  } catch {
    return fail('invalid', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  }
  if (!/^https?:$/.test(u.protocol)) {
    return fail('invalid', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  }
  const host = u.hostname.toLowerCase();
  const kind = youtubeKind(host, u);
  if (kind === 'playlist') {
    return fail('playlist', "Playlists aren't supported, paste one video's link");
  }
  if (kind === 'channel') {
    return fail('channel', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  }
  if (kind && kind.id) {
    const start = startTime(u);
    const params = new URLSearchParams();
    if (start) params.set('start', String(start));
    if (kind.list) params.set('list', kind.list);
    const q = params.toString();
    const url = `https://www.youtube-nocookie.com/embed/${kind.id}` + (q ? `?${q}` : '');
    return { ok: true, url, titleKey: 'embed.youtube', ratio: '16:9', start };
  }
  const vimeo = vimeoOf(host, u);
  if (vimeo?.id) {
    const url =
      `https://player.vimeo.com/video/${vimeo.id}` + (vimeo.hash ? `?h=${vimeo.hash}` : '');
    return { ok: true, url, titleKey: 'embed.vimeo', ratio: '16:9' };
  }
  if (vimeo?.kind === 'channel') {
    return fail('channel', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  }
  return fail('invalid', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
}

export function parseMap(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  if (s.startsWith('<')) return parseMapPaste(s);
  const query = mapsQuery(s);
  const url = `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  return { ok: true, url, titleKey: 'embed.map', ratio: '16:9' };
}

export function parseHtmlOrUrl(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  if (s.startsWith('<')) return parsePastedHtml(s);
  let u;
  try {
    u = new URL(s);
  } catch {
    return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  }
  if (u.protocol === 'http:') {
    return fail('http', 'Use an https:// link.');
  }
  if (u.protocol !== 'https:') {
    return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  }
  return { ok: true, url: u.href, titleKey: 'embed.embed', ratio: '16:9' };
}

function parseVideoPaste(s) {
  if (/<script\b/i.test(s)) {
    return fail('invalid', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  }
  const iframe = firstTag(s, 'iframe');
  const href = iframe?.attrs.src;
  if (!href) return fail('invalid', 'Paste a link like youtube.com/watch?v=… or vimeo.com/123456');
  return parseVideo(href);
}

function parseMapPaste(s) {
  if (/<script\b/i.test(s)) {
    return fail('invalid', "This isn't an address or a Google Maps link.");
  }
  const iframe = firstTag(s, 'iframe');
  const href = iframe?.attrs.src;
  if (!href) return fail('invalid', "This isn't an address or a Google Maps link.");
  let u;
  try {
    u = new URL(href);
  } catch {
    return fail('invalid', "This isn't an address or a Google Maps link.");
  }
  if (!isMapsUrl(u)) return fail('invalid', "This isn't an address or a Google Maps link.");
  const ratio = ratioOf(iframe.attrs.width, iframe.attrs.height) || '16:9';
  // Google's own Embed-a-map URL: use the src as written.
  if (u.pathname.includes('/maps/embed') || u.searchParams.has('pb')) {
    const url = u.protocol === 'http:' ? `https:${u.href.slice(u.protocol.length)}` : u.href;
    return { ok: true, url, titleKey: 'embed.map', ratio };
  }
  return parseMap(href);
}

function parsePastedHtml(s) {
  if (/<script\b/i.test(s)) {
    return fail('script', 'Scripts belong in Custom code (it runs on every page), not in an Embed.');
  }
  const iframe = firstTag(s, 'iframe');
  if (!iframe) return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  const rest = s
    .replace(iframe.raw, '')
    .replace(/<blockquote\b[\s\S]*?<\/blockquote>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  // leftover tags (besides a wrapping blockquote already stripped) are unknown
  if (/<[a-z][\s\S]*>/i.test(rest)) {
    return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  }
  const url = iframe.attrs.src;
  if (!url) return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  if (/^http:\/\//i.test(url)) return fail('http', 'Use an https:// link.');
  if (!/^https:\/\//i.test(url)) {
    return fail('invalid', "This isn't an iframe, pasted HTML, or a page URL.");
  }
  const title = iframe.attrs.title || undefined;
  const ratio = ratioOf(iframe.attrs.width, iframe.attrs.height) || '16:9';
  return { ok: true, url, title, titleKey: 'embed.embed', ratio };
}

/** Prepend https:// to a bare youtube.com / vimeo.com / youtu.be link. */
function withHttps(s) {
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\/\//.test(s)) return `https:${s}`;
  if (
    /^(www\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|m\.youtube\.com|music\.youtube\.com|vimeo\.com|player\.vimeo\.com)\b/i.test(
      s,
    )
  ) {
    return `https://${s}`;
  }
  return s;
}

/**
 * @returns {'' | 'playlist' | 'channel' | { id: string, list?: string }}
 */
function youtubeKind(host, u) {
  if (!YT_HOSTS.has(host)) return '';
  const path = u.pathname.replace(/\/+$/, '');
  const parts = path.split('/').filter(Boolean);
  const v = u.searchParams.get('v');
  const list = u.searchParams.get('list') || '';

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = parts[0] || '';
    if (YT_ID.test(id)) return { id, list: list || undefined };
    return '';
  }

  if (parts[0] === 'playlist' || (list && !(v && YT_ID.test(v)) && !parts.some((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v'))) {
    // a watch or embed URL with v= is a video (list is kept); playlist-only is not
    if (!(v && YT_ID.test(v))) return 'playlist';
  }
  if (
    parts[0] === 'channel' ||
    parts[0] === 'c' ||
    parts[0] === 'user' ||
    (parts[0] && parts[0].startsWith('@'))
  ) {
    return 'channel';
  }

  if (v && YT_ID.test(v)) return { id: v, list: list || undefined };
  const at = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
  if (at >= 0 && parts[at + 1] && YT_ID.test(parts[at + 1])) {
    return { id: parts[at + 1], list: list || undefined };
  }
  if (parts[0] === 'playlist' || (list && !v)) return 'playlist';
  return '';
}

function vimeoOf(host, u) {
  const h = host.replace(/^www\./, '');
  if (h !== 'vimeo.com' && h !== 'player.vimeo.com') return null;
  const parts = u.pathname.split('/').filter(Boolean);
  const hParam = u.searchParams.get('h') || '';
  if (h === 'player.vimeo.com') {
    const i = parts.indexOf('video');
    const id = i >= 0 ? parts[i + 1] : '';
    if (id && VIMEO_ID.test(id)) return { id, hash: VIMEO_HASH.test(hParam) ? hParam : '' };
    return null;
  }
  // vimeo.com/channels/<name>/<id> — a video on a channel
  if (parts[0] === 'channels') {
    const id = parts.find((p, i) => i > 0 && VIMEO_ID.test(p));
    if (id) return { id, hash: VIMEO_HASH.test(hParam) ? hParam : '' };
    return { kind: 'channel' };
  }
  const id = parts[0] === 'video' ? parts[1] : parts[0];
  if (!id || !VIMEO_ID.test(id)) return null;
  const next = parts[0] === 'video' ? parts[2] : parts[1];
  const hash = (next && VIMEO_HASH.test(next) && !VIMEO_ID.test(next) ? next : '') || (VIMEO_HASH.test(hParam) ? hParam : '');
  return { id, hash };
}

function startTime(u) {
  const hash = u.hash.startsWith('#') ? u.hash.slice(1) : u.hash || '';
  const hashT = new URLSearchParams(hash).get('t') || hash.match(/(?:^|[?&])t=([^&]+)/)?.[1];
  const raw = u.searchParams.get('t') || u.searchParams.get('start') || hashT || '';
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) return Number(raw);
  const m = String(raw).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function mapsQuery(s) {
  let u;
  try {
    u = new URL(s);
  } catch {
    return s;
  }
  if (!isMapsUrl(u)) return s;
  const q = u.searchParams.get('q') || u.searchParams.get('query');
  if (q) return q;
  const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
  if (place) return decodeURIComponent(place[1].replace(/\+/g, ' '));
  const search = u.pathname.match(/\/maps\/search\/([^/]+)/);
  if (search) return decodeURIComponent(search[1].replace(/\+/g, ' '));
  const at = u.pathname.match(/\/maps\/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (at) return `${at[1]},${at[2]}`;
  // a short link (maps.app.goo.gl / goo.gl/maps): the URL itself as q
  return s;
}

function isMapsUrl(u) {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'maps.app.goo.gl') return true;
  if (host === 'goo.gl' && u.pathname.startsWith('/maps')) return true;
  if (host === 'maps.google.com' || /^maps\.google\./.test(host)) return true;
  if (
    (host === 'google.com' || /^google\./.test(host) || /\.google\./.test(host)) &&
    (u.pathname === '/maps' || u.pathname.startsWith('/maps/'))
  )
    return true;
  return false;
}

function firstTag(html, name) {
  const re = new RegExp(`<${name}\\b([^>]*)>(?:\\s*</${name}>)?`, 'i');
  const m = html.match(re);
  if (!m) return null;
  return { raw: m[0], attrs: attrsOf(m[1] || '') };
}

function attrsOf(s) {
  const out = {};
  const re = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+)))?/g;
  let m;
  while ((m = re.exec(s))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

/** Width:height, clamped to 1:8 … 8:1 so a wild paste cannot reserve a huge box. */
export function ratioOf(w, h) {
  const width = Number(w);
  const height = Number(h);
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return '';
  const r = width / height;
  if (r > 8) return '8:1';
  if (r < 1 / 8) return '1:8';
  return `${width}:${height}`;
}

function trimSrc(src) {
  return typeof src === 'string' ? src.trim() : '';
}

const empty = () => ({ ok: true, empty: true });
const fail = (code, error) => ({ ok: false, code, error });
