import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveUrl } from './parse.mjs';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/svg+xml,*/*;q=0.1';
const TYPE_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function slugName(name) {
  const base = String(name || 'file')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'file';
}

function originalName(source) {
  try {
    const url = new URL(source, 'https://example.invalid');
    const last = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || 'file');
    return last;
  } catch {
    return 'file';
  }
}

function imageKey(source, baseUrl) {
  const url = resolveUrl(source, baseUrl);
  if (!url) return source;
  return `${url.host}${url.pathname}`;
}

function extFrom(contentType, fallbackName) {
  const type = String(contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (TYPE_EXT[type]) return TYPE_EXT[type];
  const m = /\.([a-z0-9]+)$/i.exec(fallbackName);
  return m ? m[1].toLowerCase() : 'bin';
}

function uniqueName(dir, slug, ext, used) {
  let name = `${slug}.${ext}`;
  let n = 2;
  while (used.has(name) || fs.existsSync(path.join(dir, name))) {
    name = `${slug}-${n}.${ext}`;
    n += 1;
  }
  used.add(name);
  return name;
}

async function loadSharp() {
  try {
    return (await import('sharp')).default;
  } catch {
    return null;
  }
}

async function sizeOf(buf) {
  const sharp = await loadSharp();
  if (!sharp) return { width: null, height: null };
  try {
    const meta = await sharp(buf).metadata();
    return { width: meta.width ?? null, height: meta.height ?? null };
  } catch {
    return { width: null, height: null };
  }
}

function existingBySha(dir) {
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (!fs.statSync(file).isFile()) continue;
    const sha1 = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
    if (!map.has(sha1)) map.set(sha1, name);
  }
  return map;
}

export async function downloadMedia({ outDir, baseUrl, imageSources, downloads, noMedia }) {
  const images = [];
  const files = [];
  if (noMedia) {
    const seen = new Map();
    for (const item of imageSources) {
      const key = imageKey(item.source, baseUrl);
      if (!seen.has(key)) {
        seen.set(key, {
          source: resolveUrl(item.source, baseUrl)?.href || item.source,
          originalName: originalName(item.source),
          alt: item.alt || '',
          usedOn: [],
        });
        images.push(seen.get(key));
      }
      const rec = seen.get(key);
      if (item.usedOn && !rec.usedOn.includes(item.usedOn)) rec.usedOn.push(item.usedOn);
      if (item.alt && !rec.alt) rec.alt = item.alt;
    }
    for (const item of downloads) {
      files.push({ source: item.source, usedOn: item.usedOn });
    }
    return { images, files };
  }

  const mediaDir = path.join(outDir, 'media');
  const filesDir = path.join(outDir, 'files');
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(filesDir, { recursive: true });
  const mediaSha = existingBySha(mediaDir);
  const fileSha = existingBySha(filesDir);
  const usedMedia = new Set(fs.existsSync(mediaDir) ? fs.readdirSync(mediaDir) : []);
  const usedFiles = new Set(fs.existsSync(filesDir) ? fs.readdirSync(filesDir) : []);
  const byKey = new Map();

  for (const item of imageSources) {
    const key = imageKey(item.source, baseUrl);
    if (!byKey.has(key)) {
      byKey.set(key, {
        source: resolveUrl(item.source, baseUrl)?.href || item.source,
        originalName: originalName(item.source),
        alt: item.alt || '',
        usedOn: [],
      });
    }
    const rec = byKey.get(key);
    if (item.usedOn && !rec.usedOn.includes(item.usedOn)) rec.usedOn.push(item.usedOn);
    if (item.alt && !rec.alt) rec.alt = item.alt;
  }

  const shaOwner = new Map();
  for (const rec of byKey.values()) {
    let res;
    try {
      res = await fetch(rec.source, { headers: { Accept: ACCEPT }, redirect: 'follow' });
    } catch {
      images.push({ ...rec, error: 0 });
      continue;
    }
    if (!res.ok) {
      images.push({ ...rec, error: res.status });
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
    const contentType = res.headers.get('content-type') || '';
    if (shaOwner.has(sha1) || mediaSha.has(sha1)) {
      const file = shaOwner.get(sha1) || mediaSha.get(sha1);
      const size = await sizeOf(buf);
      const row = {
        ...rec,
        file,
        bytes: buf.length,
        sha1,
        width: size.width,
        height: size.height,
      };
      if (shaOwner.has(sha1)) row.duplicateOf = file;
      else shaOwner.set(sha1, file);
      images.push(row);
      continue;
    }
    const ext = extFrom(contentType, rec.originalName);
    const name = uniqueName(mediaDir, slugName(rec.originalName), ext, usedMedia);
    fs.writeFileSync(path.join(mediaDir, name), buf);
    shaOwner.set(sha1, name);
    mediaSha.set(sha1, name);
    const size = await sizeOf(buf);
    images.push({
      ...rec,
      file: name,
      bytes: buf.length,
      sha1,
      width: size.width,
      height: size.height,
    });
  }

  for (const item of downloads) {
    let res;
    try {
      res = await fetch(item.source, { redirect: 'follow' });
    } catch {
      files.push({ source: item.source, usedOn: item.usedOn, error: 0 });
      continue;
    }
    if (!res.ok) {
      files.push({ source: item.source, usedOn: item.usedOn, error: res.status });
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
    const orig = originalName(item.source);
    if (fileSha.has(sha1)) {
      files.push({ source: item.source, file: fileSha.get(sha1), usedOn: item.usedOn });
      continue;
    }
    const ext = extFrom(res.headers.get('content-type') || '', orig);
    const name = uniqueName(filesDir, slugName(orig), ext, usedFiles);
    fs.writeFileSync(path.join(filesDir, name), buf);
    fileSha.set(sha1, name);
    files.push({ source: item.source, file: name, usedOn: item.usedOn });
  }

  return { images, files };
}
