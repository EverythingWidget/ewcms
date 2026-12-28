import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { FILES } from '../render/content/files.js';
import { fileExt, isSafeFileName } from '../render/files.js';
import { slugify } from '../render/helpers.js';
import { loadSiteConfig } from './site-config.mjs';
import { listDir } from './list-dir.mjs';

const MIME = {
  pdf: 'application/pdf',
  zip: 'application/zip',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  webm: 'video/webm',
};

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|tiff?|svg)$/i;

export const mimeOf = (name, type = '') => {
  const given = String(type || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (given && given !== 'application/octet-stream') return given;
  const ext = /\.([A-Za-z0-9]+)$/.exec(String(name || ''))?.[1]?.toLowerCase();
  return MIME[ext] || 'application/octet-stream';
};

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/tiff',
]);

export const isImageUpload = (name, type) =>
  IMAGE_TYPES.has(String(type || '').split(';')[0].trim()) || IMAGE_EXT.test(String(name || ''));

export function uploadFileName(name) {
  const raw = String(name || '').replace(/^.*[/\\]/, '');
  const ext = /\.([A-Za-z0-9]+)$/.exec(raw)?.[1]?.toLowerCase() || '';
  const base = slugify(raw.replace(/\.[A-Za-z0-9]+$/i, '')).slice(0, 60) || 'file';
  const out = ext ? `${base}.${ext}` : base;
  return isSafeFileName(out) ? out : '';
}

export function uniqueFileName(dir, name, body) {
  const file = path.join(dir, name);
  if (!fs.existsSync(file) || fs.readFileSync(file).equals(body)) return name;
  const ext = /\.([A-Za-z0-9]+)$/.exec(name)?.[1];
  const stem = ext ? name.slice(0, -(ext.length + 1)) : name;
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 10);
  return ext ? `${stem}-${hash}.${ext}` : `${stem}-${hash}`;
}

export function listLocalFiles(root) {
  const dir = loadSiteConfig(root).filesDir;
  if (!fs.existsSync(dir)) return {};
  const out = {};
  for (const e of listDir(dir)) {
    if (!e.isFile() || e.name.startsWith('.') || !isSafeFileName(e.name)) continue;
    const st = fs.statSync(path.join(dir, e.name));
    out[e.name] = {
      name: e.name,
      size: st.size,
      type: fileExt(e.name),
      mime: mimeOf(e.name),
      source: 'local',
    };
  }
  return out;
}

export function readR2Files(root) {
  const file = path.join(loadSiteConfig(root).contentRootDir, FILES);
  if (!fs.existsSync(file)) return {};
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const files = data?.files && typeof data.files === 'object' ? data.files : {};
    return Object.fromEntries(
      Object.entries(files)
        .filter(([name]) => isSafeFileName(name))
        .map(([name, v]) => [
          name,
          {
            name,
            size: Number(v?.size) || 0,
            type: fileExt(name),
            mime: mimeOf(name, v?.type),
            source: 'r2',
          },
        ]),
    );
  } catch {
    return {};
  }
}

export function filesCatalog(root) {
  return { ...readR2Files(root), ...listLocalFiles(root) };
}

export function writeR2Files(root, files, onWrite = () => {}) {
  const file = path.join(loadSiteConfig(root).contentRootDir, FILES);
  const clean = Object.fromEntries(
    Object.keys(files)
      .sort()
      .map((name) => [
        name,
        {
          size: Number(files[name]?.size) || 0,
          type: files[name]?.mime || mimeOf(name, files[name]?.type),
        },
      ]),
  );
  const text = `${JSON.stringify({ version: 1, files: clean }, null, 2)}\n`;
  onWrite(new Map([[file, text]]));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

export function copySiteFiles(site, outDir) {
  const from = site.filesDir;
  if (!fs.existsSync(from)) return [];
  const to = path.join(outDir, 'files');
  fs.mkdirSync(to, { recursive: true });
  const copied = [];
  for (const e of listDir(from)) {
    if (!e.isFile() || e.name.startsWith('.') || !isSafeFileName(e.name)) continue;
    fs.copyFileSync(path.join(from, e.name), path.join(to, e.name));
    copied.push(e.name);
  }
  return copied;
}

export function localFilePath(root, pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/files/')) return '';
  const name = decodeURIComponent(pathname.slice('/files/'.length).split(/[?#]/)[0]);
  if (!isSafeFileName(name)) return '';
  const dir = loadSiteConfig(root).filesDir;
  const file = path.resolve(dir, name);
  if (!file.startsWith(dir + path.sep) && file !== dir) return '';
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : '';
}

export function sendDownload(res, file, name) {
  res.setHeader('Content-Type', mimeOf(name));
  res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/"/g, '')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(file).pipe(res);
}
