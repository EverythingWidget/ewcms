import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../cli/site-config.mjs';
import {
  ANIMATIONS,
  IMAGES,
  isContentFile,
  LANG_FILES,
  ROOT_FILES,
  THEME,
  itemsOf,
  schemaFile,
  schemaIdOf,
  sourceFile,
  sourceIdOf,
  FOLDERS,
  VERSION,
} from '../../render/files.js';
import { checkItems, imageChecker, schemaOf } from '../../render/schemas.js';
import { r2Config } from '../../cli/r2.mjs';
import {
  loadContent,
  assertNoSettingsFolder,
  contentFilePath,
  templateFiles,
  readContentFile,
  walkJson,
  writeFileAtomic,
} from '../../cli/content.mjs';
import { checkContent } from '../../render/validate.js';
import { omitDefaults } from '../../render/defaults.js';
import { bindingProblems } from '../../render/layout/bindings.js';
import { motionProblems } from '../../render/layout/motion.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { status, publish, GROUPS, MAX_FILE_BYTES, blockedReason } from './site-git.mjs';

export { status, publish, GROUPS, MAX_FILE_BYTES, blockedReason };

export const contentDirOf = (root) => loadSiteConfig(root).contentDir;
export const contentRel = (root) => loadSiteConfig(root).contentRel;

export const diskRel = (root, file) =>
  path.relative(root, contentFilePath(root, file)).split(path.sep).join('/');

export const CREATABLE = [THEME];

export function editableFiles(root) {
  assertNoSettingsFolder(root);
  const files = [];
  for (const folder of FOLDERS) {
    for (const name of walkJson(path.join(contentDirOf(root), folder))) {
      const file = `${folder}/${name}`;
      if (isContentFile(file) && file !== IMAGES) files.push(file);
    }
  }
  for (const file of LANG_FILES)
    if (fs.existsSync(path.join(contentDirOf(root), file))) files.push(file);
  for (const file of ROOT_FILES)
    if (file !== IMAGES && (CREATABLE.includes(file) || fs.existsSync(contentFilePath(root, file))))
      files.push(file);
  files.push(...templateFiles(root));
  return new Set(files);
}

export const readContentFiles = (root) =>
  Object.fromEntries(
    [...editableFiles(root)].map((f) => [
      f,
      CREATABLE.includes(f) && !fs.existsSync(contentFilePath(root, f))
        ? { version: VERSION }
        : readContentFile(root, f, { check: false }),
    ]),
  );

export const mediaFile = (root) => loadSiteConfig(root).manifest;
export const readMediaManifest = (root) =>
  fs.existsSync(mediaFile(root)) ? JSON.parse(fs.readFileSync(mediaFile(root), 'utf8')) : {};

export function readMedia(root) {
  return Object.fromEntries(
    Object.entries(readMediaManifest(root)).map(([k, m]) => [
      k,
      {
        src: m.src,
        thumb: m.srcset?.[0]?.url || m.src,
        width: m.width,
        height: m.height,
        sizes: m.srcset?.length || 1,
      },
    ]),
  );
}

export const readImages = (root) =>
  fs.existsSync(contentFilePath(root, IMAGES)) ? readContentFile(root, IMAGES).images || {} : {};

function sourceProblems(root, files) {
  const names = Object.keys(files);
  const ids = new Set([...names.map(sourceIdOf), ...names.map(schemaIdOf)].filter(Boolean));
  const read = (file) =>
    file in files
      ? files[file]
      : fs.existsSync(contentFilePath(root, file))
        ? readContentFile(root, file, { check: false })
        : undefined;
  const images = read(IMAGES)?.images || {};
  const imageExists = imageChecker(readMediaManifest(root), images);
  return [...ids].flatMap((id) => {
    const list = itemsOf(read(sourceFile(id)));
    const schema = schemaOf(
      { sources: { [id]: list }, schemas: { [id]: read(schemaFile(id)) } },
      id,
    );
    return checkItems(list, schema, { imageExists }).map(
      (p) => `${contentRel(root)}/${sourceFile(id)}: ${p}`,
    );
  });
}

function motionErrors(root, files) {
  const names = Object.keys(files);
  const content = loadContent(root, files);
  return motionProblems(content, { files: names.includes(ANIMATIONS) ? null : new Set(names) });
}

function bindingErrors(root, files) {
  const names = Object.keys(files);
  const all = names.some((n) => sourceIdOf(n) || schemaIdOf(n));
  const content = loadContent(root, files);
  return bindingProblems(content, {
    types: WIDGET_TYPES,
    files: all ? null : new Set(names),
  })
    .filter((p) => p.level === 'error')
    .map((p) => p.message);
}

export function save(root, files, onWrite = () => {}) {
  const names = Object.keys(files && typeof files === 'object' ? files : {});
  const editable = editableFiles(root);
  const bad = names.filter((n) => !editable.has(n));
  if (!names.length || bad.length)
    return { status: 400, body: { error: `Not writable: ${bad.join(', ') || '(nothing)'}` } };
  for (const n of names) files[n] = omitDefaults(n, files[n]);
  const shape = names.flatMap((n) =>
    checkContent(n, files[n]).map((p) => `${diskRel(root, n)}: ${p}`),
  );
  const problems = shape.length
    ? shape
    : [...sourceProblems(root, files), ...bindingErrors(root, files), ...motionErrors(root, files)];
  if (problems.length)
    return { status: 400, body: { error: `Not saved. ${problems.join('; ')}`, problems } };
  const texts = new Map(names.map((n) => [contentFilePath(root, n), formatJSON(files[n])]));
  onWrite(texts);
  for (const [file, text] of texts) writeFileAtomic(file, text);
  return { status: 200, body: { ok: true, written: names } };
}

export function createLocalDataLayer(root, { env = {}, onWrite = () => {} } = {}) {
  return {
    load: () => ({
      mode: 'dev',
      files: readContentFiles(root),
      media: readMedia(root),
      images: readImages(root),
      r2: !r2Config(env).missing,
    }),
    save: (files) => save(root, files, onWrite),
    status: () => status(root),
    publish: (message) => publish(root, message),
  };
}
