import { mediaUrl } from '../../../render/helpers.js';
import { SITE } from '../../../render/content/files.js';
import { ui } from './ui.svelte.js';
import { openDialog } from '../dialogs/dialogs.svelte.js';

export const media = $state({
  manifest: {},
  images: {},
  blobs: {},
  busy: {},
  r2: false,
  downloads: {},
});
let live = null;

export const connectMedia = (l) => (live = l);

export const imageUrl = (src) =>
  src
    ? media.busy[src] ||
      mediaUrl({ media: media.manifest, site: { mediaUrl: live?.get(SITE, '/mediaUrl') } }, src)
    : '';

export const imageSrcset = (src) =>
  media.images[src]?.srcset?.map((s) => `${imageUrl(s.key)} ${s.w}w`).join(', ') || '';

export const thumbUrl = (src) =>
  media.manifest[src]?.srcset?.[0]?.url ||
  media.manifest[src]?.src ||
  (media.images[src]?.srcset ? imageUrl(media.images[src].srcset[0].key) : imageUrl(src));

const sizedListeners = [];
export const onSized = (fn) => sizedListeners.push(fn);

export async function sizeLater(key, url, sizes) {
  media.busy[key] = url;
  try {
    media.manifest = (await sizes(key)).media;
  } finally {
    delete media.busy[key];
    for (const fn of sizedListeners) fn(key);
    URL.revokeObjectURL(url);
  }
}

export const isR2 = (key) => Array.isArray(media.images[key]?.srcset);

export function imageInfo(key) {
  const local = media.manifest[key];
  const r2 = isR2(key) ? media.images[key] : null;
  const m = local || r2;
  return {
    name: String(key || '')
      .split('/')
      .pop(),
    size: m?.width ? `${m.width}×${m.height}` : '',
    sizes: local ? local.srcset?.length || 1 : r2 ? r2.srcset.length : 0,
    storage: r2 ? 'R2' : local ? 'local' : '',
  };
}

export function imageLine(key) {
  const i = imageInfo(key);
  if (!i.storage) return /^https?:/.test(key) ? 'external URL' : 'not available';
  return [i.size, i.sizes > 1 ? `${i.sizes} sizes` : '', i.storage].filter(Boolean).join(' · ');
}

export const fallback = (key) => (img) => {
  img.onerror = () => {
    const blob = media.blobs[key];
    if (blob && img.src !== blob) img.src = blob;
  };
};

export function fileLine(name) {
  const f = media.downloads[name];
  if (!f) return name ? 'not available' : '';
  return [f.type, formatSize(f.size), f.source].filter(Boolean).join(' · ');
}

export function formatSize(n) {
  const size = Number(n) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  const mb = size / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export function openMedia({ key = '', pick = '', multi = null, tab = 'images' } = {}) {
  openDialog('media', {
    ...ui.media,
    key,
    pick: multi ? '' : pick,
    multi,
    tab: multi ? 'images' : tab || 'images',
  });
}
