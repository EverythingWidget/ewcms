/** Load all content files (+ the generated media manifest) into one object. Node only. */
import fs from 'node:fs';
import path from 'node:path';
import {
  FOLDERS,
  LANG_FILES,
  OVERRIDE_FILES,
  ROUTES,
  SITE,
  TEMPLATES,
  ROOT_FILES,
  contentFromFiles,
  isContentFile,
  isRootFile,
  templateIdOf,
} from '../render/files.js';
import { assertContent, checkContent, parseContent } from '../render/validate.js';
import { setContentDir } from '../render/files.js';
import { isObject } from '../render/is.js';
import { contentDirOf, loadSiteConfig, prefixOf } from './site-config.mjs';
import { listDir } from './list-dir.mjs';

const read = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;

/**
 * One content file ("site.json"), parsed and (unless check is false) checked: a
 * mistake throws an error that names the file (and the line, for broken JSON). lang: the
 * language folder it is in (left out: the main language's).
 */
export function readContentFile(root, file, { check = true, lang } = {}) {
  const data = parseContent(fs.readFileSync(contentFilePath(root, file, lang), 'utf8'), file);
  if (check) assertContent(file, data);
  return data;
}

/**
 * A content file's path on disk: under the language folder (content/en; lang: another
 * language's, content/<lang>), the shared files ("site.json", ROOT_FILES) and the templates
 * ("templates/tpl-….json") at the content root next to it (content/site.json,
 * content/templates/).
 */
export function contentFilePath(root, file, lang) {
  const site = loadSiteConfig(root);
  return isRootFile(file) || templateIdOf(file)
    ? path.join(site.contentRootDir, file)
    : path.join(contentDirOf(root, lang), file);
}

/**
 * The language folder's settings/ is from before the shared files moved to the content root:
 * an error that says where they go (no migration: move them).
 */
export function assertNoSettingsFolder(root) {
  const site = loadSiteConfig(root);
  const old = path.join(site.contentDir, 'settings');
  if (fs.existsSync(old))
    throw new Error(
      `${site.contentRel}/settings/ is no longer read: its files go to ${site.contentRootRel}/ ` +
        `(${ROOT_FILES.join(', ')}; nav.json is now header.json)`,
    );
}

/** The template files on disk ("templates/tpl-ab12.json"), sorted. */
export const templateFiles = (root) =>
  walkJson(loadSiteConfig(root).templatesDir)
    .map((n) => `${TEMPLATES}/${n}`)
    .filter((f) => templateIdOf(f));

/**
 * Write a file in one step: a temporary file next to it, then a rename over it, so a crash
 * never leaves half a file. The temporary name ends in .tmp (the dev server ignores those).
 */
export function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

/**
 * JSON files under dir, recursively, as paths relative to it with "/" separators
 * ("people.json", "sub/a.json"), sorted.
 */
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

/** Language `lang`'s folder files and the shared files, as they are on disk. */
function filesOf(root, lang) {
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
    if (fs.existsSync(path.join(dir, file))) files[file] = readContentFile(root, file, { lang });
  for (const file of ROOT_FILES)
    if (fs.existsSync(contentFilePath(root, file))) files[file] = readContentFile(root, file);
  for (const file of templateFiles(root)) files[file] = readContentFile(root, file);
  return files;
}

/**
 * `files` with language `lang`'s overrides of the shared files (files.js OVERRIDE_FILES: its
 * folder's site.json, header.json, footer.json, routes.json), when site.json lists `languages`:
 * each top-level key replaces the shared file's. site.json's lang and languages stay the shared
 * ones, and another language's lang is that language (<html lang>, the built-in UI texts).
 */
function withOverrides(root, lang, files) {
  const site = loadSiteConfig(root);
  if (!site.languagesListed) return files;
  const dir = contentDirOf(root, lang);
  const out = { ...files };
  for (const file of OVERRIDE_FILES) {
    const abs = path.join(dir, file);
    if (!fs.existsSync(abs)) continue;
    const rel = path.relative(root, abs).split(path.sep).join('/');
    let own;
    try {
      own = JSON.parse(fs.readFileSync(abs, 'utf8'));
    } catch (err) {
      throw new Error(`${rel}: invalid JSON, ${err.message}`, { cause: err });
    }
    if (!isObject(own)) throw new Error(`${rel}: must be an object`);
    const merged = { ...files[file], ...own };
    const kept = file === ROUTES ? ['redirects'] : file === SITE ? ['lang', 'languages'] : [];
    for (const key of kept) {
      if (files[file]?.[key] === undefined) delete merged[key];
      else merged[key] = files[file][key];
    }
    const problems = checkContent(file, merged);
    if (problems.length) throw new Error(`${rel}: ${problems.join('; ')}`);
    out[file] = merged;
  }
  if (lang !== site.languages[0] && out[SITE]) out[SITE] = { ...out[SITE], lang };
  return out;
}

/**
 * Every content file as { "pages/pag-boha.json": data, "site.json": data, "routes.json": data, ... }.
 * Left out lang: the main language's files as they are on disk (what the editor edits). lang:
 * that language's files as the build reads them, its folder's overrides in (withOverrides).
 */
export function readContentDir(root, lang) {
  const files = filesOf(root, lang);
  return lang === undefined ? files : withOverrides(root, lang, files);
}

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|tiff?)$/i;

/** Every image file in media/, by its path inside media/ ("people/x/01.jpg"). */
function mediaFiles(dir, base = '') {
  if (!fs.existsSync(dir)) return [];
  return listDir(dir).flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return mediaFiles(path.join(dir, e.name), rel);
    return e.isFile() && IMAGE_EXT.test(e.name) ? [rel] : [];
  });
}

/**
 * The images `ewcms check` looks at (#153): the files in media/ on disk, not the generated list
 * (.generated/media.json), which is stale until `ewcms images` runs. A file on disk keeps its
 * list entry (its sizes); a new file gets a plain entry; a file gone from disk is left out.
 * No media/ folder but a list: the list is the site's own (a test fixture keeps its list in git,
 * its image files aren't there), as `ewcms images` leaves it.
 */
export function mediaOnDisk(root) {
  const site = loadSiteConfig(root);
  const manifest = read(site.manifest, {});
  if (!fs.existsSync(site.mediaDir)) return manifest;
  const out = {};
  for (const rel of mediaFiles(site.mediaDir)) out[rel] = manifest[rel] || { srcset: [] };
  return out;
}

/**
 * The render content of language `lang` (left out: the main one) with the editor's `drafts`
 * (the main language's files, unsaved) in. Another language's has its URL prefix, "/en"
 * (routes.js buildRoutes puts it in front of every path).
 */
export function loadContent(root, drafts = {}, lang) {
  const site = loadSiteConfig(root);
  lang ||= site.languages[0];
  const dir = contentDirOf(root, lang);
  setContentDir(path.relative(root, dir).split(path.sep).join('/'));
  const prefix = prefixOf(root, lang);
  return {
    ...contentFromFiles(withOverrides(root, lang, { ...filesOf(root, lang), ...drafts })),
    ...(prefix && { prefix }),
    media: read(site.manifest, {}),
    // the theme's provided fonts (theme/meta.json "fonts"): themeVars expands family names
    fonts: site.themeMeta?.fonts,
  };
}
