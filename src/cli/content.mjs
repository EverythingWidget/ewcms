/** Load all content files (+ the generated media manifest) into one object. Node only. */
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
} from '../render/files.js';
import { assertContent, parseContent } from '../render/validate.js';
import { setContentDir } from '../render/files.js';
import { pathsOf } from '../render/redirects.js';
import { getRoutes } from '../render/routes.js';
import { contentDirOf, loadSiteConfig, prefixOf } from './site-config.mjs';
import { listDir } from './list-dir.mjs';

const read = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;

/**
 * One content file ("site.json"), parsed and (unless check is false) checked: a
 * mistake throws an error that names the file (and the line, for broken JSON). lang: the
 * language folder it is in (left out: the default language's).
 */
export function readContentFile(root, file, { check = true, lang } = {}) {
  const data = parseContent(fs.readFileSync(contentFilePath(root, file, lang), 'utf8'), file);
  if (check) assertContent(file, data);
  return data;
}

/**
 * A content file's path on disk: under the language folder (content/en; lang: that language's,
 * left out the default one's; "lang/site.json" is its site.json), the shared files
 * ("site.json", ROOT_FILES) and the templates ("templates/tpl-….json") at the content root next
 * to it (content/site.json, content/templates/).
 */
export function contentFilePath(root, file, lang) {
  const site = loadSiteConfig(root);
  return isRootFile(file) || templateIdOf(file)
    ? path.join(site.contentRootDir, file)
    : path.join(contentDirOf(root, lang), langFileName(file));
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

/**
 * Every content file of language `lang` (left out: the default one) as { "pages/pag-boha.json":
 * data, "footer.json": data, "lang/site.json": data, "site.json": data, ... }: its folder's files
 * and the shared ones, as they are on disk.
 */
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
 * The render content of language `lang` (left out: the default one) with the editor's `drafts`
 * (the default language's files, unsaved) in. Another language's has its URL prefix, "/en"
 * (routes.js buildRoutes puts it in front of every path), and its code as site.lang. With more
 * than one language, `otherPaths`: the other languages' paths (redirects.js pathsOf: a redirect
 * to /en/over-ons/ goes to a page); another language's also `defaultPaths` (defaultPathsOf):
 * where its links to a page or item page it has no file of go (hrefs.js, helpers.js itemHref).
 */
export function loadContent(root, drafts = {}, lang) {
  const site = loadSiteConfig(root);
  const [defaultLang] = site.languages;
  lang ||= defaultLang;
  const content = languageContent(root, lang, lang === defaultLang ? drafts : {});
  if (site.languages.length > 1) {
    const otherPaths = site.languages
      .filter((l) => l !== lang)
      .flatMap((l) => [...pathsOf(languageContent(root, l, {}))]);
    content.otherPaths = otherPaths;
    // another language's links to a page or item page it doesn't have: the default language's
    if (lang !== defaultLang) content.defaultPaths = defaultPathsOf(getRoutes(languageContent(root, defaultLang, {})));
  }
  setContentDir(posixRel(root, contentDirOf(root, lang)));
  return content;
}

/**
 * The default language's URLs by what they show: { pages: { "<page id>": path }, items:
 * { "<source>": { "<item id>": path } } } (an item page's, or the page of the items it is one of).
 */
export function defaultPathsOf(routes) {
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

/**
 * The page ids the other language folders hold ("pag-enly"): a shared route to a page only
 * one of them has is fine (routeChecks `elsewhere`). Empty for a one-language site.
 */
export function otherPageIds(root) {
  const [, ...others] = loadSiteConfig(root).languages;
  return new Set(
    others.flatMap((l) =>
      walkJson(path.join(contentDirOf(root, l), 'pages')).map((n) => n.replace(/\.json$/, '')),
    ),
  );
}

/**
 * The paths of every language but the default one (the editor's redirect list knows them);
 * none for a one-language site, or while the content can't be read (the check names why).
 */
export function otherLanguagePaths(root) {
  if (loadSiteConfig(root).languages.length < 2) return [];
  try {
    return loadContent(root).otherPaths || [];
  } catch {
    return [];
  }
}

/**
 * Every language's routes ({ nl: [...], en: [...] }, the default language first), as the build
 * makes them; the message folder is the default language's again after.
 */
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
    // default language first: the router reads it (shell/layout.js #site-languages)
    languages: site.languages,
    ...(prefix && { prefix }),
    media: read(site.manifest, {}),
    // the theme's provided fonts (theme/meta.json "fonts"): themeVars expands family names
    fonts: site.themeMeta?.fonts,
  };
}
