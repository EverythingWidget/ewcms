import fs from 'node:fs';
import path from 'node:path';
import { loadSiteConfig } from '../../node/site-config.mjs';
import { IMAGES } from '../../render/content/files.js';
import { MAX_UPLOAD, deleteImage, r2Config, uploadImage, writeImages } from '../../node/r2.mjs';
import { uploadLocal } from './local-upload.mjs';
import { imageUses } from '../lib/image-uses.js';
import { contentFilePath, writeFileAtomic } from '../../node/content.mjs';
import { checkContent } from '../../render/check/validate.js';
import { isCustomCss } from '../../node/custom-css.mjs';
import {
  createLocalDataLayer,
  diskRel,
  mediaFile,
  readContentFiles,
  editableFiles,
  readMediaManifest,
  readImages,
  languagesOp,
} from './local-data-layer.mjs';
import { pagesOp } from './pages-ops.mjs';
import { templatesOp, syncedOp, sourcesOp } from './library-ops.mjs';
import { deleteFile, listFiles, uploadFile } from './file-ops.mjs';

export { pagesOp, templatesOp, syncedOp, sourcesOp };

let publishing = false;

const LOOPBACK = /^(?:127(?:\.\d{1,3}){3}|::1|::ffff:127(?:\.\d{1,3}){3})$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLocalRequest(req) {
  if (!LOOPBACK.test(req.socket?.remoteAddress || '')) return false;
  const host = String(req.headers.host || '').toLowerCase();
  const hostname = host.replace(/:\d+$/, '');
  if (!LOCAL_HOSTS.has(hostname) && !hostname.endsWith('.localhost')) return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function mediaOp(root, env, { op, key, alt, credit } = {}, onWrite = () => {}) {
  const imagesFile = contentFilePath(root, IMAGES);
  const images = readImages(root);
  const manifest = readMediaManifest(root);
  const isR2 = typeof key === 'string' && Array.isArray(images[key]?.srcset);
  const isLocal = typeof key === 'string' && Object.hasOwn(manifest, key);
  const fail = (status, error, extra) => ({ status, body: { error, ...extra } });
  const done = (extra) => ({
    status: 200,
    body: { ok: true, ...extra, images: readImages(root), media: readMediaManifest(root) },
  });

  if (!['alt', 'credit', 'delete'].includes(op)) return fail(400, `Unknown media op "${op ?? ''}"`);
  if (!isR2 && !isLocal) return fail(404, `No image "${key ?? ''}"`);

  if (op === 'alt' || op === 'credit') {
    const clean = (v) =>
      String(v ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    const entry = { ...images[key] };
    if (op === 'alt') entry.alt = clean(alt);
    else
      entry.credit = Object.fromEntries(
        ['name', 'url', 'source', 'license']
          .map((k) => [k, clean(credit?.[k])])
          .filter(([, v]) => v),
      );
    if (!entry.alt) delete entry.alt;
    if (entry.credit && !entry.credit.name) delete entry.credit;
    if (Object.keys(entry).length) images[key] = entry;
    else delete images[key];
    writeImages(imagesFile, images, onWrite);
    return done({ key });
  }

  const uses = imageUses(readContentFiles(root), key);
  if (uses.length)
    return fail(409, `${key} is used in ${uses.map((u) => `${u.file}#${u.ptr}`).join(', ')}`, {
      uses,
    });
  if (isR2) {
    const r = await deleteImage(env, key, { imagesFile, onWrite });
    return r.body.ok ? done(r.body) : r;
  }
  const m = manifest[key];
  const files = [
    path.join(loadSiteConfig(root).mediaDir, key),
    ...[m.src, ...(m.srcset || []).map((s) => s.url)].map((u) =>
      path.join(loadSiteConfig(root).publicDir, u),
    ),
  ];
  const inside = (f) =>
    [loadSiteConfig(root).mediaDir, loadSiteConfig(root).publicMediaDir].some((d) =>
      path.resolve(f).startsWith(d + path.sep),
    );
  if (!files.every(inside)) return fail(400, `Not one of the site’s images: "${key}"`);
  onWrite();
  for (const f of new Set(files)) fs.rmSync(f, { force: true });
  delete manifest[key];
  writeFileAtomic(mediaFile(root), `${JSON.stringify(manifest, null, 2)}\n`);
  if (images[key]) {
    delete images[key];
    writeImages(imagesFile, images);
  }
  return done({
    key,
    deleted: [...new Set(files)].map((f) => path.relative(root, f).split(path.sep).join('/')),
  });
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const tooLarge = () =>
      Object.assign(new Error(`Too large (max ${limit / 1024 / 1024} MB)`), { status: 413 });
    if (Number(req.headers['content-length']) > limit) return reject(tooLarge());
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) reject(tooLarge());
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const readBody = async (req, limit = 5 * 1024 * 1024) =>
  (await readRaw(req, limit)).toString('utf8');

async function readJSON(req) {
  if (!(req.headers['content-type'] || '').includes('application/json')) {
    const err = new Error('JSON only');
    err.status = 415;
    throw err;
  }
  try {
    return JSON.parse((await readBody(req)) || '{}');
  } catch {
    throw Object.assign(new Error('The request is not valid JSON'), { status: 400 });
  }
}

export const DRAFT_PARAM = 'draft';
const isSession = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
const MAX_SESSIONS = 20;

export const draftsFor = (drafts, session) =>
  (isSession(session) && Object.hasOwn(drafts, session) && drafts[session]) || {};

export function draftOp(root, drafts, files, session, lang) {
  if (!isSession(session)) return { status: 400, body: { error: 'No draft session' } };
  if (!files || typeof files !== 'object' || Array.isArray(files))
    return { status: 400, body: { error: 'No files' } };
  const known = editableFiles(root, lang);
  const kept = Object.fromEntries(
    Object.entries(files).filter(
      ([f, data]) =>
        known.has(f) && (isCustomCss(f) ? typeof data === 'string' : checkContent(f, data).length === 0),
    ),
  );
  delete drafts[session];
  if (Object.keys(kept).length) drafts[session] = kept;
  const sessions = Object.keys(drafts);
  for (const s of sessions.slice(0, Math.max(0, sessions.length - MAX_SESSIONS))) delete drafts[s];
  const skipped = Object.keys(files).filter((f) => !(f in kept));
  return { status: 200, body: { ok: true, files: Object.keys(kept), skipped } };
}

const sendJSON = (res, status, data) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
};

export function editorMiddleware({
  root,
  logger,
  env = {},
  drafts = {},
  onWrite = () => {},
  updater = null,
}) {
  const log = (msg) => logger.info(`\x1b[32m✓\x1b[0m ${msg}`, { timestamp: true });
  const data = createLocalDataLayer(root, { env, onWrite });
  const sizing = new Map();

  return async (req, res) => {
    try {
      if (!isLocalRequest(req))
        return sendJSON(res, 403, { error: 'The editor only accepts requests from localhost.' });
      const route = `${req.method} ${(req.url || '').split('?')[0]}`;

      const langOf = (req, body) => {
        const q = new URL(req.url || '', 'http://local').searchParams.get('lang');
        return (body && body.lang) || q || undefined;
      };

      if (route === 'GET /content') return sendJSON(res, 200, data.load(langOf(req)));

      if (route === 'GET /files') {
        const { status, body } = await listFiles(root, env);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /save') {
        const bodyIn = await readJSON(req);
        const lang = langOf(req, bodyIn);
        const { status, body } = data.save(bodyIn.files, lang);
        if (body.ok)
          log(`editor saved ${body.written.map((n) => diskRel(root, n, lang)).join(', ')}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /draft') {
        const bodyIn = await readJSON(req);
        const { status, body } = draftOp(root, drafts, bodyIn.files, bodyIn.session, langOf(req, bodyIn));
        return sendJSON(res, status, body);
      }

      if (route === 'POST /upload') {
        const type = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim();
        const name = decodeURIComponent(String(req.headers['x-filename'] || ''));
        const body = await readRaw(req, MAX_UPLOAD);
        if (r2Config(env).missing) {
          const { status, body: out, sized } = uploadLocal(root, { name, type, body });
          if (out.ok) {
            const manifest = mediaFile(root);
            sizing.set(
              out.key,
              sized.then((r) => {
                if (r.body.ok) {
                  onWrite([[manifest, fs.readFileSync(manifest, 'utf8')]]);
                  log(`editor made the sizes of media/${out.key}`);
                }
                return r;
              }),
            );
            out.media = readMediaManifest(root);
            log(`editor saved ${name} to media/${out.key}`);
          }
          return sendJSON(res, status, out);
        }
        const { status, body: out } = await uploadImage(
          env,
          { name, type, body },
          { imagesFile: contentFilePath(root, IMAGES), onWrite },
        );
        if (out.ok)
          log(
            out.existing
              ? `editor upload: ${out.key} is already in R2`
              : `editor uploaded ${out.image.srcset.length} sizes of ${name} to R2 (${out.key})`,
          );
        return sendJSON(res, status, out);
      }

      if (route === 'POST /media/sizes') {
        const { key } = await readJSON(req);
        const r = (await sizing.get(key)) || { status: 200, body: { ok: true, key } };
        sizing.delete(key);
        return sendJSON(res, r.status, { ...r.body, media: readMediaManifest(root) });
      }

      if (route === 'POST /media') {
        const body = await readJSON(req);
        const { status, body: out } = await mediaOp(root, env, body, onWrite);
        if (out.ok) log(`editor media: ${body.op} ${body.key}`);
        return sendJSON(res, status, out);
      }

      if (route === 'POST /files/upload') {
        const type = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim();
        const name = decodeURIComponent(String(req.headers['x-filename'] || ''));
        const body = await readRaw(req, MAX_UPLOAD);
        const { status, body: out } = await uploadFile(root, env, { name, type, body }, onWrite);
        if (out.ok)
          log(
            out.existing
              ? `editor file: ${out.name} is already there`
              : `editor saved ${name} as files/${out.name}`,
          );
        return sendJSON(res, status, out);
      }

      if (route === 'POST /files') {
        const body = await readJSON(req);
        if (body.op !== 'delete') return sendJSON(res, 400, { error: `Unknown files op "${body.op ?? ''}"` });
        const { status, body: out } = await deleteFile(root, env, body.name, onWrite);
        if (out.ok) log(`editor files: delete ${body.name}`);
        return sendJSON(res, status, out);
      }

      if (route === 'GET /status') return sendJSON(res, 200, await data.status());

      if (updater && route === 'GET /update') {
        const force = /[?&]force=1/.test(req.url || '');
        return sendJSON(res, 200, await updater.check(force));
      }
      if (updater && route === 'GET /update/status') return sendJSON(res, 200, updater.status());
      if (updater && route === 'POST /update')
        return sendJSON(res, 200, await updater.start((await readJSON(req)).to));

      if (route === 'POST /pages') {
        const op = await readJSON(req);
        const { status, body } = pagesOp(root, op, onWrite);
        if (body.ok)
          log(
            `editor pages: ${op.op} ${[...body.created, ...body.removed.map((f) => `-${f}`)].join(', ')}`,
          );
        return sendJSON(res, status, body);
      }

      if (route === 'POST /templates') {
        const { status, body } = templatesOp(root, await readJSON(req), onWrite);
        if (body.ok)
          log(
            `editor templates: ${body.removed.length ? 'deleted' : 'added'} ${loadSiteConfig(root).templatesRel}/${body.id}.json`,
          );
        return sendJSON(res, status, body);
      }

      if (route === 'POST /languages') {
        const op = await readJSON(req);
        const { status, body } = languagesOp(root, op, onWrite);
        if (body.ok) log(`editor languages: ${op.op} ${op.lang}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /sources') {
        const { status, body } = sourcesOp(root, await readJSON(req), onWrite);
        if (body.ok) log(`editor sources: added ${body.created.join(', ')}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /synced') {
        const { status, body } = syncedOp(root, await readJSON(req), onWrite);
        if (body.ok)
          log(`editor synced sections: ${body.removed.length ? 'deleted' : 'added'} ${body.id}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /publish') {
        const { message } = await readJSON(req);
        if (publishing) return sendJSON(res, 409, { error: 'A publish is already running.' });
        publishing = true;
        try {
          const { status, body } = await data.publish(message);
          if (body.ok) log(`editor published ${body.short} to origin/${body.branch}`);
          else
            logger.warn(`editor publish: ${body.error}${body.output ? `\n${body.output}` : ''}`, {
              timestamp: true,
            });
          return sendJSON(res, status, body);
        } finally {
          publishing = false;
        }
      }

      sendJSON(res, 404, { error: 'Unknown editor endpoint' });
    } catch (err) {
      sendJSON(res, err.status || 500, { error: err.message });
    }
  };
}
