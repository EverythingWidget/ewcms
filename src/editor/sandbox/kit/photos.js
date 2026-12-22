import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = fileURLToPath(new URL('./assets/', import.meta.url));
export const KIT_PHOTOS = {
  portrait: { file: path.join(ASSETS, 'portrait.webp'), ratio: 240 / 300 },
  landscape: { file: path.join(ASSETS, 'landscape.webp'), ratio: 320 / 213 },
  square: { file: path.join(ASSETS, 'square.webp'), ratio: 1 },
};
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
