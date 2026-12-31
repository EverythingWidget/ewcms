import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import {
  VERSION,
  THEME,
  syncedFile,
  isSyncedId,
  sourceIds,
  templateFile,
  isTemplateId,
} from '../../render/content/files.js';
import { templateRoleCopies } from '../../render/theme/colors-model.js';
import {
  templateFiles,
  contentFilePath,
  readContentFile,
  writeFileAtomic,
} from '../../node/content.mjs';
import { readContentFiles } from './local-data-layer.mjs';
import { newSource } from '../lib/source-edit.js';
import { set } from '../lib/pointer.js';
import { checkContent, syncedUsers } from '../../render/check/validate.js';
import { usesOf } from '../../widgets/list/template-uses.js';

export function templatesOp(
  root,
  { op, data, id: gone, from } = {},
  onWrite = () => {},
  random = Math.random,
) {
  if (op === 'delete') return deleteTemplate(root, gone, onWrite);
  if (op !== 'add') return { status: 400, body: { error: `Unknown template op "${op}"` } };
  const have = new Set(templateFiles(root));
  return addFile(
    root,
    'tpl',
    templateFile,
    (f) => have.has(f),
    data,
    onWrite,
    random,
    'template',
    undefined,
    typeof from === 'string' && from ? (id) => themeCopiesOf(root, from, id) : undefined,
  );
}

function themeOf(root) {
  return fs.existsSync(contentFilePath(root, THEME))
    ? readContentFile(root, THEME, { check: false })
    : { version: VERSION };
}

function themeCopiesOf(root, from, to) {
  const theme = themeOf(root);
  const copies = templateRoleCopies(theme, from, to);
  if (!copies.length) return {};
  const next = structuredClone(theme);
  for (const [ptr, value] of copies) set(next, ptr, value);
  const problems = checkContent(THEME, next);
  if (problems.length)
    return { status: 400, body: { error: `Not added. ${problems.join('; ')}`, problems } };
  return {
    texts: [[contentFilePath(root, THEME), formatJSON(next)]],
    body: { changed: [THEME], files: { [THEME]: next } },
  };
}

function addFile(root, prefix, fileOf, taken, data, onWrite, random, what, lang, extraOf) {
  let id;
  for (let i = 0; i < 50 && (!id || taken(fileOf(id))); i++)
    id = `${prefix}-${Array.from({ length: 4 }, () => '0123456789abcdefghjkmnpqrstvwxyz'[Math.floor(random() * 32)]).join('')}`;
  if (taken(fileOf(id))) return { status: 500, body: { error: `No free ${what} id` } };
  const file = fileOf(id);
  const clean = { version: VERSION, ...(data && typeof data === 'object' ? data : {}) };
  const problems = checkContent(file, clean);
  if (problems.length)
    return { status: 400, body: { error: `Not added. ${problems.join('; ')}`, problems } };
  const abs = contentFilePath(root, file, lang);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const texts = new Map([[abs, formatJSON(clean)]]);
  let extraBody = {};
  if (extraOf) {
    const extra = extraOf(id);
    if (extra.status) return extra;
    for (const [fileAbs, text] of extra.texts || []) texts.set(fileAbs, text);
    extraBody = extra.body || {};
  }
  onWrite(texts);
  for (const [fileAbs, text] of texts) writeFileAtomic(fileAbs, text);
  return {
    status: 200,
    body: { ok: true, id, file, data: clean, created: [file], removed: [], ...extraBody },
  };
}

export function syncedOp(
  root,
  { op, data, id, lang } = {},
  onWrite = () => {},
  random = Math.random,
) {
  const exists = (f) => fs.existsSync(contentFilePath(root, f, lang));
  if (op === 'add')
    return addFile(root, 'sy', syncedFile, exists, data, onWrite, random, 'synced section', lang);
  if (op !== 'delete') return { status: 400, body: { error: `Unknown synced section op "${op}"` } };
  const file = isSyncedId(id) && syncedFile(id);
  if (!file || !exists(file))
    return { status: 404, body: { error: `No synced section "${id ?? ''}"` } };
  const users = syncedUsers(readContentFiles(root, lang), id);
  if (users.length)
    return {
      status: 409,
      body: { error: `Not deleted: it is on ${users.join(', ')}`, users },
    };
  onWrite();
  fs.rmSync(contentFilePath(root, file, lang), { force: true });
  return { status: 200, body: { ok: true, id, created: [], removed: [file] } };
}

export function sourcesOp(root, { op, name, lang } = {}, onWrite = () => {}) {
  if (op !== 'add') return { status: 400, body: { error: `Unknown sources op "${op ?? ''}"` } };
  const made = newSource(name, sourceIds(readContentFiles(root, lang)));
  if (!made) return { status: 400, body: { error: 'Type a name for the source' } };
  const problems = Object.entries(made.files).flatMap(([file, data]) => checkContent(file, data));
  if (problems.length)
    return { status: 400, body: { error: `Not added. ${problems.join('; ')}`, problems } };
  const texts = new Map(
    Object.entries(made.files).map(([file, data]) => [
      contentFilePath(root, file, lang),
      formatJSON(data),
    ]),
  );
  onWrite(texts);
  for (const [abs, text] of texts) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    writeFileAtomic(abs, text);
  }
  const created = Object.keys(made.files);
  return { status: 200, body: { ok: true, id: made.id, files: made.files, created, removed: [] } };
}

function deleteTemplate(root, id, onWrite) {
  const file = isTemplateId(id) && templateFile(id);
  if (!file || !templateFiles(root).includes(file))
    return { status: 404, body: { error: `No template "${id ?? ''}"` } };
  const users = Object.entries(readContentFiles(root))
    .filter(([f, json]) => f !== file && usesOf(json).templates.has(id))
    .map(([f]) => f);
  if (users.length)
    return {
      status: 409,
      body: { error: `Not deleted: ${users.join(', ')} ${users.length === 1 ? 'uses' : 'use'} it` },
    };
  const abs = contentFilePath(root, file);
  onWrite();
  fs.rmSync(abs, { force: true });
  return { status: 200, body: { ok: true, id, created: [], removed: [file] } };
}
