import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../cli/site-config.mjs';
import {
  ANIMATIONS,
  IMAGES,
  isContentFile,
  LANG_FILES,
  HEADER,
  LANG_HEADER,
  LANG_SITE,
  ROOT_FILES,
  ROUTES,
  contentFromFiles,
  setContentDir,
  THEME,
  itemsOf,
  schemaFile,
  schemaIdOf,
  sourceFile,
  sourceIdOf,
  FOLDERS,
  VERSION,
  langFileName,
} from '../../render/files.js';
import { checkItems, imageChecker, schemaOf } from '../../render/schemas.js';
import { r2Config } from '../../cli/r2.mjs';
import {
  assertNoSettingsFolder,
  contentFilePath,
  otherLanguagePaths,
  otherPageIds,
  templateFiles,
  readContentFile,
  readContentDir,
  walkJson,
  writeFileAtomic,
} from '../../cli/content.mjs';
import { checkContent, routeChecks } from '../../render/validate.js';
import { omitDefaults } from '../../render/defaults.js';
import { bindingProblems } from '../../render/layout/bindings.js';
import { motionProblems } from '../../render/layout/motion.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { status, publish, GROUPS, MAX_FILE_BYTES, blockedReason } from './site-git.mjs';
import { menuIds } from '../lib/pages.js';

export { status, publish, GROUPS, MAX_FILE_BYTES, blockedReason };

export const contentDirOf = (root) => loadSiteConfig(root).contentDir;
export const contentRel = (root) => loadSiteConfig(root).contentRel;

export const diskRel = (root, file) =>
  path.relative(root, contentFilePath(root, file)).split(path.sep).join('/');

// made on the first edit: the theme, and the default language's site and menu texts
export const CREATABLE = [THEME, LANG_SITE, LANG_HEADER];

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
    if (CREATABLE.includes(file) || fs.existsSync(path.join(contentDirOf(root), langFileName(file))))
      files.push(file);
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

export const readImages = (root) =>
  fs.existsSync(contentFilePath(root, IMAGES)) ? readContentFile(root, IMAGES).images || {} : {};

function sourceProblems(root, files, disk) {
  const names = Object.keys(files);
  const ids = new Set([...names.map(sourceIdOf), ...names.map(schemaIdOf)].filter(Boolean));
  const read = (file) =>
    file in files
      ? files[file]
      : file in disk
        ? disk[file]
        : fs.existsSync(contentFilePath(root, file))
          ? readContentFile(root, file, { check: false })
          : undefined;
  const images = read(IMAGES)?.images || {};
  const imageExists = imageChecker(readMediaManifest(root), images);
  return [...ids].flatMap((id) => {
    const list = itemsOf(read(sourceFile(id)));
    const own = read(schemaFile(id));
    const schema = schemaOf({ sources: { [id]: list }, schemas: { [id]: own } }, id);
    return checkItems(list, schema, { imageExists, own: !!own && typeof own === 'object' }).map(
      (p) => `${contentRel(root)}/${sourceFile(id)}: ${p}`,
    );
  });
}

function motionErrors(root, files, content) {
  const names = Object.keys(files);
  return motionProblems(content, { files: names.includes(ANIMATIONS) ? null : new Set(names) });
}

function bindingErrors(root, files, content) {
  const names = Object.keys(files);
  const all = names.some((n) => sourceIdOf(n) || schemaIdOf(n));
  return bindingProblems(content, {
    types: WIDGET_TYPES,
    files: all ? null : new Set(names),
  })
    .filter((p) => p.level === 'error')
    .map((p) => p.message);
}

function routeErrors(root, files, disk) {
  const names = Object.keys(files);
  if (!names.includes(ROUTES)) return [];
  return routeChecks({ ...editableOf(root, disk), ...files }, { elsewhere: otherPageIds(root) })
    .problems;
}

function savedContent(root, files, disk) {
  const site = loadSiteConfig(root);
  setContentDir(site.contentRel);
  return {
    ...contentFromFiles({ ...disk, ...files }),
    media: readMediaManifest(root),
    fonts: site.themeMeta?.fonts,
  };
}

/** The editable files among the content folder read once (readContentFiles without reading again). */
function editableOf(root, disk) {
  return Object.fromEntries(
    [...editableFiles(root)].map((f) => [
      f,
      f in disk
        ? disk[f]
        : CREATABLE.includes(f) && !fs.existsSync(contentFilePath(root, f))
          ? { version: VERSION }
          : readContentFile(root, f, { check: false }),
    ]),
  );
}

/**
 * The other languages' header.json without the labels ("<id>", "<id>.all") of menu items that
 * are not in `menu` (the shared header.json data): [path on disk, data] to write. The default
 * language's is the editor's own file (its store drops them).
 */
export function otherLabelsGone(root, menu) {
  const ids = menuIds(menu);
  const [, ...others] = loadSiteConfig(root).languages;
  return others.flatMap((lang) => {
    const file = contentFilePath(root, LANG_HEADER, lang);
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return [];
    }
    const labels = data?.labels;
    if (!labels || typeof labels !== 'object') return [];
    const kept = Object.fromEntries(
      Object.entries(labels).filter(([k]) => ids.has(k.replace(/\.all$/, ''))),
    );
    return Object.keys(kept).length === Object.keys(labels).length
      ? []
      : [[file, { ...data, labels: kept }]];
  });
}

export function save(root, files, onWrite = () => {}) {
  const names = Object.keys(files && typeof files === 'object' ? files : {});
  const editable = editableFiles(root);
  const bad = names.filter((n) => !editable.has(n));
  if (!names.length || bad.length)
    return { status: 400, body: { error: 'Not writable: ' + (bad.join(', ') || '(nothing)') } };
  for (const n of names) files[n] = omitDefaults(n, files[n]);
  const shape = names.flatMap((n) =>
    checkContent(n, files[n]).map((p) => diskRel(root, n) + ': ' + p),
  );
  let problems = shape;
  if (!shape.length) {
    // one read of the content folder for every check
    const disk = readContentDir(root);
    const content = savedContent(root, files, disk);
    problems = [
      ...routeErrors(root, files, disk),
      ...sourceProblems(root, files, disk),
      ...bindingErrors(root, files, content),
      ...motionErrors(root, files, content),
    ];
  }
  if (problems.length)
    return { status: 400, body: { error: 'Not saved. ' + problems.join('; '), problems } };
  const texts = new Map(names.map((n) => [contentFilePath(root, n), formatJSON(files[n])]));
  if (names.includes(HEADER))
    for (const [file, data] of otherLabelsGone(root, files[HEADER])) texts.set(file, formatJSON(data));
  onWrite(texts);
  for (const [file, text] of texts) writeFileAtomic(file, text);
  return { status: 200, body: { ok: true, written: names } };
}

export function createLocalDataLayer(root, { env = {}, onWrite = () => {} } = {}) {
  return {
    load: () => ({
      mode: 'dev',
      files: readContentFiles(root),
      media: readMediaManifest(root),
      images: readImages(root),
      // the other languages' paths: the redirect list knows them (save-flow.js ui.otherPaths)
      otherPaths: otherLanguagePaths(root),
      r2: !r2Config(env).missing,
    }),
    save: (files) => save(root, files, onWrite),
    status: () => status(root),
    publish: (message) => publish(root, message),
  };
}
