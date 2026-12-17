/**
 * The ewcms command (bin/ewcms.mjs), one function per command; each takes the site's root.
 * Plain Node and Vite's JavaScript API: no shell, the same in PowerShell, cmd, WSL and macOS.
 *
 *   dev            image sizes, then the dev server (pages, the editor at ?edit, /sandbox/); in a
 *                  folder with no site yet, first the default site (scaffold.mjs: only what is missing)
 *   build          image sizes, then the static build (outDir, dist/)
 *   preview        serve the build
 *   check          content (every file, sources, bindings, motion), then lint (the theme's SCSS,
 *                  the site's own JS) when ESLint / Stylelint are installed; --links: the build's links
 *   images         media/ → public/media sizes + .generated/media.json
 *   publish-media  upload media/ images to Cloudflare R2 (.env.local R2_* keys), like the editor
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ENGINE, enginePath, posixPath, ENGINE_VERSION } from './engine.mjs';
import { loadSiteConfig, CONFIG_FILE, DEFAULT_SITE_THEME, THEME_META } from './site-config.mjs';
import { typeFontWarnings } from '../render/layout/type.js';
import { contrastWarnings, usedRoleColors } from '../render/colors.js';
import { buildImages } from './images.mjs';
import { checkLinks } from './check-links.mjs';
import { registerSiteWidgets } from './site-widgets.mjs';
import { isSiteFolder, scaffoldSite, enginePin, installSite } from './scaffold.mjs';
import {
  assertNoSettingsFolder,
  walkJson,
  loadContent,
  mediaOnDisk,
  languageRoutes,
  otherPageIds,
  readContentDir,
} from './content.mjs';
import { listDir } from './list-dir.mjs';

const VITE_CONFIGS = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts'];

/** Vite's inline config for the site: its own vite.config.* if it has one, else the preset. */
async function viteConfig(root, extra = {}) {
  const own = VITE_CONFIGS.map((f) => path.join(root, f)).find((f) => fs.existsSync(f));
  if (own) return { configFile: own, root, ...extra };
  const { siteConfig } = await import('../../vite.js');
  return { configFile: false, ...siteConfig({ root }), ...extra };
}

const images = async (root, opts) => {
  if (opts.images === false) return;
  await buildImages(root);
};

function warnLang(root) {
  // site.json lang without its language folder: content/en/ (site-config.mjs langContentDir)
  const lang = loadSiteConfig(root).langWarning;
  if (lang) console.warn(`! ${lang}`);
}

/** The first port from `start` up that nothing listens on (localhost, IPv4 and IPv6). */
async function freePort(start) {
  const net = await import('node:net');
  // Listen, don't connect: connecting to an unbound loopback port can hang in SYN-SENT for
  // ~132 s on WSL2 mirrored networking (#200). A port we can listen on is free.
  // Not on Windows: there, binding 127.0.0.1 or ::1 succeeds while 0.0.0.0 or :: listens, so a
  // listen probe misses wildcard listeners (#131). Windows keeps connecting, which is fast there.
  const connectBusy = (port, host) =>
    new Promise((done) => {
      const sock = net.connect({ port, host });
      sock.once('connect', () => {
        sock.destroy();
        done(true);
      });
      sock.once('error', () => done(false));
    });
  const busy = (port, host) =>
    new Promise((done) => {
      const probe = net.createServer();
      probe.once('error', (err) => {
        // no IPv6 on this host: nothing can listen on ::1, so it is not taken there
        const noIpv6 = host === '::1' && (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT');
        done(!noIpv6);
      });
      probe.listen({ port, host, ipv6Only: true }, () => probe.close(() => done(false)));
    });
  const windows = process.platform === 'win32';
  // busy on 127.0.0.1 or on ::1: taken (a listener on a wildcard address answers on both)
  const check = windows ? connectBusy : busy;
  const taken = async (port) => (await check(port, '127.0.0.1')) || (await check(port, '::1'));
  for (let port = start; port < start + 1000; port++) if (!(await taken(port))) return port;
  throw new Error(`no free port from ${start} to ${start + 999}`);
}

/** An explicit --port N that something listens on stops the command, naming N (#131). */
async function assertPortFree(port) {
  if ((await freePort(port)) !== port) throw new Error(`port ${port} is in use: choose another --port`);
}

/** What the editor's first open asks for first: its entry module and its root component. */
const EDITOR_WARMUP = ['src/editor/main.js', 'src/editor/svelte/shell/App.svelte'];

export async function dev(root, opts = {}) {
  // the first run in a folder with no site: the default site (the editor asks for the name, language, look)
  if (!isSiteFolder(root)) {
    const pin = enginePin();
    if (!pin.exact)
      console.warn(`! the running ewcms's commit is unknown: package.json pins #${pin.ref}`);
    const made = scaffoldSite(root, { pin });
    console.log(
      `New site in ${root}: ${made.length} default-site file(s) (${CONFIG_FILE}, content/, theme/, public/, functions/), ewcms #${pin.ref}`,
    );
    // its packages, once: only the run that made package.json (later runs find a site)
    if (made.includes('package.json')) installSite(root);
  }
  warnLang(root);
  await images(root, opts);
  // no --port: the first port from 5173 free on both 127.0.0.1 and ::1, so two sites never share
  // 5173 on different addresses (#130); auto: from 5300; --port N stays strict
  const port = opts.port === 'auto' ? await freePort(5300) : (opts.port ?? (await freePort(5173)));
  if (opts.port && opts.port !== 'auto') await assertPortFree(port);
  const { createServer } = await import('vite');
  const server = await createServer(
    await viteConfig(root, {
      server: {
        ...(port && { port, strictPort: true }),
        host: opts.host,
        // the editor compiles at start, not at the first open (about 1.5 s off a cold first open)
        warmup: { clientFiles: EDITOR_WARMUP.map((f) => enginePath(f)) },
      },
    }),
  );
  await server.listen();
  server.printUrls();
  const url = server.resolvedUrls?.local?.[0];
  if (url)
    console.log(`  Editor:  ${new URL('?edit', url)}  ·  ewcms ${ENGINE_VERSION} (${ENGINE})\n`);
  server.bindCLIShortcuts?.({ print: true });
  return server;
}

export async function build(root, opts = {}) {
  warnLang(root);
  await images(root, opts);
  const { build: viteBuild } = await import('vite');
  await viteBuild(await viteConfig(root));
}

export async function preview(root, opts = {}) {
  const { preview: vitePreview } = await import('vite');
  if (opts.port && opts.port !== 'auto') await assertPortFree(Number(opts.port));
  const server = await vitePreview(
    await viteConfig(root, { preview: { port: opts.port || 4173, strictPort: !!opts.port } }),
  );
  server.printUrls();
}

/**
 * The site's content checked like the build does: a list of problems ([] = fine). `warnings`
 * collects what isn't a problem (e.g. an unknown widget type); `notes` what the check says
 * beside the problems without counting it (the stage 1 of 2 note).
 */
export async function checkContentOf(root, { warnings = [], notes = [] } = {}) {
  const site = loadSiteConfig(root);
  const problems = [];
  // the render module as Node loads it (the registry its checks use) + the site's widgets
  const { registerWidgets } = await import(pathToFileURL(enginePath('src/widgets/index.js')).href);
  await registerSiteWidgets(root, { register: registerWidgets });
  const { setContentDir, ROOT_FILES, langFileKey } = await import(
    pathToFileURL(enginePath('src/render/files.js')).href
  );
  const {
    parseContent,
    checkContent,
    contentWarnings,
    checkOnlyProblems,
    syncedRefProblems,
    idClashes,
    routeChecks,
    menuLabelProblems,
    labelIdProblems,
    listedFolderProblems,
    languageFolderWarnings,
  } = await import(
    pathToFileURL(enginePath('src/render/validate.js')).href
  );
  setContentDir(site.contentRel);
  try {
    assertNoSettingsFolder(root);
  } catch (err) {
    return [err.message];
  }
  // the shared files at the content root (content/site.json, header.json, ...)
  let listedLanguages = null;
  for (const file of ROOT_FILES) {
    const abs = path.join(site.contentRootDir, file);
    if (!fs.existsSync(abs)) continue;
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
  // every language folder, the same file checks (the folder in use, then each listed one)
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
  // the site-wide item templates (content/templates/tpl-*.json)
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
    // not a problem: the check shows it as a note and doesn't count it (#157)
    notes.push(
      'Stage 1 of 2: checks across files (routes, sources, links, properties, animations) run once these are fixed: run the check again then.',
    );
    return problems;
  }
  const files = readContentDir(root);
  problems.push(...syncedRefProblems(files), ...idClashes(files));
  // a route to a page another language folder holds is that language's page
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
          Object.entries(all).filter(([k]) => !ROOT_FILES.includes(k) && !k.startsWith('templates/')),
        ),
      });
    }
    setContentDir(site.contentRel);
    warnings.push(...languageFolderWarnings(langs, files['routes.json']));
  }
  if (problems.length) return problems;
  const render = await import(pathToFileURL(enginePath('src/render/render.js')).href);
  const { checkSources } = await import(pathToFileURL(enginePath('src/render/schemas.js')).href);
  let content;
  try {
    content = loadContent(root);
  } catch (err) {
    return [err.message];
  }
  // images as they are in media/ on disk now, not the generated list (#153)
  content = { ...content, media: mediaOnDisk(root) };
  problems.push(...checkSources(content));
  const bindings = render.bindingChecks(content);
  problems.push(...bindings.filter((p) => p.level === 'error').map((p) => p.message));
  warnings.push(...bindings.filter((p) => p.level !== 'error').map((p) => p.message));
  problems.push(...render.motionChecks(content));
  // what only the render finds: dead links, missing images and templates, redirects to nowhere
  problems.push(...render.referenceChecks(content));
  // every language's URLs together: two at one path, or one that starts with a language code
  if (site.languages.length > 1) {
    const all = Object.values(languageRoutes(root)).flat();
    problems.push(
      ...render.samePathProblems(all),
      ...render.languagePathProblems(all, site.languages),
    );
  }
  return problems;
}

/** A package the engine can load (ESLint, Stylelint: dev tools), or null when not installed. */
async function optional(name) {
  try {
    const file = createRequire(enginePath('package.json')).resolve(name);
    return await import(pathToFileURL(file).href);
  } catch {
    return null;
  }
}

/** Folders that hold no code of the site's own (content, built or installed files). */
const NOT_CODE = new Set([
  'content',
  'public',
  'dist',
  'node_modules',
  'media',
  '.generated',
  '.git',
  '.wrangler',
  '.cache',
]);

/** A folder's files (relative, posix) whose name matches `re`, skipping NOT_CODE folders. */
function filesIn(root, dir, re, out = []) {
  if (!dir || !fs.existsSync(dir)) return out;
  for (const e of listDir(dir)) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!NOT_CODE.has(e.name)) filesIn(root, p, re, out);
    } else if (re.test(e.name)) out.push(posixPath(path.relative(root, p)));
  }
  return out;
}

/**
 * The site's own code a missing linter would leave unchecked: { js, scss } (relative paths).
 * js: .js / .mjs outside content, public, dist, node_modules, .generated and the like, and
 * not ewcms.config.mjs (settings) or functions/ (the small server functions ewcms scaffolds):
 * those alone are no reason to warn. scss: the theme's and the site's widgets' (what Stylelint
 * lints). ESLint, when installed, still lints them all.
 */
export function siteCode(root, site = loadSiteConfig(root)) {
  const js = filesIn(root, root, /\.(m?js)$/).filter(
    (f) => f !== 'ewcms.config.mjs' && !f.startsWith('functions/'),
  );
  const dirs = [
    site.themeDir,
    ...(site.config?.widgets || []).map((w) => path.resolve(root, w)),
  ].filter((d) => d && !path.resolve(d).startsWith(ENGINE));
  const scss = [...new Set(dirs.flatMap((d) => filesIn(root, d, /\.scss$/)))];
  return { js, scss };
}

/**
 * The site's own code and styles linted with the engine's rules: problems as text lines. A
 * missing linter warns only when the site has files of its kind (siteCode); else it is skipped
 * quietly.
 */
export async function lintSite(root, log = console) {
  const site = loadSiteConfig(root);
  const out = [];
  const code = siteCode(root, site);
  const eslintPkg = await optional('eslint');
  if (!eslintPkg) {
    if (code.js.length)
      log.warn(
        `[check] ESLint is not installed: the site's JS is not linted (${code.js.length} file${code.js.length === 1 ? '' : 's'})`,
      );
  } else {
    const { default: js } = await optional('@eslint/js');
    const { default: globals } = await optional('globals');
    const eslint = new eslintPkg.ESLint({
      cwd: root,
      overrideConfigFile: true,
      overrideConfig: [
        { ignores: ['dist/', '.generated/', 'media/', 'node_modules/', 'public/'] },
        js.configs.recommended,
        {
          rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }] },
          languageOptions: { globals: globals.node },
        },
        { files: ['functions/**/*.js'], languageOptions: { globals: globals.serviceworker } },
        { files: ['**/widgets/*/client.js'], languageOptions: { globals: globals.browser } },
      ],
      errorOnUnmatchedPattern: false,
    });
    const results = await eslint.lintFiles(['**/*.{js,mjs}']);
    for (const r of results)
      for (const m of r.messages)
        out.push(
          `${posixPath(path.relative(root, r.filePath))}:${m.line}:${m.column} ${m.message} (${m.ruleId})`,
        );
  }
  const stylelint = await optional('stylelint');
  if (!stylelint) {
    if (code.scss.length)
      log.warn(
        `[check] Stylelint is not installed: the theme's SCSS is not linted (${code.scss.length} file${code.scss.length === 1 ? '' : 's'}); --no-lint skips linting`,
      );
  } else {
    const { default: config } = await import(
      pathToFileURL(enginePath('stylelint.config.mjs')).href
    );
    const dirs = [site.themeDir, ...site.config.widgets.map((w) => path.resolve(root, w))];
    const files = dirs
      .filter((d) => d && fs.existsSync(d) && !d.startsWith(ENGINE))
      .map((d) => `${posixPath(d)}/**/*.scss`);
    if (files.length) {
      const res = await stylelint.default.lint({
        files,
        config: { ...config, ignoreFiles: [] },
        configBasedir: ENGINE,
      });
      for (const r of res.results)
        for (const w of r.warnings)
          out.push(`${posixPath(path.relative(root, r.source))}:${w.line}:${w.column} ${w.text}`);
    }
  }
  return out;
}

/** The default site's tokens.scss up to its `// @optional` line: the tokens a theme must set. */
export const requiredPart = (scss) => scss.split(/^\s*\/\/ @optional\b/m)[0];

/** The custom properties a stylesheet sets (`--name:`), in order, once each. */
const tokensSet = (scss) => [...new Set(scss.match(/(?<![\w-])--[\w-]+(?=\s*:)/g) || [])];

/**
 * A warning for a site whose theme misses tokens of the look (ewcms default-site/theme/tokens.scss):
 * the engine has no theme of its own, so the chrome and widgets would read them unset. The
 * site's tokens.scss and overrides.scss count. The type scale (--type-*) on its own line: the
 * engine has defaults for it, and what content/theme.json "typography" sets counts. '' when
 * there is nothing to say.
 * Not a failure.
 */
export function themeWarning(site) {
  const read = (f) =>
    site.themeDir && fs.existsSync(path.join(site.themeDir, f))
      ? fs.readFileSync(path.join(site.themeDir, f), 'utf8')
      : '';
  const own = new Set([
    ...tokensSet(read('tokens.scss') + read('overrides.scss')),
    ...siteTypeTokens(site),
  ]);
  const defaultSite = fs.readFileSync(path.join(DEFAULT_SITE_THEME, 'tokens.scss'), 'utf8');
  // (the default site's @optional tokens have the engine's defaults: not asked for)
  const missing = tokensSet(requiredPart(defaultSite)).filter((t) => !own.has(t));
  const look = missing.filter((t) => !t.startsWith('--type-'));
  const type = missing.filter((t) => t.startsWith('--type-'));
  const rel =
    posixPath(path.relative(site.root, path.resolve(site.root, site.config.themeDir))) || '.';
  const out = [];
  // typography fonts: the theme lists the families Theme › Typography can pick
  const metaFile = site.themeDir && path.join(site.themeDir, THEME_META);
  const listed = site.themeMeta?.fonts;
  if (metaFile && fs.existsSync(metaFile) && listed === undefined)
    out.push(
      `[check] ${rel}/meta.json should list "fonts" (the families Theme › Typography can pick: ` +
        `[{ "family", "fallback"? }]).`,
    );
  else if (listed !== undefined && !Array.isArray(listed))
    out.push(
      `[check] ${rel}/meta.json "fonts" must be a list of { family, fallback? }.`,
    );
  else if (Array.isArray(listed))
    listed.forEach((item, i) => {
      if (!item || typeof item !== 'object' || typeof item.family !== 'string' || !item.family.trim())
        out.push(`[check] ${rel}/meta.json fonts[${i}] needs a "family" string.`);
      if (!item || typeof item !== 'object') return;
      // family and fallback are written into the page's <style>: no CSS or element break-out
      for (const key of ['family', 'fallback'])
        if (typeof item[key] === 'string' && /[<{};]/.test(item[key]))
          out.push(
            `[check] ${rel}/meta.json fonts[${i}] "${key}" must not contain <, {, } or ;, not ${JSON.stringify(item[key])}.`,
          );
    });
  try {
    const theme = JSON.parse(fs.readFileSync(path.join(site.contentRootDir || '', 'theme.json'), 'utf8'));
    const rootRel = posixPath(path.relative(site.root, site.contentRootDir || '')) || '.';
    for (const w of typeFontWarnings(theme.typography, listed))
      out.push(`[check] ${rootRel}/theme.json ${w}`);
    // colors: text against its nearest real background (src/render/colors.js)
    // only the role-colour sets the site, header, footer or a section uses (#157)
    const contentFiles = [];
    for (const rel of walkJson(site.contentRootDir || '')) {
      if (rel === 'theme.json') continue;
      try {
        contentFiles.push(JSON.parse(fs.readFileSync(path.join(site.contentRootDir, rel), 'utf8')));
      } catch {
        // not JSON: the content check names the file
      }
    }
    for (const w of contrastWarnings(theme, usedRoleColors(theme, contentFiles)))
      out.push(`[check] ${rootRel}/theme.json ${w}`);
  } catch {
    // no content/theme.json, or it isn't JSON: checkContent names the file
  }
  if (look.length)
    out.push(
      `[check] ${rel}/tokens.scss misses ${look.length} token(s) of the look (${look.join(', ')}): ` +
        `ewcms has no default theme, so its chrome and widgets read them unset. Copy them from ` +
        `ewcms default-site/theme/tokens.scss (and fonts.scss, meta.json) into your site's theme/.`,
    );
  // the type scale has the engine's defaults (src/client/styles/_tokens.scss): a site sees it, not unset
  if (type.length)
    out.push(
      `[check] ${rel}/tokens.scss doesn't set ${type.length} token(s) of the type scale ` +
        `(${type.join(', ')}): the engine's defaults apply. Copy them from ewcms ` +
        `default-site/theme/tokens.scss (with those defaults) and set the sizes there, or per site ` +
        `in content/theme.json "typography"`,
    );
  return out.join('\n');
}

/** The type scale tokens a site's content/theme.json "typography" sets (--type-<style>-min, -max, -lh). */
function siteTypeTokens(site) {
  const file = path.join(site.contentRootDir || '', 'theme.json');
  let type;
  try {
    type = JSON.parse(fs.readFileSync(file, 'utf8')).typography;
  } catch {
    return [];
  }
  const suffix = { min: 'min', max: 'max', line: 'lh' };
  return Object.entries(type && typeof type === 'object' ? type : {}).flatMap(([k, s]) =>
    Object.keys(suffix)
      .filter((key) => s && typeof s === 'object' && s[key] !== undefined)
      .map((key) => `--type-${k}-${suffix[key]}`),
  );
}

export async function check(root, opts = {}) {
  warnLang(root);
  let failed = false;
  const report = (what, problems) => {
    if (problems.length) {
      failed = true;
      console.error(`✗ ${what}: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    } else console.log(`✓ ${what}`);
  };
  const warnings = [];
  const notes = [];
  report('content', await checkContentOf(root, { warnings, notes }));
  for (const w of warnings) console.warn(`! ${w}`);
  for (const n of notes) console.warn(`note: ${n}`);
  const warning = themeWarning(loadSiteConfig(root));
  if (warning) console.warn(warning);
  if (opts.lint !== false) report('lint', await lintSite(root));
  if (opts.links) {
    const { count, pages, broken } = checkLinks(loadSiteConfig(root).outDir);
    report(`links (${count} internal links in ${pages} pages)`, broken);
  }
  return !failed;
}

export async function publishMedia(root) {
  const { loadEnv } = await import('vite');
  const { r2Config, uploadImage, NOT_CONFIGURED } = await import('./r2.mjs');
  const { IMAGES } = await import(pathToFileURL(enginePath('src/render/files.js')).href);
  const env = loadEnv('production', root, 'R2_');
  if (r2Config(env).missing) throw new Error(NOT_CONFIGURED);
  const site = loadSiteConfig(root);
  const imagesFile = path.join(site.contentRootDir, IMAGES);
  const TYPES = {
    jpg: 'jpeg',
    jpeg: 'jpeg',
    png: 'png',
    webp: 'webp',
    avif: 'avif',
    tif: 'tiff',
    tiff: 'tiff',
  };
  const walk = (dir) =>
    fs.existsSync(dir)
      ? listDir(dir).flatMap((e) => {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) return walk(p);
          return TYPES[path.extname(e.name).slice(1).toLowerCase()] ? [p] : [];
        })
      : [];
  let sent = 0;
  let failed = 0;
  for (const file of walk(site.mediaDir)) {
    const rel = posixPath(path.relative(root, file));
    const type = `image/${TYPES[path.extname(file).slice(1).toLowerCase()]}`;
    const r = await uploadImage(
      env,
      { name: path.basename(file), type, body: fs.readFileSync(file) },
      { imagesFile },
    );
    if (r.status !== 200) {
      failed++;
      console.error(`✗ ${rel}: ${r.body.error}`);
    } else {
      if (!r.body.existing) sent++;
      console.log(`${r.body.existing ? '=' : '+'} ${rel} → ${r.body.key}`);
    }
  }
  console.log(
    `[publish-media] ${sent} new image(s) in R2, ${failed} failed; their sizes: ${posixPath(path.relative(root, imagesFile))}`,
  );
  if (failed) throw new Error(`${failed} image(s) not uploaded`);
}
