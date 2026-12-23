import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { IMAGE_TYPES } from '../../node/r2.mjs';
import { buildImages } from '../../node/images.mjs';
import { loadSiteConfig } from '../../node/site-config.mjs';
import { slugify } from '../../render/helpers.js';

const EXTS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/tiff': 'tiff',
};

const ALSO = { 'image/jpeg': ['jpeg'], 'image/tiff': ['tif'] };

export function localName(dir, name, type, body) {
  const own = /\.([a-z0-9]+)$/i.exec(String(name || ''))?.[1].toLowerCase();
  const ext = (ALSO[type] || []).includes(own) ? own : EXTS[type] || 'jpg';
  const base = slugify(String(name || '').replace(/\.[a-z0-9]+$/i, '')).slice(0, 60) || 'image';
  const plain = `${base}.${ext}`;
  const file = path.join(dir, plain);
  if (!fs.existsSync(file) || fs.readFileSync(file).equals(body)) return plain;
  return `${base}-${createHash('sha256').update(body).digest('hex').slice(0, 10)}.${ext}`;
}

// one image step at a time: two uploads at once must not write the manifest together
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

export function uploadLocal(root, { name, type, body }, { build = buildImages } = {}) {
  if (!IMAGE_TYPES.has(type))
    return {
      status: 415,
      body: {
        error: `Not an image type the site takes (${type || 'unknown'}): JPEG, PNG, WebP, AVIF, GIF or TIFF`,
      },
    };
  if (!body.length) return { status: 400, body: { error: 'Empty file' } };
  const dir = loadSiteConfig(root).mediaDir;
  fs.mkdirSync(dir, { recursive: true });
  const key = localName(dir, name, type, body);
  const file = path.join(dir, key);
  const existing = fs.existsSync(file);
  if (!existing) fs.writeFileSync(file, body);
  const sized = serial(() => build(root)).then(
    () => ({ status: 200, body: { ok: true, key } }),
    (err) => {
      if (!existing) fs.rmSync(file, { force: true });
      return {
        status: 415,
        body: { error: `Could not read ${name || 'the file'} as an image (${err.message})` },
      };
    },
  );
  return { status: 200, body: { ok: true, key, local: true, existing }, sized };
}
