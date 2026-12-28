import crypto from 'node:crypto';
import fs from 'node:fs';
import { AwsClient } from 'aws4fetch';
import { FORMAT, loadSharp, makeVariants, uprightSize, widthsFor } from './image-variants.mjs';
import { formatJSON } from './json-format.js';
import { writeFileAtomic } from './content.mjs';
import { VERSION } from '../render/content/files.js';
import { slugify } from '../render/helpers.js';

export const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/tiff',
]);
export const MAX_UPLOAD = 60 * 1024 * 1024;
const REQUIRED = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'];
export const NOT_CONFIGURED = 'R2 not configured: add keys to .env.local';

export function r2Config(env) {
  const need = env.R2_ENDPOINT ? REQUIRED.slice(1) : REQUIRED;
  const missing = need.filter((k) => !env[k]);
  if (missing.length) return { missing };
  return {
    endpoint: (env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).replace(
      /\/+$/,
      '',
    ),
    bucket: env.R2_BUCKET,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  };
}

const slug = (s) => slugify(s).slice(0, 60) || 'image';

export function imageBase(name, body) {
  const hash = sha256(body).slice(0, 10);
  return `images/${slug(String(name || '').replace(/\.[a-z0-9]+$/i, ''))}-${hash}`;
}

const sizeKey = (base, w) => `${base}-${w}.${FORMAT.ext}`;

const readJSON = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});

const client = (cfg) =>
  new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: 's3',
    region: 'auto',
  });
const objectUrl = (cfg, key) =>
  `${cfg.endpoint}/${[cfg.bucket, ...key.split('/')].map(encodeURIComponent).join('/')}`;
const sha256 = (body) => crypto.createHash('sha256').update(body).digest('hex');

async function check(res, what) {
  if (res.ok) return;
  const code = /<Code>([^<]+)<\/Code>/.exec(await res.text())?.[1];
  throw new Error(`R2 ${what} failed: ${res.status}${code ? ` ${code}` : ''}`);
}

// signed content hash: R2 rejects a body that changed on the way
async function putObject(cfg, { key, body, type, download = '' }) {
  const res = await client(cfg).fetch(objectUrl(cfg, key), {
    method: 'PUT',
    body,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Amz-Content-Sha256': sha256(body),
      ...(download ? { 'Content-Disposition': `attachment; filename="${download}"` } : {}),
    },
  });
  await check(res, 'upload');
}

async function listObjects(cfg, prefix) {
  const out = [];
  let token = '';
  do {
    const q = new URLSearchParams({ 'list-type': '2', prefix });
    if (token) q.set('continuation-token', token);
    const res = await client(cfg).fetch(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}?${q}`, {
      method: 'GET',
      headers: { 'X-Amz-Content-Sha256': sha256('') },
    });
    await check(res, 'list');
    const xml = await res.text();
    for (const block of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = /<Key>([^<]+)<\/Key>/.exec(block[1])?.[1];
      const size = Number(/<Size>([^<]+)<\/Size>/.exec(block[1])?.[1] || 0);
      if (key) out.push({ key, size });
    }
    token = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] || '';
  } while (token);
  return out;
}

async function deleteObject(cfg, key) {
  const res = await client(cfg).fetch(objectUrl(cfg, key), {
    method: 'DELETE',
    headers: { 'X-Amz-Content-Sha256': sha256('') },
  });
  await check(res, 'delete');
}

const readImageMap = (file) => readJSON(file)?.images || {};

export function writeImages(imagesFile, images, onWrite = () => {}) {
  onWrite();
  writeFileAtomic(
    imagesFile,
    formatJSON({
      version: VERSION,
      images: Object.fromEntries(
        Object.keys(images)
          .sort()
          .map((k) => [k, images[k]]),
      ),
    }),
  );
}

export async function uploadImage(env, { name, type, body }, { imagesFile, onWrite = () => {} }) {
  const cfg = r2Config(env);
  if (cfg.missing) return { status: 503, body: { error: NOT_CONFIGURED, missing: cfg.missing } };
  if (!IMAGE_TYPES.has(type))
    return {
      status: 415,
      body: {
        error: `Not an image type the site takes (${type || 'unknown'}): JPEG, PNG, WebP, AVIF, GIF or TIFF`,
      },
    };
  if (!body.length) return { status: 400, body: { error: 'Empty file' } };
  const sharp = await loadSharp();
  if (!sharp) return { status: 500, body: { error: 'sharp is not installed: run bun install' } };

  let width;
  try {
    ({ width } = await uprightSize(sharp, body));
  } catch {
    return { status: 415, body: { error: `Could not read ${name || 'the file'} as an image` } };
  }
  const base = imageBase(name, body);
  const key = sizeKey(base, widthsFor(width).at(-1));
  const images = readImageMap(imagesFile);
  if (images[key])
    return { status: 200, body: { ok: true, key, image: images[key], existing: true } };

  const v = await makeVariants(sharp, body);
  const srcset = v.sizes.map(({ w }) => ({ key: sizeKey(base, w), w }));
  await Promise.all(
    v.sizes.map(({ w, buffer }) =>
      putObject(cfg, { key: sizeKey(base, w), body: buffer, type: FORMAT.type }),
    ),
  );
  const image = { width: v.width, height: v.height, srcset, color: v.color, lqip: v.lqip };
  const latestImages = readImageMap(imagesFile);
  writeImages(imagesFile, { ...latestImages, [key]: image }, onWrite);
  const bytes = v.sizes.reduce((n, s) => n + s.buffer.length, 0);
  return { status: 200, body: { ok: true, key, image, size: body.length, stored: bytes } };
}

export async function deleteImage(env, key, { imagesFile, onWrite = () => {} }) {
  const cfg = r2Config(env);
  if (cfg.missing) return { status: 503, body: { error: NOT_CONFIGURED, missing: cfg.missing } };
  const image = readImageMap(imagesFile)[key];
  if (!Array.isArray(image?.srcset))
    return { status: 404, body: { error: `No R2 image "${key}"` } };
  await Promise.all(image.srcset.map((s) => deleteObject(cfg, s.key)));
  const now = readImageMap(imagesFile);
  delete now[key];
  writeImages(imagesFile, now, onWrite);
  return { status: 200, body: { ok: true, key, deleted: image.srcset.map((s) => s.key) } };
}

export async function uploadDownload(env, { name, type, body }) {
  const cfg = r2Config(env);
  if (cfg.missing) return { status: 503, body: { error: NOT_CONFIGURED, missing: cfg.missing } };
  if (!body.length) return { status: 400, body: { error: 'Empty file' } };
  const key = `files/${name}`;
  await putObject(cfg, { key, body, type, download: name });
  return { status: 200, body: { ok: true, name, size: body.length, source: 'r2' } };
}

export async function deleteDownload(env, name) {
  const cfg = r2Config(env);
  if (cfg.missing) return { status: 503, body: { error: NOT_CONFIGURED, missing: cfg.missing } };
  await deleteObject(cfg, `files/${name}`);
  return { status: 200, body: { ok: true, name } };
}

export async function listDownloads(env) {
  const cfg = r2Config(env);
  if (cfg.missing) return [];
  const listed = await listObjects(cfg, 'files/');
  return listed
    .map(({ key, size }) => ({ name: key.slice('files/'.length), size }))
    .filter((f) => f.name && !f.name.includes('/'));
}
