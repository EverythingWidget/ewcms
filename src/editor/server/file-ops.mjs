import fs from 'node:fs';
import path from 'node:path';
import { r2Config, uploadDownload, deleteDownload, listDownloads } from '../../node/r2.mjs';
import {
  filesCatalog,
  isImageUpload,
  listLocalFiles,
  mimeOf,
  readR2Files,
  uniqueFileName,
  uploadFileName,
  writeR2Files,
} from '../../node/files.mjs';
import { fileExt, isSafeFileName } from '../../render/files.js';
import { loadSiteConfig } from '../../node/site-config.mjs';
import { fileUses } from '../lib/file-uses.js';
import { readContentFiles } from './local-data-layer.mjs';

const fail = (status, error, extra) => ({ status, body: { error, ...extra } });

async function r2Listed(env) {
  try {
    const listed = await listDownloads(env);
    return Object.fromEntries(
      listed
        .filter((f) => isSafeFileName(f.name))
        .map((f) => [
          f.name,
          {
            name: f.name,
            size: f.size,
            type: fileExt(f.name),
            mime: mimeOf(f.name),
            source: 'r2',
          },
        ]),
    );
  } catch {
    return null;
  }
}

export async function listFiles(root, env) {
  const local = listLocalFiles(root);
  const disk = readR2Files(root);
  const live = r2Config(env).missing ? disk : (await r2Listed(env)) || disk;
  const files = { ...live, ...local };
  const content = readContentFiles(root);
  return {
    status: 200,
    body: {
      ok: true,
      r2: !r2Config(env).missing,
      files: Object.fromEntries(
        Object.keys(files)
          .sort()
          .map((name) => [name, { ...files[name], uses: fileUses(content, name) }]),
      ),
    },
  };
}

export async function uploadFile(root, env, { name, type, body }, onWrite = () => {}) {
  if (isImageUpload(name, type))
    return fail(415, `Not a downloadable file (${type || 'unknown'}): images go in Media › Images`);
  if (!body.length) return fail(400, 'Empty file');
  const safe = uploadFileName(name);
  if (!safe) return fail(400, 'The file name is not usable: use letters, digits, dots or dashes');
  const mime = mimeOf(safe, type);
  if (r2Config(env).missing) {
    const dir = loadSiteConfig(root).filesDir;
    fs.mkdirSync(dir, { recursive: true });
    const stored = uniqueFileName(dir, safe, body);
    const file = path.join(dir, stored);
    const existing = fs.existsSync(file);
    if (!existing) fs.writeFileSync(file, body);
    const catalog = filesCatalog(root);
    return {
      status: 200,
      body: {
        ok: true,
        name: stored,
        file: catalog[stored],
        local: true,
        existing,
        files: catalog,
      },
    };
  }
  const disk = readR2Files(root);
  const local = listLocalFiles(root);
  if (local[safe] || disk[safe]) {
    const catalog = filesCatalog(root);
    return {
      status: 200,
      body: { ok: true, name: safe, file: catalog[safe], existing: true, files: catalog },
    };
  }
  const put = await uploadDownload(env, { name: safe, type: mime, body });
  if (put.status !== 200) return put;
  writeR2Files(root, { ...disk, [safe]: { size: body.length, mime, type: mime } }, onWrite);
  const catalog = filesCatalog(root);
  return {
    status: 200,
    body: { ok: true, name: safe, file: catalog[safe], local: false, files: catalog },
  };
}

export async function deleteFile(root, env, name, onWrite = () => {}) {
  if (!isSafeFileName(name)) return fail(400, `Not a file name: "${name ?? ''}"`);
  const uses = fileUses(readContentFiles(root), name);
  if (uses.length)
    return fail(409, `${name} is used in ${uses.map((u) => `${u.file}#${u.ptr}`).join(', ')}`, {
      uses,
    });
  const local = listLocalFiles(root);
  if (local[name]) {
    const file = path.join(loadSiteConfig(root).filesDir, name);
    onWrite();
    fs.rmSync(file, { force: true });
    return { status: 200, body: { ok: true, name, files: filesCatalog(root) } };
  }
  const disk = readR2Files(root);
  if (!disk[name] && r2Config(env).missing) return fail(404, `No file "${name}"`);
  if (!r2Config(env).missing) {
    const gone = await deleteDownload(env, name);
    if (gone.status !== 200) return gone;
  } else if (!disk[name]) return fail(404, `No file "${name}"`);
  const next = { ...disk };
  delete next[name];
  writeR2Files(root, next, onWrite);
  return { status: 200, body: { ok: true, name, files: filesCatalog(root) } };
}
