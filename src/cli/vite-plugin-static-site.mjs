/**
 * vite-plugin-static-site: the whole "static site builder" in one small plugin.
 *
 *  dev   → every HTML request is rendered on the fly from content/<folder>/*.json with the
 *          templates in src/render (via Vite's SSR loader, so edits hot-reload).
 *  build → after Vite bundles the client (index.html → dist/index.html with hashed
 *          JS/CSS), every route is rendered into that shell and written to
 *          dist/<route>/index.html, plus 404.html, sitemap.xml, robots.txt and _redirects
 *          (content/routes.json "redirects", src/render/redirects.js). Another language
 *          (site.json languages) goes to dist/<lang>/<route>/index.html; the sitemap lists every
 *          language, 404.html is the default language's, _redirects shared.
 *
 * index.html is the shell; it contains markers: <!--ssr-head-->, <!--ssr-body-->,
 * and <!--custom-body-end--> (custom code is inserted raw).
 *
 * Visual editor (src/editor/index.html → src/editor) is DEV ONLY:
 *  dev   → any page with ?edit (/?edit, /about/?edit&at=site-settings: src/editor/lib/editor-url.js)
 *          gets the editor app instead (its preview iframe, ?draft=…, always gets the site), and /__editor/*
 *          (src/editor/server/editor-server.mjs, localhost only) loads, saves and publishes the content JSON files and uploads images to
 *          Cloudflare R2 with the R2_* keys from .env.local (read here, never sent to a page).
 *
 * Dev reloads: a change in content/, .generated/ or src/render/ sends the custom HMR event
 * "site:changed" { files, content, external } instead of Vite's full reload, which every
 * page would obey, the editor (?edit) included. The editor reloads only its preview
 * (src/editor/preview-sync.js); a plain site tab reloads itself (src/client/main.js). external is
 * false for the editor's own saves. Code changes keep normal HMR.
 *  build → only index.html is bundled; no editor page, code or endpoints are emitted (?edit on
 *          the built site is an ignored param).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { loadEnv, searchForWorkspaceRoot } from 'vite';
import { loadContent, otherPageIds, readContentDir } from './content.mjs';
import { routeChecks } from '../render/validate.js';
import { DRAFT_PARAM, draftsFor, editorMiddleware } from '../editor/server/editor-server.mjs';
import { contactMiddleware } from '../functions/contact-dev.mjs';
import { EDITOR_HTML, wantsEditor } from '../editor/lib/editor-url.js';
import { checkSources } from '../render/schemas.js';
import { FOLDERS, ROOT_FILES, setContentDir } from '../render/files.js';
import { THEME_LAYERS, contentDirOf, loadSiteConfig } from './site-config.mjs';
import { kitPhotosMiddleware } from '../../sandbox/kit/photos.js';
import { fontsOf } from '../render/layout/type.js';
import { createUpdater } from '../editor/server/update.mjs';
import { createOwnWrites } from './own-writes.mjs';
import { registerSiteWidgets, widgetClientsModule, widgetsModule } from './site-widgets.mjs';
import { ENGINE, enginePath, fsUrl, posixPath, sameFile, withEngineUrls } from './engine.mjs';

// the engine's modules the server loads itself (render, registry): absolute, the engine is
// not inside the site's root (node_modules/ewcms, or a workspace folder next to it)
const RENDER_FILE = enginePath('src/render/render.js');
const WIDGETS_FILE = enginePath('src/widgets/index.js');
const RENDER_MODULE = fsUrl(RENDER_FILE);
const WIDGETS_MODULE = fsUrl(WIDGETS_FILE);

/** The page shell: the site's own index.html if it has one, else the engine's template. */
export const shellFile = (root) =>
  [path.join(root, 'index.html'), enginePath('index.html')].find((f) => fs.existsSync(f));
const readShell = (file) => withEngineUrls(fs.readFileSync(file, 'utf8'));

const attr = (s) => String(s).replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Put `text` in place of `marker` as written. A string replacement would treat `$`, `$'`, `$&` and `$$` in the text as commands. */
const insert = (html, marker, text) => html.replace(marker, () => text ?? '');
const setLang = (shell, lang) =>
  shell.replace(
    /<html lang="[^"]*"/,
    () => `<html lang="${String(lang || 'en').replace(/[^\w-]/g, '')}"`,
  );
/**
 * Dev: the site's stylesheet as a <link> in the page's <head>, so it shows styled from the
 * start. Vite's dev server adds it from JS only once src/client/main.js runs (its first load
 * compiles the SCSS: seconds of unstyled HTML). main.js removes the link once its own
 * style is in (HMR updates that one).
 */
export const DEV_CSS_ID = 'ew-dev-css';
const DEV_CSS = `<link rel="stylesheet" id="${DEV_CSS_ID}" href="${fsUrl(enginePath('src/client/styles/main.scss'))}?direct" />`;
export const withDevCss = (html) => insert(html, '</head>', `${DEV_CSS}\n</head>`);

/** The core's stylesheets (src/client/styles): the theme's styles use them as site-core. */
const CORE_STYLES = enginePath('src/client/styles');

/**
 * The theme's part of a page's head (theme/meta.json), at the shell's <!--theme-meta--> and
 * <!--theme-preloads-->: the theme-color and color-scheme metas (content/theme.json
 * color.themeColor and color.scheme, from the render) and its preloads
 * ({ href, as, type?, crossorigin? }).
 */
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

/** The editor's page: its title names the site (site.json name), lang from site.json. */
export const editorShell = (shell, site = {}) =>
  setLang(shell, site.lang).replace(
    /<title>[^<]*<\/title>/,
    () => `<title>${site.name ? `Editor · ${attr(site.name)}` : 'Editor'}</title>`,
  );

const fill = (shell, { head, body, lang, themeColor, scheme, customCode }, themeMeta) => {
  let html = setThemeMeta(setLang(shell, lang), themeMeta, themeColor, scheme);
  html = insert(html, '<!--ssr-head-->', head);
  html = insert(html, '<!--ssr-body-->', body);
  return insert(html, '<!--custom-body-end-->', customCode?.bodyEnd ?? '');
};

/** The editor's settings, for its browser code: `import editorConfig from 'virtual:editor-config'`. */
export const EDITOR_CONFIG = 'virtual:editor-config';
/**
 * Client code imports the content root's files (the shared ones, next to the language folders:
 * ewcms.config.mjs contentDir's parent) through this alias:
 * `import config from '@site-content/animations.json'`.
 */
export const CONTENT_ALIAS = '@site-content';

/** The editor config module's source: the content folder, the editable folders, the media URL. */
export const editorConfigModule = (site) =>
  `export default ${JSON.stringify({
    contentDir: site.contentRel,
    folders: FOLDERS,
    mediaUrl: site.mediaUrl,
    repo: site.config.repo,
    fonts: fontsOf(site.themeMeta?.fonts),
  })};\n`;

/** The site's own widgets (ewcms.config.mjs widgets): definitions for the editor, styles and
 * client modules for the public site (src/cli/site-widgets.mjs). */
export const SITE_WIDGETS = 'virtual:site-widgets';
export const SITE_WIDGET_CLIENTS = 'virtual:site-widgets/client';

const posixRel = (root, p) => path.relative(root, p).split(path.sep).join('/');
/** Every language's folder (the default one's first): the dev server watches them all. */
const languageDirs = (root) => loadSiteConfig(root).languages.map((l) => contentDirOf(root, l));
/** The build's entry id: <root>/index.html with "/" (Vite's ids, also on Windows: S:/…). */
export const siteShellId = (root) => posixPath(path.resolve(root, 'index.html'));
/**
 * Whether `id` is the build's entry, <root>/index.html, when the site has no index.html (the
 * engine's template stands in). Any spelling of the path: Rolldown passes the entry as given
 * (S:\\…\\index.html on Windows), Vite with "/".
 */
export const isVirtualShell = (id, root, paths = path) =>
  sameFile(id, paths.join(root, 'index.html'), paths) &&
  !fs.existsSync(path.join(root, 'index.html'));

/**
 * The request's URL (#129), or null when it isn't one: a request for "//" (or "///", "//?a")
 * reads as a URL with no host, which throws. Such a request is answered 404, never crashes.
 */
export function requestUrl(req) {
  try {
    return new URL(req.url, 'http://localhost');
  } catch {
    return null;
  }
}

/**
 * Whether a GET is for a page: an extensionless path or .html, from a client that takes HTML.
 * No Accept header counts (Windows PowerShell's Invoke-WebRequest, scripts' fetches send none).
 */
export function wantsPage(pathname, accept = '') {
  if (path.posix.extname(pathname) && !pathname.endsWith('.html')) return false;
  return !accept || accept.includes('text/html') || accept.includes('*/*');
}

/**
 * The site-layer folder (<generatedDir>/theme-layers): _fonts, _tokens and _overrides, each
 * the site theme's own (themeDir: fonts.scss, ...) or empty. main.scss uses all three, so
 * a layer is optional: Sass has no optional @use. Rewritten when a layer file comes or goes.
 */
export function writeThemeLayers(site) {
  const dir = path.join(site.generatedDir, 'theme-layers');
  fs.mkdirSync(dir, { recursive: true });
  for (const file of THEME_LAYERS) {
    const own = site.themeDir && path.join(site.themeDir, file);
    const rel = own && fs.existsSync(own) && posixPath(path.relative(dir, own));
    const text = rel ? `@use '${rel.replace(/\.scss$/, '')}';\n` : "// none in the site's theme\n";
    const out = path.join(dir, `_${file}`);
    if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== text) fs.writeFileSync(out, text);
  }
  return dir;
}

/** Vite's default (the site's workspace) plus the engine and the packages it serves. */
function engineAllow(root) {
  const req = createRequire(enginePath('package.json'));
  let fa = [];
  try {
    fa = [path.dirname(req.resolve('@fortawesome/fontawesome-free/package.json'))];
  } catch {
    // not installed: the editor's icons are missing anyway
  }
  return [searchForWorkspaceRoot(root), ENGINE, ...fa];
}

export default function staticSite() {
  let config;
  // what the editor's own writes left on disk: other changes are "external" (own-writes.mjs)
  const ownWrites = createOwnWrites();
  // the site's widgets in Node's registry (the build, the editor endpoints, content checks)
  let widgetsReady = Promise.resolve();
  return {
    name: 'static-site',
    config(c) {
      const site = loadSiteConfig(c.root || process.cwd());
      return {
        resolve: {
          alias: {
            [CONTENT_ALIAS]: site.contentRootDir,
            // the stylesheets: main.scss uses the site theme's (tokens, fonts, overrides:
            // writeThemeLayers), the site's theme the core's tokens (breakpoints)
            'site-layer': writeThemeLayers(site),
            'site-core': CORE_STYLES,
          },
        },
        // the content root's name, for client messages ("content/animations.json")
        define: { __SITE_CONTENT_ROOT__: JSON.stringify(site.contentRootRel) },
        // the engine's files (the editor's fonts, Font Awesome's) served even when the engine
        // sits outside the site's workspace (a linked checkout): else 403s in the console
        server: { fs: { allow: engineAllow(c.root || process.cwd()) } },
      };
    },
    // engine-owned HTML (the template, the editor, the sandbox) names the engine as %EWCMS%
    transformIndexHtml: { order: 'pre', handler: (html) => withEngineUrls(html) },
    configResolved(c) {
      config = c;
      widgetsReady = registerSiteWidgets(c.root);
      widgetsReady.catch(() => {}); // reported where it is awaited
    },
    resolveId(id) {
      if ([EDITOR_CONFIG, SITE_WIDGETS, SITE_WIDGET_CLIENTS].includes(id)) return `\0${id}`;
      // the build's entry, <root>/index.html: the engine's template when the site has none
      if (isVirtualShell(id, config.root)) return siteShellId(config.root);
    },
    load(id) {
      if (isVirtualShell(id, config.root)) return readShell(shellFile(config.root));
      if (id === `\0${EDITOR_CONFIG}`) return editorConfigModule(loadSiteConfig(config.root));
      if (id === `\0${SITE_WIDGETS}`) return widgetsModule(config.root);
      if (id === `\0${SITE_WIDGET_CLIENTS}`) return widgetClientsModule(config.root);
    },

    configureServer(server) {
      const root = config.root;
      // The editor's unsaved edits per editor session (POST /__editor/draft): only its preview's
      // pages (?draft=<session>) render from them, every other request from the saved files
      const drafts = {};
      // A request whose URL can't be read ("//") gets a 404 before any middleware reads it (#129)
      server.middlewares.use((req, res, next) => {
        if (requestUrl(req)) return next();
        res.statusCode = 404;
        res.end();
      });
      // Nothing before the site's widgets are known (content checks need their types)
      server.middlewares.use((req, res, next) => widgetsReady.then(() => next(), next));
      // Content and media manifest changes re-render pages (see handleHotUpdate).
      const site = loadSiteConfig(root);
      server.watcher.add([
        ...languageDirs(root),
        site.templatesDir,
        site.generatedDir,
        // the content root itself: a language folder renamed or added (#159)
        site.contentRootDir,
        ...ROOT_FILES.map((f) => path.join(site.contentRootDir, f)),
      ]);
      // the language folder follows site.json lang and the folders on disk (site-config.mjs):
      // when it moves, watch the new folder, reload the editor (its config names the folder)
      // and log the language warning, or that it is gone (#159)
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
      // a theme layer added or deleted: the site-layer stubs follow (Vite then rebuilds the CSS)
      if (site.themeDir) {
        server.watcher.add(site.themeDir);
        const relayer = (file) => {
          if (path.dirname(path.resolve(file)) === path.resolve(site.themeDir))
            writeThemeLayers(site);
        };
        server.watcher.on('add', relayer).on('unlink', relayer);
      }

      // Editor endpoints (dev only, localhost only).
      server.middlewares.use(
        '/__editor',
        editorMiddleware({
          root,
          logger: config.logger,
          // R2_* only (Node side): Vite exposes nothing but VITE_* to client code
          env: loadEnv(config.mode, config.envDir || root, 'R2_'),
          drafts,
          updater: createUpdater({ root, server, logger: config.logger }),
          onWrite: (texts) =>
            ownWrites.wrote(texts && [...texts].map(([file, text]) => [path.resolve(file), text])),
        }),
      );

      // Mockup kit photos (sandbox/kit/assets), only when the dev server starts with
      // EWCMS_KIT_PHOTOS=1: a missing /media/ size gets a kit photo (sandbox/kit/photos.js)
      if (process.env.EWCMS_KIT_PHOTOS === '1') server.middlewares.use(kitPhotosMiddleware(site));

      // The contact form's POST /api/contact (src/functions/contact.js): checked, logged, not sent
      server.middlewares.use('/api/contact', contactMiddleware(config.logger));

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
          // the mock sandbox (the engine's sandbox/index.html, sandbox/README.md)
          const html = readShell(enginePath('sandbox/index.html'));
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.end(await server.transformIndexHtml(req.url, html));
        }
        try {
          if (wantsEditor(url, req.headers)) {
            // the editor app on this page (src/editor/lib/editor-url.js); its preview gets the site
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
          // the site's widgets in the render's own module graph too (Vite's SSR one)
          const { registerWidgets } = await server.ssrLoadModule(WIDGETS_MODULE);
          await registerSiteWidgets(root, {
            load: (file) => server.ssrLoadModule(file),
            register: registerWidgets,
          });
          let pathname = url.pathname.replace(/index\.html$/, '');
          if (!pathname.endsWith('/')) pathname += '/';
          // another language's page (/en/...): from its folder, not editable (the editor writes
          // the default language's files, and the same page file name is the Dutch page's)
          const [defaultLang, ...others] = loadSiteConfig(root).languages;
          const other = others.find((l) => pathname.startsWith(`/${l}/`));
          const draft = other ? null : url.searchParams.get(DRAFT_PARAM);
          const content = other
            ? loadContent(root, {}, other)
            : loadContent(root, draftsFor(drafts, draft), defaultLang);
          // the editor's preview (a draft session): [param] pages that build none too (routes.js)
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
          // the template editor's preview (/__template/<id>/): one List, one sample item
          const preview = !route && templatePreview(content, templateOfPath(pathname));
          if (preview) ({ route, content: shown } = preview);
          // a synced section's own view (/__synced/<id>/): its one section, its file's
          const synced = !route && syncedPreview(content, syncedOfPath(pathname));
          if (synced) ({ route, content: shown } = synced);
          // Theme › Typography's Preview (/__type/): a Text widget per style
          if (!route && isTypeSpecimen(pathname))
            ({ route, content: shown } = typeSpecimen(content));
          if (route?.redirect) {
            // a folder without its own page (routes.js): its first sub page
            res.writeHead(302, { Location: route.redirect + url.search });
            return res.end();
          }
          const status = route ? 200 : 404;
          // only the default language has a 404 page (it serves every language's missing URLs)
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
                renderRoute(route, shown, { editable: !other, unbuilt: !!draft }),
                loadSiteConfig(root).themeMeta,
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

    /** Content and templates changed: tell the pages (see the top of this file). */
    handleHotUpdate({ file, server }) {
      if (file.endsWith('.tmp')) return []; // writeFileAtomic's temporary file (src/cli/content.mjs)
      const rel = path.relative(config.root, file).split(path.sep).join('/');
      // content and media manifest files are data: they re-render pages, never hot-update modules
      const site = loadSiteConfig(config.root);
      const content =
        [...languageDirs(config.root), site.templatesDir, site.generatedDir].some((d) =>
          rel.startsWith(`${posixRel(config.root, d)}/`),
        ) ||
        ROOT_FILES.some((f) => rel === posixRel(config.root, path.join(site.contentRootDir, f)));
      // the engine's templates: src/render in the engine's folder
      const engineRel = posixRel(ENGINE, file);
      const template = engineRel.startsWith('src/render/');
      if (!content && !template) return;
      let text = null;
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch {
        // gone
      }
      const external = !ownWrites.isOwn(path.resolve(file), text);
      server.ws.send({
        type: 'custom',
        event: 'site:changed',
        data: { files: [template ? `ewcms/${engineRel}` : rel], content, external },
      });
      // Client code imports animations.json: without this, Vite would full-reload every page.
      // src/render modules keep Vite's own handling (the editor imports some of them).
      if (content) return [];
    },

    async closeBundle() {
      if (config.command !== 'build') return;
      const root = config.root;
      const outDir = path.resolve(root, config.build.outDir);
      const shellFile = path.join(outDir, 'index.html');
      if (!fs.existsSync(shellFile)) return;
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
      } = await import(pathToFileURL(RENDER_FILE).href + `?t=${Date.now()}`);
      await widgetsReady;
      // the render module was imported by Node itself: its registry is not the one this plugin
      // (loaded once, from the engine's own folder) registered in, so the site's widgets join it too
      const { registerWidgets } = await import(pathToFileURL(WIDGETS_FILE).href);
      await registerSiteWidgets(root, { register: registerWidgets });
      // the default language into outDir, every other one into outDir/<lang>/ (its routes'
      // prefix); every language's routes first, so two at one path stop the build before a write
      const [defaultLang, ...others] = loadSiteConfig(root).languages;
      const built = [];
      for (const lang of [defaultLang, ...others]) {
        const content = loadContent(root, {}, lang);
        const routing =
          lang === defaultLang
            ? routeChecks(readContentDir(root), { elsewhere: otherPageIds(root) })
            : { warnings: [], problems: [] };
        for (const w of routing.warnings) config.logger.warn(`\x1b[33m[routes]\x1b[0m ${w}`);
        // every source against its schema (required fields, types, images): stop on a mistake
        const problems = [...routing.problems, ...checkSources(content)];
        if (problems.length) throw new Error(`Content problems:\n  ${problems.join('\n  ')}`);
        // bindings against the sources' schemas: a wrong one stops, an empty one warns
        const bindings = bindingChecks(content);
        const wrong = bindings.filter((p) => p.level === 'error').map((p) => p.message);
        if (wrong.length) throw new Error(`Binding problems:\n  ${wrong.join('\n  ')}`);
        for (const p of bindings) config.logger.warn(`\x1b[33m[bindings]\x1b[0m ${p.message}`);
        // every widget's animation is in the library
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
          const rel = route.out || path.join(route.path, 'index.html');
          const file = path.join(outDir, rel);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          // a folder without its own page: a redirect page (and a 302 in _redirects)
          fs.writeFileSync(
            file,
            route.redirect
              ? redirectPage(route.redirect)
              : fill(shell, renderRoute(route, content), loadSiteConfig(root).themeMeta),
          );
        }
      }
      const { content } = built[0];
      setContentDir(posixRel(root, contentDirOf(root, defaultLang)));
      fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemapXml(routes, content.site.url));
      fs.writeFileSync(
        path.join(outDir, 'robots.txt'),
        `User-agent: *\nAllow: /\nSitemap: ${siteBase(content.site)}/sitemap.xml\n`,
      );
      // Cloudflare Pages / Netlify: "from to status" per line; shared, so once for every language
      // (pathsOf knows the other languages' paths: content.otherPaths)
      const redirects = buildRedirects(content.redirects, pathsOf(content));
      for (const w of redirects.warnings) config.logger.warn(`\x1b[33m[redirects]\x1b[0m ${w}`);
      const text = redirectsText([...ownPageRedirects(routes), ...redirects.list]);
      fs.writeFileSync(path.join(outDir, '_redirects'), text && `${text}\n`);

      // The editor is dev-only: make sure nothing of it ends up in the build.
      fs.rmSync(path.join(outDir, 'edit'), { recursive: true, force: true });
      fs.rmSync(path.join(outDir, '404'), { recursive: true, force: true });
      config.logger.info(
        `\x1b[32m✓\x1b[0m prerendered ${routes.length} routes into ${path.relative(root, outDir)}/\n` +
          routes.map((r) => `  ${r.path.padEnd(28)} ${r.template || r.file}`).join('\n'),
      );
    },
  };
}
