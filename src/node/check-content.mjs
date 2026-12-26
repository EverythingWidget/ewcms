import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { enginePath, posixPath } from './engine.mjs';
import { loadSiteConfig } from './site-config.mjs';
import { registerSiteWidgets } from './site-widgets.mjs';
import { ANIMATIONS } from '../render/content/files.js';
import {
  assertNoSettingsFolder,
  walkJson,
  loadContent,
  mediaOnDisk,
  languageRoutes,
  otherPageIds,
  readContentDir,
} from './content.mjs';

export function missingAnimationsMessage(site) {
  const rel = site.contentRootRel === '.' ? ANIMATIONS : `${site.contentRootRel}/${ANIMATIONS}`;
  return `${rel} is missing: copy it from ewcms default-site/content/animations.json`;
}

export async function checkContentOf(root, { warnings = [], notes = [] } = {}) {
  const site = loadSiteConfig(root);
  const problems = [];
  const { registerWidgets } = await import(pathToFileURL(enginePath('src/widgets/index.js')).href);
  await registerSiteWidgets(root, { register: registerWidgets });
  const { setContentDir, ROOT_FILES, langFileKey } = await import(
    pathToFileURL(enginePath('src/render/content/files.js')).href
  );
  const {
    parseContent,
    checkContent,
    contentWarnings,
    checkOnlyProblems,
    syncedRefProblems,
    fromRefProblems,
    sourceSectionProblems,
    idClashes,
    routeChecks,
    menuLabelProblems,
    labelIdProblems,
    listedFolderProblems,
    languageFolderWarnings,
  } = await import(pathToFileURL(enginePath('src/render/check/validate.js')).href);
  setContentDir(site.contentRel);
  try {
    assertNoSettingsFolder(root);
  } catch (err) {
    return [err.message];
  }
  let listedLanguages = null;
  for (const file of ROOT_FILES) {
    const abs = path.join(site.contentRootDir, file);
    if (!fs.existsSync(abs)) {
      if (file === ANIMATIONS) problems.push(missingAnimationsMessage(site));
      continue;
    }
    try {
      const data = parseContent(fs.readFileSync(abs, 'utf8'), file);
      if (file === 'site.json' && Array.isArray(data.languages)) listedLanguages = data.languages;
      problems.push(...checkContent(file, data).map((p) => `${site.contentRootRel}/${file}: ${p}`));
      warnings.push(...contentWarnings().map((w) => `${site.contentRootRel}/${file}: ${w}`));
      problems.push(...checkOnlyProblems().map((p) => `${site.contentRootRel}/${file}: ${p}`));
    } catch (err) {
      problems.push(err.message);
    }
  }
  problems.push(
    ...listedFolderProblems(listedLanguages, (lang) =>
      fs.existsSync(path.join(site.contentRootDir, lang)),
    ),
  );
  const seenDir = new Set();
  const languageDirs = [];
  const addDir = (abs) => {
    if (!abs || !fs.existsSync(abs)) return;
    const rel = posixPath(path.relative(root, abs));
    if (seenDir.has(rel)) return;
    seenDir.add(rel);
    languageDirs.push({ abs, rel });
  };
  addDir(site.contentDir);
  for (const lang of site.languages) addDir(path.join(site.contentRootDir, lang));
  for (const { abs, rel } of languageDirs) {
    if (!fs.existsSync(path.join(abs, 'footer.json')))
      problems.push(`${rel}/footer.json is missing`);
    setContentDir(rel);
    for (const name of walkJson(abs)) {
      const file = langFileKey(name);
      try {
        const data = parseContent(fs.readFileSync(path.join(abs, name), 'utf8'), file);
        problems.push(...checkContent(file, data).map((p) => `${rel}/${name}: ${p}`));
        warnings.push(...contentWarnings().map((w) => `${rel}/${name}: ${w}`));
        problems.push(...checkOnlyProblems().map((p) => `${rel}/${name}: ${p}`));
      } catch (err) {
        problems.push(err.message);
      }
    }
  }
  setContentDir(site.contentRel);
  for (const name of walkJson(site.templatesDir)) {
    const file = `templates/${name}`;
    try {
      const data = parseContent(fs.readFileSync(path.join(site.templatesDir, name), 'utf8'), file);
      problems.push(...checkContent(file, data).map((p) => `${site.templatesRel}/${name}: ${p}`));
      warnings.push(...contentWarnings().map((w) => `${site.templatesRel}/${name}: ${w}`));
      problems.push(...checkOnlyProblems().map((p) => `${site.templatesRel}/${name}: ${p}`));
    } catch (err) {
      problems.push(err.message);
    }
  }
  if (problems.length) {
    notes.push(
      'Stage 1 of 2: checks across files (routes, sources, links, properties, animations) run once these are fixed: run the check again then.',
    );
    return problems;
  }
  const files = readContentDir(root);
  problems.push(...syncedRefProblems(files), ...fromRefProblems(files), ...idClashes(files));
  const routing = routeChecks(files, { complete: true, elsewhere: otherPageIds(root) });
  problems.push(...routing.problems, ...menuLabelProblems(files), ...labelIdProblems(files));
  warnings.push(...routing.warnings);
  if (site.languages.length > 1) {
    const langs = [];
    for (const lang of site.languages) {
      const abs = path.join(site.contentRootDir, lang);
      if (!fs.existsSync(abs)) continue;
      const rel = posixPath(path.relative(root, abs));
      setContentDir(rel);
      const all = lang === site.languages[0] ? files : readContentDir(root, lang);
      if (lang !== site.languages[0]) problems.push(...labelIdProblems(all));
      langs.push({
        lang,
        rel,
        files: Object.fromEntries(
          Object.entries(all).filter(
            ([k]) => !ROOT_FILES.includes(k) && !k.startsWith('templates/'),
          ),
        ),
      });
    }
    setContentDir(site.contentRel);
    warnings.push(...languageFolderWarnings(langs, files['routes.json']));
  }
  if (problems.length) return problems;
  const render = await import(pathToFileURL(enginePath('src/render/render.js')).href);
  const { checkSources } = await import(pathToFileURL(enginePath('src/render/content/schemas.js')).href);
  let content;
  try {
    content = loadContent(root);
  } catch (err) {
    return [err.message];
  }
  content = { ...content, media: mediaOnDisk(root) };
  problems.push(...checkSources(content), ...sourceSectionProblems(content));
  const bindings = render.bindingChecks(content);
  problems.push(...bindings.filter((p) => p.level === 'error').map((p) => p.message));
  warnings.push(...bindings.filter((p) => p.level !== 'error').map((p) => p.message));
  problems.push(...render.motionChecks(content));
  problems.push(...render.referenceChecks(content));
  if (site.languages.length > 1) {
    const all = Object.values(languageRoutes(root)).flat();
    problems.push(
      ...render.samePathProblems(all),
      ...render.languagePathProblems(all, site.languages),
    );
  }
  return problems;
}
