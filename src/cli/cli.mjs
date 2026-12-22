import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ENGINE, enginePath, posixPath, ENGINE_VERSION } from './engine.mjs';
import { loadSiteConfig, CONFIG_FILE, DEFAULT_SITE_THEME, THEME_META } from './site-config.mjs';
import { typeFontWarnings } from '../render/layout/type.js';
import { contrastWarnings, usedRoleColors } from '../render/theme/colors.js';
import { buildImages } from './images.mjs';
import { checkLinks } from './check-links.mjs';
import { registerSiteWidgets } from './site-widgets.mjs';
import { ANIMATIONS } from '../render/content/files.js';
import { isSiteFolder, scaffoldSite, ensureAnimationsFile, enginePin, installSite } from './scaffold.mjs';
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

async function viteConfig(root, extra = {}) {
  const cacheDir = process.env.EWCMS_VITE_CACHE_DIR;
  const cache = cacheDir ? { cacheDir } : {};
  const own = VITE_CONFIGS.map((f) => path.join(root, f)).find((f) => fs.existsSync(f));
  if (own) return { configFile: own, root, ...cache, ...extra };
  const { siteConfig } = await import('../../vite.js');
  return { configFile: false, ...siteConfig({ root }), ...cache, ...extra };
}

const images = async (root, opts) => {
  if (opts.images === false) return;
  await buildImages(root);
};

function warnLang(root) {
  const lang = loadSiteConfig(root).langWarning;
  if (lang) console.warn(`! ${lang}`);
}

async function freePort(start) {
  const net = await import('node:net');
  // listen, don't connect: an unbound loopback connect can sit in SYN-SENT for ~132s on WSL2 mirrored networking
  // on Windows, binding 127.0.0.1 or ::1 succeeds while 0.0.0.0 or :: listens, so a listen probe misses wildcard listeners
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
        const noIpv6 =
          host === '::1' && (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT');
        done(!noIpv6);
      });
      probe.listen({ port, host, ipv6Only: true }, () => probe.close(() => done(false)));
    });
  const windows = process.platform === 'win32';
  const check = windows ? connectBusy : busy;
  const taken = async (port) => (await check(port, '127.0.0.1')) || (await check(port, '::1'));
  for (let port = start; port < start + 1000; port++) if (!(await taken(port))) return port;
  throw new Error(`no free port from ${start} to ${start + 999}`);
}

async function assertPortFree(port) {
  if ((await freePort(port)) !== port)
    throw new Error(`port ${port} is in use: choose another --port`);
}

const EDITOR_WARMUP = ['src/editor/main.js', 'src/editor/svelte/shell/App.svelte'];

async function askYesNo(question) {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } catch {
    return '';
  } finally {
    rl.close();
  }
}

export async function mayScaffold(root, opts) {
  if (opts.yes) return true;
  const interactive = opts.interactive ?? Boolean(process.stdin.isTTY && process.stdout.isTTY);
  if (!interactive)
    throw new Error('no ewcms site in ' + root + ': run inside a site folder, or pass --yes to create a new site here');
  const answer = await (opts.ask ?? askYesNo)('No ewcms site in ' + root + '. Create a new site here? [y/N] ');
  return /^(y|yes)$/i.test(String(answer ?? '').trim());
}

export async function dev(root, opts = {}) {
  if (!isSiteFolder(root)) {
    if (!(await mayScaffold(root, opts))) {
      console.log('No site created.');
      return null;
    }
    const pin = enginePin();
    if (!pin.exact)
      console.warn(`! the running ewcms's commit is unknown: package.json pins #${pin.ref}`);
    const made = scaffoldSite(root, { pin });
    console.log(
      `New site in ${root}: ${made.length} default-site file(s) (${CONFIG_FILE}, content/, theme/, public/, functions/), ewcms #${pin.ref}`,
    );
    if (made.includes('package.json')) installSite(root);
  }
  ensureAnimationsFile(root);
  warnLang(root);
  if (opts.preview) process.env.EWCMS_PREVIEW = '1';
  await images(root, opts);
  const port = opts.port === 'auto' ? await freePort(5300) : (opts.port ?? (await freePort(5173)));
  if (opts.port && opts.port !== 'auto') await assertPortFree(port);
  const { createServer } = await import('vite');
  const server = await createServer(
    await viteConfig(root, {
      server: {
        ...(port && { port, strictPort: true }),
        host: opts.host,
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

function missingAnimationsMessage(site) {
  const rel = site.contentRootRel === '.' ? ANIMATIONS : `${site.contentRootRel}/${ANIMATIONS}`;
  return `${rel} is missing: copy it from ewcms default-site/content/animations.json`;
}

function assertAnimationsFile(root) {
  const site = loadSiteConfig(root);
  if (!fs.existsSync(path.join(site.contentRootDir, ANIMATIONS)))
    throw new Error(missingAnimationsMessage(site));
}

export async function build(root, opts = {}) {
  assertAnimationsFile(root);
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
  problems.push(...syncedRefProblems(files), ...idClashes(files));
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
  problems.push(...checkSources(content));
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

async function optional(name) {
  try {
    const file = createRequire(enginePath('package.json')).resolve(name);
    return await import(pathToFileURL(file).href);
  } catch {
    return null;
  }
}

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

export const requiredPart = (scss) => scss.split(/^\s*\/\/ @optional\b/m)[0];

const tokensSet = (scss) => [...new Set(scss.match(/(?<![\w-])--[\w-]+(?=\s*:)/g) || [])];

const readJsonOrNull = (file) => {
  try {
    return { value: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    return null;
  }
};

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
  const missing = tokensSet(requiredPart(defaultSite)).filter((t) => !own.has(t));
  const look = missing.filter((t) => !t.startsWith('--type-'));
  const type = missing.filter((t) => t.startsWith('--type-'));
  const rel =
    posixPath(path.relative(site.root, path.resolve(site.root, site.config.themeDir))) || '.';
  const out = [];
  const metaFile = site.themeDir && path.join(site.themeDir, THEME_META);
  const listed = site.themeMeta?.fonts;
  if (metaFile && fs.existsSync(metaFile) && listed === undefined)
    out.push(
      `[check] ${rel}/meta.json should list "fonts" (the families Theme › Typography can pick: ` +
        `[{ "family", "fallback"? }]).`,
    );
  else if (listed !== undefined && !Array.isArray(listed))
    out.push(`[check] ${rel}/meta.json "fonts" must be a list of { family, fallback? }.`);
  else if (Array.isArray(listed))
    listed.forEach((item, i) => {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof item.family !== 'string' ||
        !item.family.trim()
      )
        out.push(`[check] ${rel}/meta.json fonts[${i}] needs a "family" string.`);
      if (!item || typeof item !== 'object') return;
      // family and fallback are interpolated into a style element, so < { } ; would break out
      for (const key of ['family', 'fallback'])
        if (typeof item[key] === 'string' && /[<{};]/.test(item[key]))
          out.push(
            `[check] ${rel}/meta.json fonts[${i}] "${key}" must not contain <, {, } or ;, not ${JSON.stringify(item[key])}.`,
          );
    });
  try {
    const theme = JSON.parse(
      fs.readFileSync(path.join(site.contentRootDir || '', 'theme.json'), 'utf8'),
    );
    const rootRel = posixPath(path.relative(site.root, site.contentRootDir || '')) || '.';
    for (const w of typeFontWarnings(theme.typography, listed))
      out.push(`[check] ${rootRel}/theme.json ${w}`);
    const contentFiles = [];
    for (const rel of walkJson(site.contentRootDir || '')) {
      if (rel === 'theme.json') continue;
      const parsed = readJsonOrNull(path.join(site.contentRootDir, rel));
      if (parsed) contentFiles.push(parsed.value);
    }
    for (const w of contrastWarnings(theme, usedRoleColors(theme, contentFiles)))
      out.push(`[check] ${rootRel}/theme.json ${w}`);
  } catch {
    // no content/theme.json, or it isn't JSON: the content check names the file
  }
  if (look.length)
    out.push(
      `[check] ${rel}/tokens.scss misses ${look.length} token(s) of the look (${look.join(', ')}): ` +
        `ewcms has no default theme, so its chrome and widgets read them unset. Copy them from ` +
        `ewcms default-site/theme/tokens.scss (and fonts.scss, meta.json) into your site's theme/.`,
    );
  if (type.length)
    out.push(
      `[check] ${rel}/tokens.scss doesn't set ${type.length} token(s) of the type scale ` +
        `(${type.join(', ')}): the engine's defaults apply. Copy them from ewcms ` +
        `default-site/theme/tokens.scss (with those defaults) and set the sizes there, or per site ` +
        `in content/theme.json "typography"`,
    );
  return out.join('\n');
}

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
  const { IMAGES } = await import(pathToFileURL(enginePath('src/render/content/files.js')).href);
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
