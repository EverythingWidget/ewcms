import fs from 'node:fs';
import path from 'node:path';
import {
  FOLDERS,
  LANG_FILES,
  TEMPLATES,
  ROOT_FILES,
  contentFromFiles,
  isContentFile,
  isRootFile,
  langFileName,
  templateIdOf,
} from '../render/content/files.js';
import { assertContent, parseContent } from '../render/check/validate.js';
import { setContentDir } from '../render/content/files.js';
import { pathsOf } from '../render/content/redirects.js';
import { getRoutes } from '../render/content/routes.js';
import { contentDirOf, loadSiteConfig, prefixOf } from './site-config.mjs';
import { filesCatalog } from './files.mjs';
import { listDir } from './list-dir.mjs';

const read = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;

export function readContentFile(root, file, { check = true, lang } = {}) {
  const data = parseContent(fs.readFileSync(contentFilePath(root, file, lang), 'utf8'), file);
  if (check) assertContent(file, data);
  return data;
}

export function contentFilePath(root, file, lang) {
  const site = loadSiteConfig(root);
  return isRootFile(file) || templateIdOf(file)
    ? path.join(site.contentRootDir, file)
    : path.join(contentDirOf(root, lang), langFileName(file));
}

export function assertNoSettingsFolder(root) {
  const site = loadSiteConfig(root);
  const old = path.join(site.contentDir, 'settings');
  if (fs.existsSync(old))
    throw new Error(
      `${site.contentRel}/settings/ is no longer read: its files go to ${site.contentRootRel}/ ` +
        `(${ROOT_FILES.join(', ')}; nav.json is now header.json)`,
    );
}

export const templateFiles = (root) =>
  walkJson(loadSiteConfig(root).templatesDir)
    .map((n) => `${TEMPLATES}/${n}`)
    .filter((f) => templateIdOf(f));

const DEV_IGNORED_SUFFIX = '.tmp';

export function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}${DEV_IGNORED_SUFFIX}`;
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

export function walkJson(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of listDir(dir)) {
    if (entry.isDirectory())
      out.push(...walkJson(path.join(dir, entry.name)).map((f) => `${entry.name}/${f}`));
    else if (entry.isFile() && entry.name.endsWith('.json')) out.push(entry.name);
  }
  return out.sort();
}

export function readContentDir(root, lang) {
  const dir = contentDirOf(root, lang);
  assertNoSettingsFolder(root);
  const files = {};
  for (const folder of FOLDERS) {
    for (const name of walkJson(path.join(dir, folder))) {
      const file = `${folder}/${name}`;
      if (isContentFile(file)) files[file] = readContentFile(root, file, { lang });
    }
  }
  for (const file of LANG_FILES)
    if (fs.existsSync(path.join(dir, langFileName(file))))
      files[file] = readContentFile(root, file, { lang });
  for (const file of ROOT_FILES)
    if (fs.existsSync(contentFilePath(root, file))) files[file] = readContentFile(root, file);
  for (const file of templateFiles(root)) files[file] = readContentFile(root, file);
  return files;
}

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|tiff?|svg)$/i;

function mediaFiles(dir, base = '') {
  if (!fs.existsSync(dir)) return [];
  return listDir(dir).flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return mediaFiles(path.join(dir, e.name), rel);
    return e.isFile() && IMAGE_EXT.test(e.name) ? [rel] : [];
  });
}

export function mediaOnDisk(root) {
  const site = loadSiteConfig(root);
  const manifest = read(site.manifest, {});
  if (!fs.existsSync(site.mediaDir)) return manifest;
  const out = {};
  for (const rel of mediaFiles(site.mediaDir)) out[rel] = manifest[rel] || { srcset: [] };
  return out;
}

export function loadContent(root, drafts = {}, lang) {
  const site = loadSiteConfig(root);
  const [defaultLang] = site.languages;
  lang ||= defaultLang;
  const content = languageContent(root, lang, drafts);
  if (site.languages.length > 1) {
    const otherPaths = site.languages
      .filter((l) => l !== lang)
      .flatMap((l) => [...pathsOf(languageContent(root, l, {}))]);
    content.otherPaths = otherPaths;
    if (lang !== defaultLang)
      content.defaultPaths = defaultPathsOf(getRoutes(languageContent(root, defaultLang, {})));
  }
  setContentDir(posixRel(root, contentDirOf(root, lang)));
  return content;
}

function defaultPathsOf(routes) {
  const pages = {};
  const items = {};
  for (const r of routes) {
    if (r.pid && !r.template && !(r.pid in pages)) pages[r.pid] = r.redirect || r.path;
    if (!r.template || !r.source) continue;
    const bySource = (items[r.source] ||= {});
    for (const id of [r.album?.id, ...(r.members || [])])
      if (typeof id === 'string' && !(id in bySource)) bySource[id] = r.path;
  }
  return { pages, items };
}

export function otherPageIds(root, lang) {
  const languages = loadSiteConfig(root).languages;
  const current = lang || languages[0];
  return new Set(
    languages
      .filter((l) => l !== current)
      .flatMap((l) =>
        walkJson(path.join(contentDirOf(root, l), 'pages')).map((n) => n.replace(/\.json$/, '')),
      ),
  );
}

export function otherLanguagePaths(root, lang) {
  const site = loadSiteConfig(root);
  if (site.languages.length < 2) return [];
  const current = lang || site.languages[0];
  try {
    return site.languages
      .filter((l) => l !== current)
      .flatMap((l) => [...pathsOf(languageContent(root, l, {}))]);
  } catch {
    return [];
  }
}

export function languageRoutes(root) {
  const { languages } = loadSiteConfig(root);
  const out = Object.fromEntries(
    languages.map((l) => [l, getRoutes(languageContent(root, l, {}))]),
  );
  setContentDir(posixRel(root, contentDirOf(root, languages[0])));
  return out;
}

const posixRel = (root, p) => path.relative(root, p).split(path.sep).join('/');

function languageContent(root, lang, drafts) {
  const site = loadSiteConfig(root);
  setContentDir(posixRel(root, contentDirOf(root, lang)));
  const prefix = prefixOf(root, lang);
  const content = contentFromFiles({ ...readContentDir(root, lang), ...drafts });
  if (prefix && content.site) content.site = { ...content.site, lang };
  return {
    ...content,
    languages: site.languages,
    ...(prefix && { prefix }),
    media: read(site.manifest, {}),
    files: filesCatalog(root),
    fonts: site.themeMeta?.fonts,
  };
}
