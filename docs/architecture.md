# Architecture

```mermaid
flowchart LR
  C["content/ (JSON)"] --> E["editor (?edit, dev only)"]
  E -- "save" --> S["editor server (dev only, local)"] --> C
  C --> R["render"]
  R --> P["preview in the editor"]
  R --> B["build (static HTML)"]
  B --> V["client (visitor's browser)"]
```

- **content**: the site's pages, header, footer and sources as JSON ([content](content.md)).
- **editor** (`src/editor`): the in-page visual editor, dev server only ([editor](editor.md)).
- **render** (`src/render`): turns content into HTML. The preview and the build use the same
  code, so what you see while editing is what ships ([layout](layout.md)).
- **build** (`src/cli`): `ewcms build` prerenders every page ([build](build.md)).
- **client** (`src/client`): the visitor's JS and styles: transitions, animations, Lists.
- **functions** (`src/functions`): code that runs on Cloudflare, today the contact form.
- **cli** (`src/cli`): the `ewcms` commands.

## Words

- **Area**: one part of the site in the editor's list of areas: Pages, Header, Footer, Media, Sources, Theme,
  Templates, Animations, Site settings, History, About (`src/editor/areas.js`). Each opens from
  there only.
- **Site settings**: the area of the shared files at the content root (`content/site.json` and
  its neighbours).
- **Widget settings**: one widget's own inputs (its definition's `settings:`, the pop-up's
  Content and Layout tabs). **Section settings**: one section's (its gear). Never "the settings"
  alone.
- **Source**: a list of items. **Property**: one value of an item (`{ "property": "title" }`).

## Site config

`ewcms.config.mjs` names the site's folders: `contentDir` (`content/en`), `mediaDir` (`media`),
`publicDir` and `publicMediaDir` (`public/media`), `generatedDir` (`.generated`, the media
manifest), `outDir` (`dist`), `themeDir` (`theme`), `widgets` (the site's own widgets) and
`repo` (GitHub links when the git remote is not on GitHub). Every key is optional.
`src/cli/site-config.mjs` (`loadSiteConfig`) resolves them for the build, the dev server, the
editor endpoints, images and `ewcms check --links`. Client code imports content through the
`@site-content` alias (the content root); the editor's browser code gets its settings from
`virtual:editor-config`.

## File map

```
— in a site —
content/
  site.json, header.json, footer.json,    ← shared by every language, next to the language
  animations.json, images.json,             folders: settings, menus, footer, animations,
  routes.json                               image library, every URL and redirects
  templates/          ← the List's item templates (tpl-<id>.json), site-wide
  en/                 ← one folder per language (site.json "lang")
    pages/            ← one file per page, pag-<id>.json (its URL: routes.json, pages-and-urls.md)
    sources/          ← lists (people, places, projects) + <id>.schema.json
    strings.json      ← UI text of the templates: header.menu, header.close
    synced/           ← synced sections (sy-<id>.json)
media/                ← source images, committed
theme/                ← the site's look: tokens.scss, fonts.scss, overrides.scss, meta.json
ewcms.config.mjs      ← the site's folders
functions/api/contact.js ← export { onRequestPost } from 'ewcms/functions/contact'

— in ewcms —
bin/ewcms.mjs         ← the ewcms command (re-execs under bun when started by Node)
vite.js               ← the Vite preset (ewcms/vite)
default-site/         ← what ewcms dev copies into a folder with no site
src/cli/              ← the command and its build pipeline (runs on Bun)
  cli.mjs             ← the commands
  engine.mjs          ← where the engine is; %EWCMS% / /@fs/ paths to its files
  locate.mjs          ← which ewcms runs a site's commands (EWCMS_ENGINE, the workspace's)
  resolve-plugin.mjs  ← Bun plugin: the site's ewcms/… imports load the running engine's files
  scaffold.mjs        ← copies default-site/ into a folder with no site
  site-config.mjs     ← ewcms.config.mjs and its defaults (loadSiteConfig)
  site-widgets.mjs    ← a site's own widget types
  content.mjs         ← loads the content files and the media manifest
  images.mjs, image-variants.mjs ← media/ → webp sizes + .generated/media.json (sharp)
  r2.mjs              ← editor uploads: resized, stored in Cloudflare R2, listed in images.json
  vite-plugin-static-site.mjs ← the static site builder (dev render + build prerender)
  check-links.mjs     ← ewcms check --links
src/functions/
  contact.js          ← the contact form's Cloudflare Pages Function (Resend)
  contact-dev.mjs     ← the dev server's POST /api/contact (logs instead of sending)
src/render/           ← isomorphic templates (no server APIs, run at build time and in a browser)
  render.js           ← renderRoute(route, content) → { head, body }
  helpers.js, is.js, warn.js, hrefs.js, seo.js, consent.js, custom-code.js,
  backdrop.js, text.js, social-icons.js, preview-sections.js, synced-preview.js
                      ← shared primitives and the render entry
  check/              ← validate, file checks, unknown keys, JSON errors
  content/            ← files, routes, schemas, properties, query, strings, redirects
  theme/              ← theme.json → CSS, colors, contrast, defaults, header look
  layout/             ← sections and widgets on the square grid, links, bindings, type
  shell/              ← the page shell: layout, header/menu/rows, logo size, footer
src/widgets/          ← the widget registry (index.js) and one folder per built-in type;
                        style.scss is that type's look (Map and Video share embed/style.scss)
src/client/           ← browser code
  main.js, router.js  ← boot; SPA navigation over the prerendered HTML
  anim/               ← the animation engine, its types, the curtain
  modules/            ← rows (real rows, --cell), fit (text fit), navbar, anchors, form, menu, image fade
  styles/             ← SCSS: the core and the chrome; main.scss bundles them with the widgets' styles and the theme
src/editor/           ← the visual editor app (?edit), dev server only
  store.js, main.js   ← content copies, dirty state, undo/redo; the controller
  areas.js, keys.js   ← the areas list; every keyboard shortcut
  overlay/            ← the preview's layout layer: select, drag, resize, links, rows
  preview/            ← talks to the site in the iframe; in-place text editing
  data/               ← the data layer in the editor (load, save, status, publish)
  svelte/, lib/       ← the editor UI (Svelte 5); small helpers (lib/page-ready.js: the data-ready flag)
  server/             ← dev-only editor endpoints (/__editor/…) and the data layer on disk
scripts/              ← this repo's own tooling, not the engine
  shot.mjs            ← screenshots with playwright-core (mock.mjs, editor-shot.mjs use it)
  shot-clean.mjs      ← bun run shot:clean
  mock*.mjs           ← the mock sandbox's server, upload and list/delete API
  stylelint-editor-rules.mjs ← the editor's local stylelint rules
  hooks.mjs           ← postinstall: the git hooks (an ewcms checkout only)
test/                 ← the tests (bun test); helpers/: svelte-plugin.mjs (Bun preload),
                        temp-dir.mjs (tempDir), test-layout.mjs, grid-helper.mjs,
                        load-ui.mjs, dom.mjs; fixtures/: site-a, site-b
  render/, widgets/, client/, cli/, editor/ ← fast tests by asserted behaviour
  browser/, slow/     ← *.browser.test.mjs and *.slow.test.mjs
  tools/              ← tests of scripts/ and sandbox/
sandbox/              ← editor UI mock builder at /sandbox/ (MOCKUP-PROTOCOL.md)
index.html            ← the page shell (a site may keep its own), with <!--ssr-head--> / <!--ssr-body-->
```
