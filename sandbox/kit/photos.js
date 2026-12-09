/**
 * The mockup kit's fake photos (sandbox/kit/assets/): a portrait, a landscape and a square,
 * about 1-2 KB each, generated (no licence). For mockups only, and only when a mockup needs
 * photos: nothing uses them by itself (sandbox/MOCKUP-PROTOCOL.md, "Kit photos").
 *
 *   a sandbox mock:     import portrait from '../kit/assets/portrait.webp';  <img src={portrait}>
 *   the real editor:    start the dev server with EWCMS_KIT_PHOTOS=1; a /media/… size the site
 *                       doesn't have on disk is then answered with the kit photo of the nearest
 *                       shape (portrait, landscape or square), so the Media window and the
 *                       fixture pages show pictures.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = fileURLToPath(new URL('./assets/', import.meta.url));

/** name → { file, ratio (width / height) } */
export const KIT_PHOTOS = {
  portrait: { file: path.join(ASSETS, 'portrait.webp'), ratio: 240 / 300 },
  landscape: { file: path.join(ASSETS, 'landscape.webp'), ratio: 320 / 213 },
  square: { file: path.join(ASSETS, 'square.webp'), ratio: 1 },
};

/** The kit photo whose shape is nearest to `width`×`height`. */
export function kitPhotoFor(width, height) {
  const ratio = width > 0 && height > 0 ? width / height : 1;
  let best = 'square';
  for (const [name, photo] of Object.entries(KIT_PHOTOS))
    if (
      Math.abs(Math.log(photo.ratio / ratio)) < Math.abs(Math.log(KIT_PHOTOS[best].ratio / ratio))
    )
      best = name;
  return KIT_PHOTOS[best].file;
}

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
};

/**
 * Dev middleware (only with EWCMS_KIT_PHOTOS=1): GET /media/<file> that isn't in the site's
 * public/media, but is one of the sizes in the site's media manifest, gets the kit photo of the
 * nearest shape. `site`: loadSiteConfig(root).
 */
export function kitPhotosMiddleware(site) {
  const prefix = `${site.mediaUrl.replace(/\/+$/, '')}/`;
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(prefix)) return next();
    const rel = pathname.slice(prefix.length);
    if (!rel || rel.split('/').includes('..')) return next();
    if (fs.existsSync(path.join(site.publicMediaDir, rel))) return next();
    const manifest = readJson(site.manifest);
    const entry = Object.values(manifest).find(
      (m) => m?.src === pathname || m?.srcset?.some((s) => s.url === pathname),
    );
    if (!entry) return next();
    const body = fs.readFileSync(kitPhotoFor(entry.width, entry.height));
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Content-Length', body.length);
    res.setHeader('Cache-Control', 'no-cache');
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}
