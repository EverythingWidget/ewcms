/**
 * Image uploads to Cloudflare R2 (S3-compatible API), for the editor's upload endpoint
 * (POST /__editor/upload, src/editor/server/editor-server.mjs). Node only, dev server only.
 *
 * The keys come from .env.local (git-ignored, see .env.example), read on the Node side by
 * the static-site plugin with Vite's loadEnv. They never reach the browser: only VITE_*
 * variables are exposed to client code.
 *
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET   required
 *   R2_ENDPOINT   optional: another S3 endpoint (tests use a local mock)
 *
 * An upload is resized like the images in media/ (src/cli/image-variants.mjs: auto-rotated,
 * metadata stripped, WebP at 480/960/1600 px, never wider than the original) and each size is
 * stored as photos/<name>-<hash>-<width>.webp. The hash is of the original bytes: the same
 * image always gets the same keys, and the objects can be cached forever. The original itself
 * is not kept: the largest size is the fallback src, and it is the key the content stores.
 *
 * deleteImage removes every size of an uploaded image from R2 and its images.json entry (the
 * Media window's Delete, only for images nothing uses).
 *
 * Sizes, placeholder and color go into content/images.json (IMAGES, files.js), keyed by
 * that key, so the build renders srcset, width/height and the blurred placeholder without
 * downloading anything from R2. Publish commits it with the content.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { AwsClient } from 'aws4fetch';
import { FORMAT, loadSharp, makeVariants, uprightSize, widthsFor } from './image-variants.mjs';
import { formatJSON } from '../editor/lib/json-format.js';
import { writeFileAtomic } from './content.mjs';
import { VERSION } from '../render/files.js';
import { slugify } from '../render/helpers.js';

/** Image types an upload can be (they are stored as WebP). */
export const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/tiff',
]);
export const MAX_UPLOAD = 60 * 1024 * 1024; // 60 MB: camera JPEGs, and most TIFFs
const REQUIRED = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'];
export const NOT_CONFIGURED = 'R2 not configured: add keys to .env.local';

/** The R2 settings from `env`, or { missing: [names] } when some are not set. */
export function r2Config(env) {
  const need = env.R2_ENDPOINT ? REQUIRED.slice(1) : REQUIRED; // a custom endpoint needs no account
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

// an image key's name part: the site's slug, at most 60 characters
const slug = (s) => slugify(s).slice(0, 60) || 'image';

/** "Noor Vermeer 01.JPG" + bytes -> "photos/noor-vermeer-01-3f9a0c1b2d" (sizes add "-<width>.webp") */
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

/** Throws "R2 <what> failed: <status> <R2 error code>" for a failed answer. */
async function check(res, what) {
  if (res.ok) return;
  const code = /<Code>([^<]+)<\/Code>/.exec(await res.text())?.[1];
  throw new Error(`R2 ${what} failed: ${res.status}${code ? ` ${code}` : ''}`);
}

/**
 * PUT one object, signed with SigV4 (region "auto") including the hash of the bytes, so R2
 * rejects a body that changed on the way. Throws with R2's error code when it fails.
 */
async function putObject(cfg, { key, body, type }) {
  const res = await client(cfg).fetch(objectUrl(cfg, key), {
    method: 'PUT',
    body,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Amz-Content-Sha256': sha256(body),
    },
  });
  await check(res, 'upload');
}

/** DELETE one object (SigV4 like putObject). A key that is already gone is fine (S3: 204). */
async function deleteObject(cfg, key) {
  const res = await client(cfg).fetch(objectUrl(cfg, key), {
    method: 'DELETE',
    headers: { 'X-Amz-Content-Sha256': sha256('') },
  });
  await check(res, 'delete');
}

/** images.json's images ({ key: entry }); {} when there is no file. */
const readImageMap = (file) => readJSON(file)?.images || {};

/** Write images.json ({ version, images }) sorted by key (formatted like Save), right after onWrite(). */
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

/**
 * Check, resize and store one uploaded image: { status, body } for the endpoint; body.key is
 * the value for the content, body.image its images.json entry.
 *   env           the R2_* variables
 *   name, type    the original file name and Content-Type; body: its bytes
 *   imagesFile    the images.json to add the entry to
 *   onWrite       called right before images.json is written
 * The same image again (same bytes, same name) uploads nothing: it is already in images.json.
 */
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
  // re-read: another upload may have finished meanwhile
  writeImages(imagesFile, { ...readImageMap(imagesFile), [key]: image }, onWrite);
  const bytes = v.sizes.reduce((n, s) => n + s.buffer.length, 0);
  return { status: 200, body: { ok: true, key, image, size: body.length, stored: bytes } };
}

/**
 * Delete an uploaded image: every size in R2, then its images.json entry (alt included).
 * { status, body } like uploadImage. The caller checks that nothing uses it.
 */
export async function deleteImage(env, key, { imagesFile, onWrite = () => {} }) {
  const cfg = r2Config(env);
  if (cfg.missing) return { status: 503, body: { error: NOT_CONFIGURED, missing: cfg.missing } };
  const image = readImageMap(imagesFile)[key];
  if (!Array.isArray(image?.srcset))
    return { status: 404, body: { error: `No R2 image "${key}"` } };
  await Promise.all(image.srcset.map((s) => deleteObject(cfg, s.key)));
  const now = readImageMap(imagesFile); // re-read, like the upload
  delete now[key];
  writeImages(imagesFile, now, onWrite);
  return { status: 200, body: { ok: true, key, deleted: image.srcset.map((s) => s.key) } };
}
