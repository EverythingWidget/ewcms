/**
 * Parse a Map, Video or Embed widget's `src`: one mechanism, three presets (the type
 * picks the parser). Empty is empty, not invalid. Invalid: the editor shows a Hint,
 * the published page leaves the widget out.
 */
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d+$/;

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

/**
 * @typedef {{ ok: true, empty: true } | { ok: true, url: string, title: string, ratio?: string, start?: number } | { ok: false, error: string }} Parsed
 */

/** A Video, Map or Embed `src`. `type` is `video` | `map` | `embed`. */
export function parseEmbed(type, src) {
  if (type === 'video') return parseVideo(src);
  if (type === 'map') return parseMap(src);
  return parseHtmlOrUrl(src);
}

/** True when this src should not appear on the published page (empty or invalid). */
export function isEmbedEmpty(type, src) {
  const r = parseEmbed(type, src);
  return !r.ok || r.empty === true;
}

export function parseVideo(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  if (s.startsWith('<')) return fail("This isn't a YouTube or Vimeo link.");
  let u;
  try {
    u = new URL(s);
  } catch {
    return fail("This isn't a YouTube or Vimeo link.");
  }
  if (!/^https?:$/.test(u.protocol)) return fail("This isn't a YouTube or Vimeo link.");
  const host = u.hostname.toLowerCase();
  const yt = youtubeId(host, u);
  if (yt) {
    const start = startTime(u);
    const url =
      `https://www.youtube-nocookie.com/embed/${yt}` + (start ? `?start=${start}` : '');
    return { ok: true, url, title: 'YouTube', ratio: '16:9', start };
  }
  const vimeo = vimeoId(host, u);
  if (vimeo) {
    return { ok: true, url: `https://player.vimeo.com/video/${vimeo}`, title: 'Vimeo', ratio: '16:9' };
  }
  return fail("This isn't a YouTube or Vimeo link.");
}

export function parseMap(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  const query = mapsQuery(s);
  const url = `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  return { ok: true, url, title: 'Map', ratio: '16:9' };
}

export function parseHtmlOrUrl(src) {
  const s = trimSrc(src);
  if (!s) return empty();
  if (s.startsWith('<')) return parsePastedHtml(s);
  let u;
  try {
    u = new URL(s);
  } catch {
    return fail("This isn't an iframe, pasted HTML, or a page URL.");
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return fail("This isn't an iframe, pasted HTML, or a page URL.");
  }
  return { ok: true, url: u.href, title: 'Embed', ratio: '16:9' };
}

function parsePastedHtml(s) {
  if (/<script\b/i.test(s)) {
    return fail('Scripts belong in Custom code, not in an Embed.');
  }
  const iframe = firstTag(s, 'iframe');
  if (!iframe) return fail("This isn't an iframe, pasted HTML, or a page URL.");
  const rest = s
    .replace(iframe.raw, '')
    .replace(/<blockquote\b[\s\S]*?<\/blockquote>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  // leftover tags (besides a wrapping blockquote already stripped) are unknown
  if (/<[a-z][\s\S]*>/i.test(rest)) {
    return fail("This isn't an iframe, pasted HTML, or a page URL.");
  }
  const url = iframe.attrs.src;
  if (!url || !/^https?:\/\//i.test(url)) {
    return fail("This isn't an iframe, pasted HTML, or a page URL.");
  }
  const title = iframe.attrs.title || 'Embed';
  const ratio = ratioOf(iframe.attrs.width, iframe.attrs.height) || '16:9';
  return { ok: true, url, title, ratio };
}

function youtubeId(host, u) {
  if (!YT_HOSTS.has(host)) return '';
  const path = u.pathname.replace(/\/+$/, '');
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = path.split('/').filter(Boolean)[0] || '';
    return YT_ID.test(id) ? id : '';
  }
  const parts = path.split('/').filter(Boolean);
  const v = u.searchParams.get('v');
  if (v && YT_ID.test(v)) return v;
  // /embed/ID, /shorts/ID, /live/ID, /v/ID
  const at = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
  if (at >= 0 && parts[at + 1] && YT_ID.test(parts[at + 1])) return parts[at + 1];
  return '';
}

function vimeoId(host, u) {
  const h = host.replace(/^www\./, '');
  if (h !== 'vimeo.com' && h !== 'player.vimeo.com') return '';
  const parts = u.pathname.split('/').filter(Boolean);
  if (h === 'player.vimeo.com') {
    const i = parts.indexOf('video');
    const id = i >= 0 ? parts[i + 1] : '';
    return id && VIMEO_ID.test(id) ? id : '';
  }
  // vimeo.com/ID — skip channels, staff, manage, etc.
  const id = parts[0] === 'video' ? parts[1] : parts[0];
  if (id && VIMEO_ID.test(id)) return id;
  return '';
}

function startTime(u) {
  const raw = u.searchParams.get('t') || u.searchParams.get('start') || u.hash.match(/[?&]t=([^&]+)/)?.[1];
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

function ratioOf(w, h) {
  const width = Number(w);
  const height = Number(h);
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return '';
  return `${width}:${height}`;
}

function trimSrc(src) {
  return typeof src === 'string' ? src.trim() : '';
}

const empty = () => ({ ok: true, empty: true });
const fail = (error) => ({ ok: false, error });
