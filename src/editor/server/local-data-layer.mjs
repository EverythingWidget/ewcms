import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../node/site-config.mjs';
import {
  ANIMATIONS,
  IMAGES,
  FILES,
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
  CUSTOM_CSS,
  itemsOf,
  schemaFile,
  schemaIdOf,
  sourceFile,
  sourceIdOf,
  FOLDERS,
  VERSION,
  langFileName,
} from '../../render/content/files.js';
import { checkItems, imageChecker, schemaOf } from '../../render/content/schemas.js';
import { r2Config } from '../../node/r2.mjs';
import { filesCatalog } from '../../node/files.mjs';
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
} from '../../node/content.mjs';
import { checkContent, routeChecks, sourceSectionProblems } from '../../render/check/validate.js';
import { omitDefaults } from '../../render/theme/defaults.js';
import { customCssPath, isCustomCss, readCustomCss, writeCustomCss } from '../../node/custom-css.mjs';
import { bindingProblems } from '../../render/layout/bindings.js';
import { motionProblems } from '../../render/layout/motion.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { status, publish, MAX_FILE_BYTES } from './site-git.mjs';
import { menuIds } from '../lib/pages.js';

export { status, publish, MAX_FILE_BYTES };

export const contentDirOf = (root, lang) => {
  const site = loadSiteConfig(root);
  return !lang || lang === site.languages[0] ? site.contentDir : path.join(site.contentRootDir, lang);
};
const contentRel = (root, lang) =>
  path.relative(root, contentDirOf(root, lang)).split(path.sep).join('/');

export const diskRel = (root, file, lang) =>
  isCustomCss(file)
    ? CUSTOM_CSS
    : path.relative(root, contentFilePath(root, file, lang)).split(path.sep).join('/');

const CREATABLE = [THEME, LANG_SITE, LANG_HEADER];

export function editableFiles(root, lang) {
  assertNoSettingsFolder(root);
  const files = [];
  const dir = contentDirOf(root, lang);
  for (const folder of FOLDERS) {
    for (const name of walkJson(path.join(dir, folder))) {
      const file = `${folder}/${name}`;
      if (isContentFile(file) && file !== IMAGES && file !== FILES) files.push(file);
    }
  }
  for (const file of LANG_FILES)
    if (CREATABLE.includes(file) || fs.existsSync(path.join(dir, langFileName(file))))
      files.push(file);
  for (const file of ROOT_FILES)
    if (
      file !== IMAGES &&
      file !== FILES &&
      (CREATABLE.includes(file) || fs.existsSync(contentFilePath(root, file)))
    )
      files.push(file);
  files.push(...templateFiles(root));
  files.push(CUSTOM_CSS);
  return new Set(files);
}

export const readContentFiles = (root, lang) =>
  Object.fromEntries(
    [...editableFiles(root, lang)].map((f) => [
      f,
      isCustomCss(f)
        ? readCustomCss(root)
        : CREATABLE.includes(f) && !fs.existsSync(contentFilePath(root, f, lang))
          ? { version: VERSION }
          : readContentFile(root, f, { check: false, lang }),
    ]),
  );

export const mediaFile = (root) => loadSiteConfig(root).manifest;
export const readMediaManifest = (root) =>
  fs.existsSync(mediaFile(root)) ? JSON.parse(fs.readFileSync(mediaFile(root), 'utf8')) : {};

export const readImages = (root) =>
  fs.existsSync(contentFilePath(root, IMAGES)) ? readContentFile(root, IMAGES).images || {} : {};

function sourceProblems(root, files, disk, lang) {
  const names = Object.keys(files);
  const ids = new Set([...names.map(sourceIdOf), ...names.map(schemaIdOf)].filter(Boolean));
  const read = (file) =>
    file in files
      ? files[file]
      : file in disk
        ? disk[file]
        : fs.existsSync(contentFilePath(root, file, lang))
          ? readContentFile(root, file, { check: false, lang })
          : undefined;
  const images = read(IMAGES)?.images || {};
  const imageExists = imageChecker(readMediaManifest(root), images);
  return [...ids].flatMap((id) => {
    const list = itemsOf(read(sourceFile(id)));
    const own = read(schemaFile(id));
    const schema = schemaOf({ sources: { [id]: list }, schemas: { [id]: own } }, id);
    return checkItems(list, schema, { imageExists, own: !!own && typeof own === 'object' }).map(
      (p) => `${contentRel(root, lang)}/${sourceFile(id)}: ${p}`,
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

function routeErrors(root, files, disk, lang) {
  const names = Object.keys(files);
  if (!names.includes(ROUTES)) return [];
  return routeChecks({ ...editableOf(root, disk, lang), ...files }, { elsewhere: otherPageIds(root, lang) })
    .problems;
}

function savedContent(root, files, disk, lang) {
  const site = loadSiteConfig(root);
  setContentDir(contentRel(root, lang));
  return {
    ...contentFromFiles({ ...disk, ...files }),
    media: readMediaManifest(root),
    fonts: site.themeMeta?.fonts,
  };
}

function editableOf(root, disk, lang) {
  return Object.fromEntries(
    [...editableFiles(root, lang)].map((f) => [
      f,
      f in disk
        ? disk[f]
        : isCustomCss(f)
          ? readCustomCss(root)
          : CREATABLE.includes(f) && !fs.existsSync(contentFilePath(root, f, lang))
            ? { version: VERSION }
            : readContentFile(root, f, { check: false, lang }),
    ]),
  );
}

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

export function save(root, files, onWrite = () => {}, lang) {
  const names = Object.keys(files && typeof files === 'object' ? files : {});
  const editable = editableFiles(root, lang);
  const bad = names.filter((n) => !editable.has(n));
  if (!names.length || bad.length)
    return { status: 400, body: { error: 'Not writable: ' + (bad.join(', ') || '(nothing)') } };
  if (names.includes(CUSTOM_CSS) && typeof files[CUSTOM_CSS] !== 'string')
    return { status: 400, body: { error: 'Not saved. theme/custom.css must be text' } };
  const jsonNames = names.filter((n) => !isCustomCss(n));
  for (const n of jsonNames) files[n] = omitDefaults(n, files[n]);
  const shape = jsonNames.flatMap((n) =>
    checkContent(n, files[n]).map((p) => diskRel(root, n, lang) + ': ' + p),
  );
  let problems = shape;
  if (!shape.length) {
    const disk = readContentDir(root, lang);
    const content = savedContent(root, files, disk, lang);
    problems = [
      ...routeErrors(root, files, disk, lang),
      ...sourceProblems(root, files, disk, lang),
      ...sourceSectionProblems(content),
      ...bindingErrors(root, files, content),
      ...motionErrors(root, files, content),
    ];
  }
  if (problems.length)
    return { status: 400, body: { error: 'Not saved. ' + problems.join('; '), problems } };
  const texts = new Map(jsonNames.map((n) => [contentFilePath(root, n, lang), formatJSON(files[n])]));
  if (jsonNames.includes(HEADER))
    for (const [file, data] of otherLabelsGone(root, files[HEADER])) texts.set(file, formatJSON(data));
  const cssFile = names.includes(CUSTOM_CSS) ? customCssPath(root) : '';
  if (cssFile) {
    const css = files[CUSTOM_CSS];
    texts.set(cssFile, css.trim() ? (css.endsWith('\n') ? css : `${css}\n`) : '');
  }
  onWrite(texts);
  for (const [file, text] of texts) {
    if (file === cssFile) writeCustomCss(root, text);
    else writeFileAtomic(file, text);
  }
  return { status: 200, body: { ok: true, written: names } };
}

const LANG_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const SCAFFOLD = ['footer.json', 'header.json', 'site.json', 'strings.json'];

function listedOf(data, lang) {
  const listed = Array.isArray(data.languages) ? data.languages.map(String) : [];
  return listed.length ? listed : [lang];
}

function copyScaffold(root, lang) {
  const from = loadSiteConfig(root).languages[0];
  const src = contentDirOf(root, from);
  const dest = contentDirOf(root, lang);
  fs.mkdirSync(path.join(dest, 'pages'), { recursive: true });
  for (const name of SCAFFOLD) {
    const a = path.join(src, name);
    const b = path.join(dest, name);
    if (fs.existsSync(a) && !fs.existsSync(b)) fs.copyFileSync(a, b);
  }
  if (!fs.existsSync(path.join(dest, 'footer.json')))
    writeFileAtomic(path.join(dest, 'footer.json'), formatJSON({ version: VERSION, sections: [] }));
  for (const folder of ['sources', 'synced']) {
    const a = path.join(src, folder);
    const b = path.join(dest, folder);
    if (fs.existsSync(a) && !fs.existsSync(b)) fs.cpSync(a, b, { recursive: true });
  }
}

export function languagesOp(root, { op, lang } = {}, onWrite = () => {}) {
  const fail = (status, error) => ({ status, body: { error } });
  const code = String(lang || '').trim();
  if (!LANG_CODE.test(code)) return fail(400, `"${code}" is not a language code like "en" or "nl"`);
  const file = contentFilePath(root, 'site.json');
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fail(400, `Fix the content first: ${err.message}`);
  }
  const fallback = String(data.lang || '').trim() || 'en';
  const listed = listedOf(data, fallback);
  if (op === 'add') {
    if (listed.includes(code) && fs.existsSync(contentDirOf(root, code)))
      return fail(400, `"${code}" is a language already`);
    const languages = listed.includes(fallback) ? listed : [fallback, ...listed];
    if (!languages.includes(code)) languages.push(code);
    const next = { ...data, languages };
    const text = formatJSON(next);
    copyScaffold(root, code);
    onWrite(new Map([[file, text]]));
    writeFileAtomic(file, text);
    return { status: 200, body: { ok: true, languages, lang: code } };
  }
  if (op === 'remove') {
    if (code === fallback) return fail(400, 'The default language stays');
    if (!listed.includes(code)) return fail(400, `"${code}" is not a language of this site`);
    const languages = listed.filter((l) => l !== code);
    const next = { ...data };
    if (languages.length > 1) next.languages = languages;
    else delete next.languages;
    const text = formatJSON(next);
    onWrite(new Map([[file, text]]));
    writeFileAtomic(file, text);
    return { status: 200, body: { ok: true, languages: languages.length > 1 ? languages : [fallback] } };
  }
  return fail(400, `Unknown languages op "${op ?? ''}"`);
}

export function createLocalDataLayer(root, { env = {}, onWrite = () => {} } = {}) {
  return {
    load: (lang) => ({
      mode: 'dev',
      files: readContentFiles(root, lang),
      media: readMediaManifest(root),
      images: readImages(root),
      downloads: filesCatalog(root),
      otherPaths: otherLanguagePaths(root, lang),
      r2: !r2Config(env).missing,
    }),
    save: (files, lang) => save(root, files, onWrite, lang),
    status: () => status(root),
    publish: (message) => publish(root, message),
  };
}
