import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { loadEnv, searchForWorkspaceRoot } from 'vite';
import { loadContent, otherPageIds, readContentDir } from './content.mjs';
import { copySiteFiles, localFilePath, sendDownload } from '../node/files.mjs';
import { isSafeFileName } from '../render/files.js';
import { routeChecks } from '../render/check/validate.js';
import { DRAFT_PARAM, draftsFor, editorMiddleware } from '../editor/server/editor-server.mjs';
import { contactMiddleware } from '../functions/contact-dev.mjs';
import { EDITOR_HTML, wantsEditor } from '../editor/lib/editor-url.js';
import { checkSources } from '../render/content/schemas.js';
import { sourceSectionProblems } from '../render/check/validate.js';
import { FOLDERS, ROOT_FILES, setContentDir } from '../render/content/files.js';
import { THEME_LAYERS, contentDirOf, loadSiteConfig } from './site-config.mjs';
import { customCssPath, readCustomCss } from '../node/custom-css.mjs';
import { kitPhotosMiddleware } from '../editor/sandbox/kit/photos.js';
import { fontsOf } from '../render/layout/type.js';
import {
  copySiteFonts,
  generatedFontFile,
  syncSiteFonts,
  withSiteFonts,
} from './site-fonts.mjs';
import { createUpdater } from '../editor/server/update.mjs';
import { createOwnWrites } from './own-writes.mjs';
import { registerSiteWidgets, widgetClientsModule, widgetsModule } from './site-widgets.mjs';
import { ENGINE, enginePath, fsUrl, posixPath, sameFile, withEngineUrls } from './engine.mjs';

const RENDER_FILE = enginePath('src/render/render.js');
const WIDGETS_FILE = enginePath('src/widgets/index.js');
const RENDER_MODULE = fsUrl(RENDER_FILE);
const WIDGETS_MODULE = fsUrl(WIDGETS_FILE);

const shellFile = (root) =>
  [path.join(root, 'index.html'), enginePath('src/render/shell/index.html')].find((f) => fs.existsSync(f));
const readShell = (file) => withEngineUrls(fs.readFileSync(file, 'utf8'));

const attr = (s) => String(s).replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);
// a function replacer: a string replacement treats $, $', $& and $$ in the text as commands
const insert = (html, marker, text) => html.replace(marker, () => text ?? '');
const setLang = (shell, lang) =>
  shell.replace(
    /<html lang="[^"]*"/,
    () => `<html lang="${String(lang || 'en').replace(/[^\w-]/g, '')}"`,
  );
export const DEV_CSS_ID = 'ew-dev-css';
const DEV_CSS = `<link rel="stylesheet" id="${DEV_CSS_ID}" href="${fsUrl(enginePath('src/client/styles/main.scss'))}?direct" />`;
export const withDevCss = (html) => insert(html, '</head>', `${DEV_CSS}\n</head>`);

const CORE_STYLES = enginePath('src/client/styles');

export function themeMetaHead(themeMeta = {}, themeColor = '', scheme = '') {
  const meta = [
    themeColor && `<meta name="theme-color" content="${attr(themeColor)}" />`,
    scheme && `<meta name="color-scheme" content="${attr(scheme)}" />`,
  ].filter(Boolean);
  const preloads = (Array.isArray(themeMeta.preloads) ? themeMeta.preloads : []).map(
    (p) =>
      `<link rel="preload" href="${attr(p.href)}" as="${attr(p.as || 'font')}"` +
      `${p.type ? ` type="${attr(p.type)}"` : ''}${p.crossorigin ? ' crossorigin' : ''} />`,
  );
  return { meta: meta.join('\n    '), preloads: preloads.join('\n    ') };
}
const setThemeMeta = (shell, themeMeta, themeColor, scheme) => {
  const t = themeMetaHead(themeMeta, themeColor, scheme);
  return insert(insert(shell, '<!--theme-meta-->', t.meta), '<!--theme-preloads-->', t.preloads);
};

export const editorShell = (shell, site = {}) =>
  setLang(shell, site.lang).replace(
    /<title>[^<]*<\/title>/,
    () => `<title>${site.name ? `Editor · ${attr(site.name)}` : 'Editor'}</title>`,
  );

const FAVICON_TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
};

export function faviconTag(publicDir, siteFavicon = '') {
  const own = typeof siteFavicon === 'string' ? siteFavicon.trim() : '';
  if (own) {
    const ext = path.posix.extname(own.split(/[?#]/)[0]).toLowerCase();
    const type = FAVICON_TYPES[ext];
    return `<link rel="icon" href="${attr(own)}"${type ? ` type="${type}"` : ''} />`;
  }
  if (publicDir && fs.existsSync(path.join(publicDir, 'favicon.svg')))
    return '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />';
  if (publicDir && fs.existsSync(path.join(publicDir, 'favicon.ico')))
    return '<link rel="icon" href="/favicon.ico" />';
  return '';
}

export const fill = (
  shell,
  { head, body, lang, favicon, themeColor, scheme, customCode },
  themeMeta,
  site,
) => {
  let html = setThemeMeta(setLang(shell, lang), themeMeta, themeColor, scheme);
  html = insert(html, '<!--site-favicon-->', faviconTag(site?.publicDir, favicon));
  if (site) html = withSiteFonts(html, site);
  html = insert(html, '<!--ssr-head-->', head);
  html = insert(html, '<!--ssr-body-->', body);
  return insert(html, '<!--custom-body-end-->', customCode?.bodyEnd ?? '');
};

const EDITOR_CONFIG = 'virtual:editor-config';
const CONTENT_ALIAS = '@site-content';

export const editorConfigModule = (site) =>
  `export default ${JSON.stringify({
    contentDir: site.contentRel,
    folders: FOLDERS,
    mediaUrl: site.mediaUrl,
    repo: site.config.repo,
    fonts: fontsOf(site.themeMeta?.fonts),
  })};\n`;

const SITE_WIDGETS = 'virtual:site-widgets';
const SITE_WIDGET_CLIENTS = 'virtual:site-widgets/client';

const posixRel = (root, p) => path.relative(root, p).split(path.sep).join('/');
const languageDirs = (root) => loadSiteConfig(root).languages.map((l) => contentDirOf(root, l));
const siteShellId = (root) => posixPath(path.resolve(root, 'index.html'));
export const isVirtualShell = (id, root, paths = path) =>
  sameFile(id, paths.join(root, 'index.html'), paths) &&
  !fs.existsSync(path.join(root, 'index.html'));

// "//" parses as a URL with no host and throws; the caller answers 404
function requestUrl(req) {
  try {
    return new URL(req.url, 'http://localhost');
  } catch {
    return null;
  }
}

// no Accept header counts: PowerShell's Invoke-WebRequest and scripted fetches send none
export function wantsPage(pathname, accept = '') {
  if (path.posix.extname(pathname) && !pathname.endsWith('.html')) return false;
  return !accept || accept.includes('text/html') || accept.includes('*/*');
}

const OPTIONAL_LAYER_STUB = "// none in the site's theme\n";
const CUSTOM_CSS_ID = 'virtual:site-custom-css';
const CUSTOM_CSS_RESOLVED = `\0${CUSTOM_CSS_ID}`;

function appendCustomCss(root, outDir) {
  const css = readCustomCss(root);
  if (!css.trim()) return;
  const assets = path.join(outDir, 'assets');
  if (!fs.existsSync(assets)) return;
  const text = css.endsWith('\n') ? css : `${css}\n`;
  for (const name of fs.readdirSync(assets)) {
    if (!name.endsWith('.css')) continue;
    const file = path.join(assets, name);
    const cur = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, `${cur}${cur.endsWith('\n') || !cur ? '' : '\n'}${text}`);
  }
}

function writeThemeLayers(site) {
  const dir = path.join(site.generatedDir, 'theme-layers');
  fs.mkdirSync(dir, { recursive: true });
  for (const file of THEME_LAYERS) {
    const own = site.themeDir && path.join(site.themeDir, file);
    const rel = own && fs.existsSync(own) && posixPath(path.relative(dir, own));
    const text = rel ? `@use '${rel.replace(/\.scss$/, '')}';\n` : OPTIONAL_LAYER_STUB;
    const out = path.join(dir, `_${file}`);
    if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== text) fs.writeFileSync(out, text);
  }
  return dir;
}

function engineAllow(root) {
  const req = createRequire(enginePath('package.json'));
  let fa = [];
  try {
    fa = [path.dirname(req.resolve('@fortawesome/fontawesome-free/package.json'))];
  } catch {
    // not installed: the editor's icons are missing anyway
  }
  const svelte = engineSvelteDir();
  const hoisted = path.relative(ENGINE, svelte).startsWith('..') ? [svelte] : [];
  return [searchForWorkspaceRoot(root), ENGINE, ...fa, ...hoisted];
}

const engineSveltePkg = () =>
  createRequire(enginePath('package.json')).resolve('svelte/package.json');
const engineSvelteDir = () => path.dirname(engineSveltePkg());
const isSvelte = (id) => id === 'svelte' || id.startsWith('svelte/');

export function engineSveltePlugin() {
  return {
    name: 'engine-svelte',
    enforce: 'pre',
    resolveId(id) {
      if (isSvelte(id.split('?')[0]))
        return this.resolve(id, engineSveltePkg(), { skipSelf: true });
    },
  };
}

export default function staticSite() {
  let config;
  const ownWrites = createOwnWrites();
  let widgetsReady = Promise.resolve();
  return {
    name: 'static-site',
    config(c) {
      const site = loadSiteConfig(c.root || process.cwd());
      return {
        resolve: {
          alias: {
            [CONTENT_ALIAS]: site.contentRootDir,
            'site-layer': writeThemeLayers(site),
            'site-core': CORE_STYLES,
          },
        },
        define: { __SITE_CONTENT_ROOT__: JSON.stringify(site.contentRootRel) },
        // serve the engine even outside the site's workspace, or a linked checkout 403s in the browser
        server: { fs: { allow: engineAllow(c.root || process.cwd()) } },
      };
    },
    transformIndexHtml: { order: 'pre', handler: (html) => withEngineUrls(html) },
    configResolved(c) {
      config = c;
      widgetsReady = registerSiteWidgets(c.root);
      widgetsReady.catch(() => {});
    },
    resolveId: {
      order: 'pre',
      handler(id) {
        if ([EDITOR_CONFIG, SITE_WIDGETS, SITE_WIDGET_CLIENTS].includes(id)) return `\0${id}`;
        if (id === CUSTOM_CSS_ID) return CUSTOM_CSS_RESOLVED;
        if (isVirtualShell(id, config.root)) return siteShellId(config.root);
      },
    },
    load(id) {
      if (isVirtualShell(id, config.root)) return readShell(shellFile(config.root));
      if (id === CUSTOM_CSS_RESOLVED) {
        const file = customCssPath(config.root);
        if (fs.existsSync(file)) this.addWatchFile(file);
        return `export default ${JSON.stringify(readCustomCss(config.root))};\n`;
      }
      if (id === `\0${EDITOR_CONFIG}`) return editorConfigModule(loadSiteConfig(config.root));
      if (id === `\0${SITE_WIDGETS}`) return widgetsModule(config.root);
      if (id === `\0${SITE_WIDGET_CLIENTS}`) return widgetClientsModule(config.root);
    },

    async buildStart() {
      if (config.command !== 'build') return;
      await syncSiteFonts(loadSiteConfig(config.root));
    },

    configurePreviewServer(server) {
      const root = config.root;
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const url = requestUrl(req);
        if (!url?.pathname.startsWith('/files/')) return next();
        const name = decodeURIComponent(url.pathname.slice('/files/'.length));
        if (!isSafeFileName(name)) return next();
        const built = path.join(loadSiteConfig(root).outDir, 'files', name);
        const file =
          fs.existsSync(built) && fs.statSync(built).isFile() ? built : localFilePath(root, url.pathname);
        if (!file) return next();
        sendDownload(res, file, path.basename(file));
      });
    },

    configureServer(server) {
      const root = config.root;
      const fontsReady = syncSiteFonts(loadSiteConfig(root), { strict: false }).then(({ failed }) => {
        for (const f of failed)
          config.logger.warn(`[fonts] could not download ${f.family} ${f.weight}: ${f.reason}`);
      });
      const themeFile = path.join(loadSiteConfig(root).contentRootDir, 'theme.json');
      let fontsSync = Promise.resolve();
      const syncFontsOnChange = (file) => {
        if (path.resolve(file) !== themeFile) return;
        fontsSync = fontsSync
          .then(() => syncSiteFonts(loadSiteConfig(root), { strict: false }))
          .then(({ failed }) => {
            for (const f of failed)
              config.logger.warn(`[fonts] could not download ${f.family} ${f.weight}: ${f.reason}`);
            server.ws.send({ type: 'full-reload' });
          });
      };
      server.watcher.on('change', syncFontsOnChange).on('add', syncFontsOnChange);
      server.middlewares.use((req, res, next) => {
        const url = req.method === 'GET' && requestUrl(req);
        const file = url && generatedFontFile(loadSiteConfig(root), url.pathname);
        if (!file) return next();
        fontsReady.then(() => fontsSync).then(
          () => {
            if (!fs.existsSync(file)) {
              res.statusCode = 404;
              return res.end();
            }
            res.setHeader('Content-Type', 'font/woff2');
            fs.createReadStream(file).pipe(res);
          },
          () => next(),
        );
      });
      const drafts = {};
      server.middlewares.use((req, res, next) => {
        if (requestUrl(req)) return next();
        res.statusCode = 404;
        res.end();
      });
      server.middlewares.use((req, res, next) => widgetsReady.then(() => next(), next));
      const site = loadSiteConfig(root);
      server.watcher.add([
        ...languageDirs(root),
        site.templatesDir,
        site.generatedDir,
        site.contentRootDir,
        ...ROOT_FILES.map((f) => path.join(site.contentRootDir, f)),
      ]);
      let langDir = site.contentDir;
      let langWarning = site.langWarning;
      let languages = site.languages.join(',');
      const followLang = () => {
        const now = loadSiteConfig(root);
        if (now.languages.join(',') !== languages) {
          languages = now.languages.join(',');
          server.watcher.add(languageDirs(root));
        }
        if (now.contentDir === langDir && now.langWarning === langWarning) return;
        if (now.contentDir !== langDir) {
          langDir = now.contentDir;
          server.watcher.add(langDir);
          const mod = server.moduleGraph.getModuleById('\0' + EDITOR_CONFIG);
          if (mod) server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
        if (now.langWarning !== langWarning) {
          langWarning = now.langWarning;
          if (langWarning) config.logger.warn('! ' + langWarning);
          else config.logger.info('site.json lang: using ' + now.contentRel + '/');
        }
      };
      server.watcher.on('all', followLang);
      const themePath = path.resolve(root, site.config.themeDir);
      server.watcher.add(themePath);
      const relayer = (file) => {
        if (path.dirname(path.resolve(file)) === themePath) writeThemeLayers(loadSiteConfig(root));
      };
      server.watcher.on('add', relayer).on('unlink', relayer);
      const customChanged = (file) => {
        if (path.resolve(file) !== customCssPath(root)) return;
        const mod = server.moduleGraph.getModuleById(CUSTOM_CSS_RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
      };
      server.watcher.on('add', customChanged).on('change', customChanged).on('unlink', customChanged);

      server.middlewares.use(
        '/__editor',
        editorMiddleware({
          root,
          logger: config.logger,
          // R2_* stays on the server: Vite exposes only VITE_* to client code
          env: loadEnv(config.mode, config.envDir || root, 'R2_'),
          drafts,
          updater: createUpdater({ root, server, logger: config.logger }),
          onWrite: (texts) =>
            ownWrites.wrote(texts && [...texts].map(([file, text]) => [path.resolve(file), text])),
        }),
      );

      if (process.env.EWCMS_KIT_PHOTOS === '1') server.middlewares.use(kitPhotosMiddleware(site));

      server.middlewares.use('/api/contact', contactMiddleware(config.logger));

      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const url = requestUrl(req);
        const file = url && localFilePath(root, url.pathname);
        if (!file) return next();
        if (req.method === 'HEAD') {
          res.setHeader('Content-Type', 'application/octet-stream');
          return res.end();
        }
        sendDownload(res, file, path.basename(file));
      });

      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET') return next();
        const url = requestUrl(req);
        if (!wantsPage(url.pathname, req.headers.accept)) return next();
        if (url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules'))
          return next();
        if (url.pathname === '/sandbox') {
          res.writeHead(302, { Location: '/sandbox/' + url.search });
          return res.end();
        }
        if (url.pathname === '/sandbox/') {
          const html = readShell(enginePath('src/editor/sandbox/index.html'));
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.end(await server.transformIndexHtml(req.url, html));
        }
        try {
          if (wantsEditor(url, req.headers)) {
            const shell = editorShell(readShell(enginePath(EDITOR_HTML)), loadContent(root).site);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.end(await server.transformIndexHtml(req.url, shell));
          }
          const {
            getRoutes,
            renderRoute,
            attachAlternates,
            templatePreview,
            templateOfPath,
            syncedPreview,
            syncedOfPath,
            typeSpecimen,
            isTypeSpecimen,
          } = await server.ssrLoadModule(RENDER_MODULE);
          // the site's widgets join the render module's registry in Vite's SSR graph
          const { registerWidgets } = await server.ssrLoadModule(WIDGETS_MODULE);
          await registerSiteWidgets(root, {
            load: (file) => server.ssrLoadModule(file),
            register: registerWidgets,
          });
          let pathname = url.pathname.replace(/index\.html$/, '');
          if (!pathname.endsWith('/')) pathname += '/';
          const [defaultLang, ...others] = loadSiteConfig(root).languages;
          const other = others.find((l) => pathname.startsWith(`/${l}/`));
          const draftParam = url.searchParams.get(DRAFT_PARAM);
          const draft = !other || draftParam ? draftParam : null;
          const content = other && !draft
            ? loadContent(root, {}, other)
            : loadContent(root, draftsFor(drafts, draft), other || defaultLang);
          const routes = getRoutes(content, { unbuilt: !!draft });
          const current = other || defaultLang;
          if (loadSiteConfig(root).languages.length > 1) {
            attachAlternates(
              loadSiteConfig(root).languages.map((l) => ({
                lang: l,
                routes: l === current ? routes : getRoutes(loadContent(root, {}, l)),
              })),
              defaultLang,
            );
            setContentDir(posixPath(path.relative(root, contentDirOf(root, current))));
          }
          let route = routes.find((r) => r.path === pathname);
          let shown = content;
          const preview = !route && templatePreview(content, templateOfPath(pathname));
          if (preview) ({ route, content: shown } = preview);
          const synced = !route && syncedPreview(content, syncedOfPath(pathname));
          if (synced) ({ route, content: shown } = synced);
          if (!route && isTypeSpecimen(pathname))
            ({ route, content: shown } = typeSpecimen(content));
          if (route?.redirect) {
            res.writeHead(302, { Location: route.redirect + url.search });
            return res.end();
          }
          const status = route ? 200 : 404;
          if (!route && other) {
            shown = loadContent(root);
            route = getRoutes(shown).find((r) => r.page === 'notFound');
          }
          route ||= routes.find((r) => r.page === 'notFound');
          const shell = readShell(shellFile(root));
          const html = await server.transformIndexHtml(
            req.url,
            withDevCss(
              fill(
                shell,
                renderRoute(route, shown, { editable: !other || !!draft, unbuilt: !!draft }),
                loadSiteConfig(root).themeMeta,
                loadSiteConfig(root),
              ),
            ),
          );
          res.statusCode = status;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (err) {
          server.ssrFixStacktrace?.(err);
          next(err);
        }
      });
    },

    handleHotUpdate({ file, server }) {
      if (file.endsWith('.tmp')) return []; // writeFileAtomic's temporary file
      const rel = path.relative(config.root, file).split(path.sep).join('/');
      const site = loadSiteConfig(config.root);
      const customCss = path.resolve(file) === customCssPath(config.root);
      const content =
        customCss ||
        [...languageDirs(config.root), site.templatesDir, site.generatedDir].some((d) =>
          rel.startsWith(`${posixRel(config.root, d)}/`),
        ) ||
        ROOT_FILES.some((f) => rel === posixRel(config.root, path.join(site.contentRootDir, f)));
      const engineRel = posixRel(ENGINE, file);
      const template = engineRel.startsWith('src/render/');
      if (!content && !template) return;
      let text = null;
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch {
        // the file is already gone
      }
      const external = !ownWrites.isOwn(path.resolve(file), text);
      server.ws.send({
        type: 'custom',
        event: 'site:changed',
        data: {
          files: [template ? `ewcms/${engineRel}` : customCss ? 'theme/custom.css' : rel],
          content,
          external,
        },
      });
      // returning [] for content: otherwise Vite full-reloads every page that imports it; src/render keeps Vite's own HMR
      if (content) return [];
    },

    async closeBundle() {
      if (config.command !== 'build') return;
      const root = config.root;
      const outDir = path.resolve(root, config.build.outDir);
      const shellFile = path.join(outDir, 'index.html');
      if (!fs.existsSync(shellFile)) return;
      appendCustomCss(root, outDir);
      const shell = fs.readFileSync(shellFile, 'utf8');
      const {
        buildRedirects,
        buildRoutes,
        attachAlternates,
        ownPageRedirects,
        redirectPage,
        pathsOf,
        redirectsText,
        renderRoute,
        samePathProblems,
        languagePathProblems,
        bindingChecks,
        motionChecks,
        seoWarnings,
        siteBase,
        sitemapXml,
        isPreviewTarget,
        PREVIEW_ROBOTS,
        siteHeaders,
      } = await import(pathToFileURL(RENDER_FILE).href + `?t=${Date.now()}`);
      await widgetsReady;
      // Node's import of the render module has its own registry, so register the site's widgets there too
      const { registerWidgets } = await import(pathToFileURL(WIDGETS_FILE).href);
      await registerSiteWidgets(root, { register: registerWidgets });
      const [defaultLang, ...others] = loadSiteConfig(root).languages;
      const previewBuild = isPreviewTarget(process.env);
      if (previewBuild)
        config.logger.info('ewcms: preview build (noindex, no trackers, no canonicals)');
      const built = [];
      for (const lang of [defaultLang, ...others]) {
        const content = loadContent(root, {}, lang);
        const routing =
          lang === defaultLang
            ? routeChecks(readContentDir(root), { elsewhere: otherPageIds(root) })
            : { warnings: [], problems: [] };
        for (const w of routing.warnings) config.logger.warn(`\x1b[33m[routes]\x1b[0m ${w}`);
        const problems = [...routing.problems, ...checkSources(content), ...sourceSectionProblems(content)];
        if (problems.length) throw new Error(`Content problems:\n  ${problems.join('\n  ')}`);
        const bindings = bindingChecks(content);
        const wrong = bindings.filter((p) => p.level === 'error').map((p) => p.message);
        if (wrong.length) throw new Error(`Binding problems:\n  ${wrong.join('\n  ')}`);
        for (const p of bindings) config.logger.warn(`\x1b[33m[bindings]\x1b[0m ${p.message}`);
        const motion = motionChecks(content);
        if (motion.length) throw new Error(`Motion problems:\n  ${motion.join('\n  ')}`);
        const own = buildRoutes(content);
        for (const w of own.warnings) config.logger.warn(`\x1b[33m[routes]\x1b[0m ${w}`);
        for (const w of seoWarnings(own.routes)) config.logger.warn(`\x1b[33m[seo]\x1b[0m ${w}`);
        built.push({ lang, content, routes: own.routes });
      }
      const routes = built.flatMap((b) => b.routes);
      attachAlternates(
        built.map(({ lang, routes: own }) => ({ lang, routes: own })),
        defaultLang,
      );
      const clash = [
        ...samePathProblems(routes),
        ...languagePathProblems(routes, [defaultLang, ...others]),
      ];
      if (clash.length) throw new Error(`Route problems:\n  ${clash.join('\n  ')}`);

      for (const { lang, content, routes: own } of built) {
        setContentDir(posixRel(root, contentDirOf(root, lang)));
        for (const route of own) {
          if (route.enabled === false) continue;
          const rel = route.out || path.join(route.path, 'index.html');
          const file = path.join(outDir, rel);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(
            file,
            route.redirect
              ? redirectPage(route.redirect)
              : fill(shell, renderRoute(route, content, { preview: previewBuild }), loadSiteConfig(root).themeMeta, loadSiteConfig(root)),
          );
        }
      }
      const { content } = built[0];
      setContentDir(posixRel(root, contentDirOf(root, defaultLang)));
      fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemapXml(routes, content.site.url));
      fs.writeFileSync(
        path.join(outDir, 'robots.txt'),
        previewBuild
          ? PREVIEW_ROBOTS
          : `User-agent: *\nAllow: /\nSitemap: ${siteBase(content.site)}/sitemap.xml\n`,
      );
      const headersFile = path.join(outDir, '_headers');
      const existingHeaders = fs.existsSync(headersFile) ? fs.readFileSync(headersFile, 'utf8') : '';
      fs.writeFileSync(headersFile, siteHeaders({ preview: previewBuild, existing: existingHeaders }));
      const redirects = buildRedirects(content.redirects, pathsOf(content));
      for (const w of redirects.warnings) config.logger.warn(`\x1b[33m[redirects]\x1b[0m ${w}`);
      const text = redirectsText([...ownPageRedirects(routes), ...redirects.list]);
      fs.writeFileSync(path.join(outDir, '_redirects'), text && `${text}\n`);

      copySiteFonts(loadSiteConfig(root), outDir);
      copySiteFiles(loadSiteConfig(root), outDir);

      for (const devOnly of ['edit', '404'])
        fs.rmSync(path.join(outDir, devOnly), { recursive: true, force: true });
      config.logger.info(
        `\x1b[32m✓\x1b[0m prerendered ${routes.length} routes into ${path.relative(root, outDir)}/\n` +
          routes.map((r) => `  ${r.path.padEnd(28)} ${r.template || r.file}`).join('\n'),
      );
    },
  };
}
