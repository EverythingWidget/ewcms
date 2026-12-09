# ewcms

The engine behind **eeliyarasta.com** (and the next sites): a static site builder with an
in-page visual editor. **Vanilla JS (ES modules) + SCSS + Vite + GSAP**, no framework on the
public site. Content lives in JSON, templates are plain JavaScript functions, every page is
prerendered to static HTML at build time, and the browser then takes over as a single-page app
with GSAP page transitions. The editor (Svelte 5) runs in the dev server only and never ships.

A **site** is only its own things; ewcms is everything else:

| The site's repo (e.g. `Eeliya/eeliyarasta-website`)                                                                                                            | ewcms (this repo, package `ewcms`)                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/` (JSON), `media/` (images), `theme/` (`tokens.scss`, `fonts.scss`, `meta.json`), `public/` (fonts, favicon), `ewcms.config.mjs`, optional `widgets/` | `src/render` (shell, render, validation), `src/client` (the public site's JS + core styles), `src/editor` (the editor app and its Node `server/`), `src/cli` (the command, Vite plugin, build, images, R2), `src/functions` (the contact form's Pages Function), `default-site/` (what `ewcms dev` copies into a folder with no site, its theme too), `index.html` (the page shell), `sandbox/` (mock kit), tests + fixtures |
| `functions/api/contact.js`: one line, `export { onRequestPost } from 'ewcms/functions/contact';`                                                               | `bin/ewcms.mjs` (the `ewcms` command), `vite.js` (the Vite preset), `index.js`                                                                                                                                                                                                                                                                                                                                               |
| `package.json`: `"ewcms": "github:EverythingWidget/ewcms#v0.1.1"`, scripts call `ewcms`                                                                        |                                                                                                                                                                                                                                                                                                                                                                                                                              |

## How ewcms works

```mermaid
flowchart LR
  C["content/ (JSON)"] --> E["editor (?edit, dev only)"]
  E -- "save" --> S["editor server (Node, local)"] --> C
  C --> R["render"]
  R --> P["preview in the editor"]
  R --> B["build (static HTML)"]
  B --> V["client (visitor's browser)"]
```

- **content**: the site's pages, header, footer and sources as JSON files in its own repo
  ([Content](#content)).
- **editor** (`src/editor`): the in-page visual editor, in the dev server only. Its small Node
  server (`src/editor/server`) writes your edits back to the JSON files
  ([Visual editor](#visual-editor-edit-dev-only)).
- **render** (`src/render`): turns content into HTML. The editor's preview and the build use the
  same code, so what you see while editing is what ships ([Layout](#layout)).
- **build** (`src/cli`): `ewcms build` prerenders every page to static HTML
  ([Build / prerender](#build--prerender-ssr-but-static)).
- **client** (`src/client`): the JS and styles in the visitor's browser: page transitions,
  animations, Lists ([SPA behaviour](#spa-behaviour)).
- **functions** (`src/functions`): code that runs on Cloudflare, today only the contact form
  ([Contact form](#contact-form)).
- **cli** (`src/cli`): the `ewcms` commands (`dev`, `build`, `check`; `dev` makes the site from
  `default-site/` in a folder with none) ([A site's commands](#a-sites-commands)).

## A site's commands

```bash
ewcms dev [--port N] [--host] [--no-images]   # image sizes, then http://localhost:5173 (pages on the fly, hot reload; editor: ?edit)
                                              # in a folder with no site: first the default site (only what is missing), then the editor asks for the name, language and look
ewcms build [--no-images]                     # image sizes, then dist/ (one index.html per route + 404.html, sitemap.xml, _redirects)
ewcms preview [--port N]                      # serve dist/ on http://localhost:4173
ewcms check [--links] [--no-lint]             # content (every file, sources, bindings, motion) + the site's JS/SCSS; --links: dist/'s links
ewcms images                                  # media/ → public/media/*.webp sizes + .generated/media.json
ewcms publish-media                           # media/ images → Cloudflare R2 (.env.local R2_* keys), like the editor's uploads
```

A site's `package.json` maps them (`bun run dev`, `bun run build`, `bun run check`). It needs no
`vite.config.js`: the CLI uses the preset (`ewcms/vite`, `siteConfig({ root })`). A site that
wants more keeps its own `vite.config.js` (the CLI then uses it):

```js
import { mergeConfig } from 'vite';
import { siteConfig } from 'ewcms/vite';
export default mergeConfig(siteConfig({ root: import.meta.dirname }), {/* more */});
```

`index.html` (the page shell) is the engine's unless the site has one; its `%EWCMS%/…` paths
point at the engine's files (the dev server serves them as `/@fs/…`). The look is the site's
own `theme/`; the engine has no theme of its own (see **Theme**).

**Updates (dev only).** The editor checks the engine's GitHub tags: when one is newer than the
`#vX.Y.Z` in the site's `package.json`, the **About** area's card says **Update to vX.Y.Z**
(highlighted) and its window lists the versions and the commits between (**Later** takes the
highlight off for the visit). **Update** sets the tag in `package.json`, runs `bun install`
and restarts `ewcms dev` (the editor reloads by itself); then commit `package.json` and the
lockfile. A failed install changes nothing. A linked or `file:` engine is never offered one. No check is
an error: offline (or GitHub down), `GET /__editor/update` answers 200 with `"latest": "unknown"`
and About says it can't check, and a site with no `package.json` is simply not pinned.

## Working on ewcms and a site together (the workspace, no link)

```
ewcms-dev/
  package.json        {"private": true, "workspaces": ["ewcms", "sites/*"]}
  ewcms/              git clone EverythingWidget/ewcms
  sites/eeliyarasta-website/  git clone Eeliya/eeliyarasta-website
```

The root `package.json` is only that: no `overrides`, nothing per site. `bun install` at the
root links `node_modules/ewcms` to `ewcms/` (a symlink, a junction on Windows) and installs
everything once.

A site depends on ewcms by a git tag (`github:EverythingWidget/ewcms#v0.1.1`, what Cloudflare
installs), and a workspace does not link a git dependency: the package manager may also put that tag's
copy in `sites/<site>/node_modules/ewcms`. That copy only starts the command:
`ewcms` looks for a workspace above the site whose `workspaces` name a folder with ewcms in it
(`src/cli/locate.mjs`) and runs that one, so the checked-out `ewcms/` always builds and serves
the site. The site's own files that import `ewcms/…` (`functions/`, widgets) get the running
engine's files too (`src/cli/resolve-plugin.mjs`, a Bun plugin that loads each file of such a copy as
a re-export of the engine's same file; `resolve.alias` in the Vite preset).
`EWCMS_ENGINE=<folder>` picks another ewcms; `EWCMS_VERBOSE=1` prints the hand-over.

Then, from the root:

```powershell
bun run --filter eeliyarasta-website dev     # or: cd sites\eeliyarasta-website; bun run dev
```

An edit in `ewcms/` reloads the page in `ewcms dev` with no install: templates and
`src/render` re-render, client JS and styles hot-reload, the editor too. Change ewcms's
dependencies → `bun install` at the root.

Works the same in PowerShell, cmd and WSL: the CLI, the hooks script and the mock tools run on
Bun (no bash), paths go through `path` (URLs and globs always use `/`). Git hooks
(`.githooks/pre-push`) are `sh` scripts, which Git for Windows runs itself.

**Releasing:** bump `version` in `package.json`, commit, tag `vX.Y.Z`, push the tag; then each
site moves its dependency to `#vX.Y.Z` and runs `bun install` (its `bun.lock` pins
the commit; Cloudflare installs that).

## Developing ewcms

```bash
bun install          # once: Bun is the package manager and the runtime (https://bun.sh, 1.4 or newer)
bun run test          # bun test --parallel: unit tests (R2 upload and delete against a local mock S3, ...)
bun run lint      # ESLint + Stylelint (bun run lint:fix fixes what it can)
bun run dev       # ewcms dev for the test fixture site (test/fixtures/site-b, a custom widget)
bun run mock -- <name>  # screenshot an editor UI mock (sandbox/MOCKUP-PROTOCOL.md)
bun run mock:serve      # the mock sandbox's dev server (MOCK_SITE=<a site's folder>, else the fixture)
```

ewcms needs **Bun** (1.4 or newer) on every machine that runs it, a site's too: the `ewcms` command
starts with `#!/usr/bin/env bun`, and `bun install` writes `bun.lock` (commit it; there is no
`package-lock.json`). **Delete `package-lock.json` before the first `bun install`**: when bun
migrates it, an npm integrity hash on the ewcms GitHub dependency can fail the install with
`Integrity check failed for tarball: ewcms`. Node is not needed. If the `ewcms` command is
started by Node (a `node …/ewcms` call), it runs itself again with bun, or says to install Bun
when bun is not on PATH. Bun does not run a dependency's install script unless
the project trusts it: `@parcel/watcher`'s (a Sass file-watching fallback) is left blocked.

**Tests** run on Bun's runner with `bun run test` (`bun test --parallel`). The flag matters: each
test file then gets its own globals. A plain `bun test` shares them between files, so the DOM
globals one test installs make Sass load its browser build in the next. `bunfig.toml` preloads
`test/helpers/svelte-plugin.mjs`, which compiles the editor's `*.svelte.js` runes modules and
reads `x.scss?raw` as text, as Vite does in the app. One file: `bun test test/foo.test.mjs`.

**Building the editor UI:** read [docs/building-blocks.md](docs/building-blocks.md) first: for each job (a label + control, a switch, a choice, a dropdown, a window, a list) it names the one component to use, and the places that are still two systems. A second copy of a pattern is extracted into its component, with a guard test, before it is committed.

The sections below call the engine's files by their path in this repo and the site's files by
theirs in a site (`content/`, `theme/`, `ewcms.config.mjs`).

### Linting

- **ESLint** (`eslint.config.js`): JS recommended + Svelte recommended (Svelte 5, a11y checks),
  browser globals in `src/`, Node globals in `src/cli/`, `src/editor/server/` (`.mjs`), `src/functions/` (`contact-dev.mjs`), `scripts/` and
  configs. `console.log` warns in `src/` browser code (`console.warn`/`error` are fine), anything
  goes in the Node files.
- **Stylelint** (`stylelint.config.mjs`): standard SCSS rules, relaxed (blank lines, alpha notation
  and vendor prefixes are free), BEM class names (`block__elem--mod`), Svelte `<style>` blocks too.
- **Editor-only rules** (`scripts/stylelint-editor-rules.mjs`, three, for `src/editor/**`):
  `local/grid-4px`: padding, margin, gap, sizes, radius, offsets, inset and translate in multiples
  of 4px (0, 1px and 999px pills are fine; font sizes, line heights, borders and %/em/vw are not
  checked). `local/no-alpha-text-color`: no transparent text colors (`rgb(… / .5)`, `#rrggbbaa`);
  it can't see `opacity` on text or colors behind variables. `local/no-raw-tokens`: no raw hex
  colors or px font sizes outside the token files.
- Prettier owns formatting; neither linter checks style.
- Disable a rule only inline, for one line, with the reason:
  `// eslint-disable-next-line no-console -- why` or `/* stylelint-disable-next-line local/grid-4px -- why */`.

**Pre-push hook:** `.githooks/pre-push` runs `bun run lint && bun run test` before every `git push`.

**Workflow for coding jobs**

- **Tests while working:** run only the test files for the change:
  `bun test test/foo.test.mjs` (several files work too). Not `bun run test`: that is the whole
  suite, which runs once, at push (the pre-push hook).
- **What tests check:** tests check behaviour and technical contracts (what the code
  does, what data it accepts or rejects, that a shared building block stays the one copy). Best
  are regression tests: after a real bug, once its cause is understood, add a test so that bug
  can't come back. Don't write removal guards: tests that only assert old wording, a removed
  class, key or file stays removed (`doesNotMatch` on the old text, `*-gone` tests).
- **Pre-v1: no migration paths.** When a format changes, change ewcms and fix the eeliyarasta
  content directly in the same job.
- **One dev/editor server per job:** start it once and keep it running through all screenshot
  rounds instead of restarting it each time. Record its PID when it starts, and stop it by that
  PID at the end (`kill <pid>`; PowerShell `Stop-Process -Id <pid>`). Never `pkill`/`killall`.
- **Board:** work is tracked on the GitHub Project board
  https://github.com/orgs/EverythingWidget/projects/1 (Queued, In progress, Waiting on you, Done).
  New issues go to Waiting on you. Queued means approved by Eeliya and ready to work: Eeliya moves
  approved work to Queued (or asks for it to be moved), and the next job is the top Queued card.
  A card goes to In progress at start, back to Waiting on you when it needs his review or answer,
  and to Done when the push lands.

**Test fixtures:** tests never read the live content. They read `test/fixtures/site-a` (a frozen
copy of a site: `content/en` and `.generated/media.json`, `test/fixtures/index.mjs`), and tests
that change files copy it to a temp folder first.

**Temp folders:** a test that needs a folder makes it with `tempDir(prefix)` from
`test/helpers/temp-dir.mjs`, never with `fs.mkdtempSync` itself. The folders a test file makes
are removed when that file is done, also under `--parallel` (`test/temp-cleanup.test.mjs`).

`bun install` turns it on (`postinstall`: `scripts/hooks.mjs` sets `git config core.hooksPath
.githooks`, only in a git checkout of ewcms itself, never in a site's node_modules), so run
`bun install` after pulling this. It works in Git for Windows' sh. Skip it once with
`git push --no-verify`.

---

## How it works

**Words** (the editor's and these docs'): an **area** is one part of the site in the editor's
list of areas (Pages, Media, Sources, Theme, Animations, Site settings, History; `src/editor/areas.js`),
the one place each opens from; **Site settings** is the area of the shared files at the content
root (`content/site.json` and its neighbours); **widget settings** are one widget's own
inputs (its definition's `settings:`, the pop-up's Content and Layout tabs); **section
settings** are one section's (its gear). Never "the settings" alone. A **source** is a list of
items; a **property** is one value of an item (`{ "property": "title" }`).

**Site config:** `ewcms.config.mjs` names the site's folders: `contentDir` (`content/en`),
`mediaDir` (`media`), `publicDir` and `publicMediaDir` (`public/media`), `generatedDir`
(`.generated`, the media manifest), `outDir` (`dist`), and `repo` (GitHub links when the git
remote is not on GitHub). Every key is optional. `src/cli/site-config.mjs` (`loadSiteConfig`)
resolves them; the build, the dev server, the editor endpoints, `src/cli/images.mjs` and
`check:links` all read their paths from it. Client code imports content through the
`@site-content` alias; the editor's browser code gets its settings from `virtual:editor-config`.

**Theme:** the look is the site's own `theme/` (`ewcms.config.mjs` `themeDir`), each file
optional: `tokens.scss` (`:root` tokens: the colors, fonts (`--f-display`, `--f-body`, `--f-nav`), radius, easing, the header's height,
the List's `--item-*` and the type scale `--type-<style>-min`, `-max`, `-lh`; every color of the
look is a token; after its `// @optional` line, as comments with the engine's defaults, the finer
ones: each text style's weight, tracking and color, the body text, the logo, the nav and its
current item, the button, selected text and the skip link), `fonts.scss` (`@font-face`),
`overrides.scss` (rules after the engine's styles) and `meta.json` (`preloads`,
put in every page's head at `<!--theme-preloads-->` in `index.html`, with the theme-color and
color-scheme from `content/theme.json` `color.themeColor` and `color.scheme`). The engine has no theme of its own: `ewcms dev`, in a
folder with no site, copies `default-site/theme/` (tokens, fonts, meta.json) into the new site, which
owns that copy, and
`ewcms check` warns when a site's tokens miss any of the default site's before `// @optional` (the type
scale on a line of its own: the engine has its defaults, and what `content/theme.json` `typography` sets counts). The
files reach `main.scss` through the `site-layer` alias (`.generated/theme-layers`: a stub per
file, the site's or empty: Sass has no optional `@use`); the site's tokens take the core's
breakpoints as `site-core/tokens`. The engine's styles read the tokens: the core
(`src/client/styles`: the grid, breakpoints, text styles, base, backdrop, layout), the engine's UI
there too (`_glass.scss`, `_chrome.scss`: the header, the phone menu, the curtain, the footer) and
each built-in widget's look next to it (`src/widgets/<type>/style.scss`: hero,
image, form, list). The editor has its own tokens and fonts
(`src/editor/styles/_tokens.scss`, `_fonts.scss`, `src/editor/fonts`): it never reads the site's
theme, so a theme can change and the editor stays.

```
— in a site —
content/            ← all text, albums, projects, animation config (JSON)
 site.json          ← shared by every language, next to the language folders: the site's settings,
 header.json          the menus (the Header), footer.json: the footer's sections (see "Footer"),
 footer.json          animations.json, images.json, redirects.json
 animations.json
 images.json
 redirects.json
 templates/         ← the List's item templates (t-<id>.json), shared by every language too
 en/                ← one folder per language (only en so far; the site's lang is site.json "lang")
  pages/            ← one folder per page (its URL) with index.json in it (see "Pages and URLs")
  sources/          ← lists that grids pull from (people, places, projects): { version, items: [...] },
                      plus <id>.schema.json: the properties of its items (see "Sources & schemas")
  strings.json      ← UI text of the templates: the menu's Menu / Close labels (header.*)
  synced/           ← synced sections (sy-<id>.json): one section shown on many pages (see "Synced sections")
media/              ← source images (jpg), committed
theme/              ← the site's look: tokens.scss, fonts.scss, overrides.scss, meta.json (ewcms dev copies ewcms's default-site/theme/ into a new site)
ewcms.config.mjs     ← the site's folders
functions/api/contact.js ← one line: export { onRequestPost } from 'ewcms/functions/contact'

— in ewcms —
bin/ewcms.mjs       ← the ewcms command (src/cli/cli.mjs: dev, build, check, …)
vite.js             ← the Vite preset (ewcms/vite)
default-site/            ← what ewcms dev copies into a folder with no site (only what is missing): the same layout as the site (content/, theme/, public/, functions/, ewcms.config.mjs, package.json, empty media/ and widgets/)
default-site/content/    ← the default site site's content: Home (a short guide), About, 404; empty templates/ and sources/ folders, no images
src/cli/            ← the command, its build pipeline and images (Node)
  cli.mjs           ← the commands
  engine.mjs        ← where the engine is; %EWCMS% / /@fs/ paths to its files
  locate.mjs        ← which ewcms runs a site's commands (EWCMS_ENGINE, the workspace's, its own)
  resolve-hook.mjs  ← the site's own ewcms/… imports load the running engine's files
  term.mjs          ← ASCII output where a terminal isn't UTF-8
  site-config.mjs   ← ewcms.config.mjs and its defaults (loadSiteConfig)
  site-widgets.mjs  ← a site's own widget types (ewcms.config.mjs widgets)
  content.mjs       ← loads content/en/<folder>/*.json and strings.json + media manifest (Node)
  images.mjs        ← media/ → public/media/*.webp sizes + .generated/media.json
  image-variants.mjs ← the webp sizes (sharp), for images.mjs and r2.mjs
  r2.mjs            ← editor uploads: resized, stored in Cloudflare R2, listed in images.json
  vite-plugin-static-site.mjs  ← the "static site builder" (dev render + build prerender)
  check-links.mjs   ← ewcms check --links: every internal link in dist/ points at a file
src/functions/      ← Cloudflare Pages Functions
  contact.js        ← the contact form's Cloudflare Pages Function (emails via Resend; contactHandler(options))
  contact-dev.mjs   ← the dev server's POST /api/contact (the same handler, logs instead of sending)
scripts/            ← this repo's own tooling, not the engine
  hooks.mjs         ← postinstall: the git hooks (an ewcms checkout only)
  mock.mjs          ← bun run mock: screenshots of sandbox/mocks
  mock-serve.mjs, mock-push.mjs, mock-api.mjs ← the mock sandbox's server, upload and list/delete API
  stylelint-editor-rules.mjs ← the editor's local stylelint rules
  test-layout.mjs, grid-helper.mjs, load-ui.mjs ← shared test helpers
test/
  *.test.mjs        ← the unit tests (bun test); helpers/ has the Bun plugin that compiles *.svelte.js,
                    and temp-dir.mjs (tempDir: temp folders that are removed after the test file)
  fixtures/         ← site-a, site-b, and index.mjs
sandbox/            ← editor UI mock builder at /sandbox/ (kit/, viewer; mocks/ is local, git-ignored): bun run mock:serve
src/
  render/           ← isomorphic templates (no Node APIs, run at build time AND in a browser)
    routes.js       ← list of pages, from the files in content/en/pages/
    render.js       ← renderRoute(route, content) → { head, body }
    helpers.js      ← html``, esc(), img() with srcset/LQIP, accent colors
    is.js           ← isObject, isExternal (a leaf module: anything can import it)
    files.js        ← the content files by kind, VERSION, contentFromFiles
    validate.js     ← checkContent: what the build and Save refuse
    defaults.js     ← default values, left out of saved files
    schemas.js      ← sources' schemas (properties of their items)
    seo.js          ← titles, descriptions, canonical, Open Graph
    redirects.js    ← redirects.json → _redirects, moved items
    hrefs.js        ← links to pages, items and anchors
    backdrop.js     ← a page's image backdrop
    layout/         ← sections and widgets on the square 120-column grid, real rows, ids (see "Layout")
    widgets/         ← the widget registry: every widget type (see "Layout")
    shell/          ← the page shell: layout, header/menu, footer (its sections), partials
  client/           ← browser code
    main.js         ← boot: menu, router, per-page mount
    router.js       ← SPA navigation over the prerendered HTML
    theme.js        ← the accent color
    scroll.js       ← native scroll and ScrollTrigger
    anim/engine.js  ← reads content/animations.json, wires every [data-anim]
    anim/types.js   ← animation types (reveal, split, parallax, scatter, …)
    modules/        ← real rows, card hover, misc
    ui/             ← menu (click-only)
    styles/         ← SCSS: the core (tokens, base, backdrop, layout, text) and the chrome (glass, header, menus, curtain, footer); main.scss bundles them with the widgets' style.scss and the site's theme
  editor/           ← the visual editor app (any page + ?edit), dev server only, never built or shipped
    store.js        ← in-memory content copies, dirty state, undo/redo, rebase
    main.js         ← the controller: store, preview, overlay and UI wired together, saving and loading
    keys.js         ← every keyboard shortcut (the editor's and the preview's keys, in one place)
    areas.js        ← the editor's areas (Pages, Media, Sources, Theme, Animations, Site settings, History): the one list each opens from
    preview-runtime.js ← talks to the site inside the iframe (text overrides, selection, replay)
    preview-edit.js ← a text edited in place in the preview (plain and rich, its link box)
    preview-pointer.js ← the preview's clicks, double clicks and presses (to the editing, then the overlay)
    overlay.js      ← the preview's layout layer: what shows, the pointer's dispatch, the one draw loop (its parts below, on one state)
    overlay-drag.js ← one widget moved or resized (snapped to the cells, auto-scroll, Esc)
    overlay-select.js ← several widgets moved together, the arrow keys' nudge, the selection box
    overlay-links.js ← the link lines and gaps, a top circle dragged onto another widget's bottom one
    overlay-rows.js ← a Custom section's bottom edge dragged (its rows)
    reveal.js       ← reveal() and locate(): scroll into view when out of view, or Locate to its top
    data/           ← the data layer: createLocalDataLayer() loads, saves, checks the status and publishes through the dev server
    source.js       ← the other dev-server calls (drafts, renders, page, template and media ops, uploads)
    svelte/         ← the editor UI (Svelte 5): panels, fields, modals
    lib/            ← small editor helpers (pointers, diff, format, show-value, dialog, editor-url)
    server/         ← Node editor endpoints, not the browser app
      editor-server.mjs ← dev-only: content / save / draft / render / status / upload / media / pages / publish (localhost only)
      local-data-layer.mjs ← the data layer on disk: the content files, Save, git status and Publish
      local-upload.mjs  ← uploads without R2 keys: saved in media/, resized at once
      git-env.mjs       ← git's environment without a hook's GIT_DIR & co. (Publish)
      update.mjs        ← the editor's update notice: /__editor/update
    index.html      ← editor shell (served by `bun run dev` for ?edit only)
index.html          ← HTML shell (a site may keep its own) with <!--ssr-head--> / <!--ssr-body--> markers
```

**Content shape.** Every content file is a JSON object whose first key is `"version": 1`, the
shape version (`VERSION` in `src/render/files.js`; the build and Save refuse anything else). A file
whose data is a list or a map keeps it under one key next to it: a source's `"items"`,
redirects.json's `"redirects"`, images.json's `"images"`. A change of shape bumps the version and
converts the content in the same commit.

**Item ids.** Every stored id has a three-letter prefix (`sec-`, `wdg-`, `tpl-`, `itm-`, `pag-`).
Every source item has a stable `id` (`"itm-k3x9"`: `itm-` and 4–12 lowercase letters or
digits, unique in its source; given once, never changed; the editor's Add makes one): widgets
and links point at items by it; its `slug` is only its URL and can change. A `cover` is the path
of one of the item's own images (empty: the first). Prefixes that aren't stored ids (the header
dropdown's `dd-` DOM ids, the `rc-` role-color classes, the `x-` site widget types) stay as they
are.

### Build / prerender ("SSR but static")

`vite-plugin-static-site.mjs` is the whole builder (~200 lines):

- **dev**: a middleware renders any HTML request from the `content/en/` JSON files with `src/render/render.js`
  (through Vite's SSR loader, so template edits reload instantly). Unknown URLs get the 404 page.
- **build**: Vite bundles the client from `index.html` (hashed JS/CSS). Then, in `closeBundle`,
  every route from `routes.js` is rendered into that shell and written to
  `dist/<route>/index.html`, plus `dist/404.html`, `sitemap.xml`, `robots.txt` and `_redirects`.

Every page is real, crawlable HTML with its own `<title>`, description, canonical and Open Graph
tags, and works with JavaScript disabled.

### SPA behaviour

`src/client/router.js` intercepts internal link clicks, fetches the target's prerendered HTML
(prefetched on hover), runs the page-leave transition (a curtain showing the destination's
name; its text, `curtainText`, lives in the page's file `pages/<page>/index.json` or in the
item in `sources/`: missing, the page's title; `""`, no label. The curtain's timing is the
site's alone (animations.json, with the page fade: the editor's Animations > Page
entrance); a page's `transition` is only `{ "curtain": "off" }` (no curtain: a page fade; the
page's Motion > Page entrance card: Curtain site default / off), on its `[param]/index.json` for every item page; missing: the site's curtain),
swaps `<main data-router-view>`, updates
title/meta/history, scrolls to top and re-mounts animations and page modules. Each page's tweens, ScrollTriggers, SplitTexts and listeners live
in one `gsap.context` and are reverted on leave. If anything fails it falls back to a normal
page load.

### Content

Content is split by kind, so a file name never means two things (a page called `site` and the
site settings can live side by side):

| file                                 | what                                                                                                                                                                                                                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/header.json`                | the **menus**: the header (nav pill, dropdowns, phone menu; see "Menu")                                                                                                                                                                                                                                           |
| `content/footer.json`                | the **footer**: `{ version, sections }`, sections and widgets exactly like a page's, under every page (see "Footer")                                                                                                                                                                                              |
| `content/en/strings.json`            | UI text of the templates: the menu button labels (`header.menu`, `header.close`)                                                                                                                                                                                                        |
| `content/site.json`                  | name, the **SEO defaults** (`title`, `titleTemplate`, `description`, `ogImage`, `url`, `robots`, `lang`; see "SEO"), **custom code** (`customCode`: `{ headEnd, bodyEnd }`, each `{ html, needsConsent }`, see "Custom code"), optional **cookie banner** (`cookieBanner`, `cookieBannerText`, see "Cookie banner"), `forms` (where contact forms send, see "Contact form"), socials, email, `jobTitle` / `country` (structured data on home)                                            |
| `content/theme.json`                 | the **theme's values** (Theme area): `color` (`brand`: `--brand`, `themeColor`: the theme-color meta; `#rrggbb`, `scheme`: the color-scheme meta; `dark`, `light`, …), `typography` (the text styles' sizes, see "Type scale"), `layout` (contained width, space between sections). Optional: left out, the theme's `tokens.scss` defaults |
| `content/animations.json`            | **every animation** (see below)                                                                                                                                                                                                                                                                                   |
| `content/en/pages/index.json`        | home: its `sections` of widgets (the hero first: the big name, its text and the **scattered hero images**, position `x/y/w` in %, `phone` over them (`{ x?, y?, w? }`, `null`: hidden on phones), `depth`, `layer` back/front), curtain text                                                                      |
| `content/en/pages/<page>/index.json` | the other pages: their `sections` of widgets (see "Layout"), curtain text, `meta`: its title, description, share image, `noindex`, canonical (see "SEO"), no per-page `customCode` (Custom code is site-wide, see "Custom code")                                                                                                                                                          |
| `content/en/synced/sy-<id>.json`     | a **synced section**: `{ version, kind: "synced", name, sections: [one section] }`, shown on every page that holds a reference to it (see "Synced sections") |
| `content/en/sources/people.json`     | models: `id`, `slug`, `title`, role, `body`, location, `accent`, `cover` (the path of one of its images), `images[]` (image paths)                                                                                                                                                                                |
| `content/en/sources/places.json`     | places, same shape                                                                                                                                                                                                                                                                                                |
| `content/en/sources/projects.json`   | projects: title, type, year, body, url, image; `linkOut: true` makes the menus link straight to its `url`                                                                                                                                                                                                         |
| `content/redirects.json`             | **redirects** from old addresses: `[{ "from", "to", "status"? }]` (see "Redirects")                                                                                                                                                                                                                               |
| `content/images.json`                | the **image library**: every image's `alt`, `credit` (`{ name, url?, source?, license? }`) and optional `focal` (`{ x, y }`, 0–100), keyed by media/ path or R2 key (`{ "people/noor-vermeer/01.jpg": { "alt": "…" } }`) and the sizes of images uploaded to R2; written by the editor's Media window and uploads |

| `content/en/pages/photography/people/[person]/index.json` | the people pages: `main` (the id of its main widget, whose source decides which pages exist), then sections and widgets like any page; see "Pages and URLs" and "Widget sources" |

Add a person: drop images into `media/people/<slug>/`, add an entry to `sources/people.json`, done.

Routes, menu, dropdowns, grids and sitemap update automatically.

### Sources & schemas

A source is `content/en/sources/<id>.json`, an object (not a bare array): its items under
`"items"`, each with its own `id` (`itm-` and 4–12 lowercase letters or digits, see "Item ids"):

```json
{
  "version": 1,
  "items": [
    { "id": "itm-k3x9", "slug": "noor", "name": "Noor", "role": "Model" },
    { "id": "itm-7m2q", "slug": "sam", "name": "Sam" }
  ]
}
```

Each list in `content/en/sources/` can have a schema next to it, `<id>.schema.json`
(`people.schema.json`): what an item has, in a small format of its own (not JSON Schema),
shaped like the widget registry's settings (`src/render/schemas.js`):

```json
{
  "label": "People",
  "title": "name",
  "slug": "slug",
  "properties": [
    { "key": "slug", "label": "Slug", "type": "text", "required": true, "help": "The page URL" },
    { "key": "name", "label": "Name", "type": "text", "required": true },
    { "key": "role", "label": "Role", "type": "text", "width": "half", "list": true },
    { "key": "year", "label": "Year", "type": "number", "width": "half" },
    { "key": "images", "label": "Images", "type": "images" }
  ]
}
```

- `title`: the property that names an item (the editor's lists, page titles, `<name> | People`);
  `slug`: the property with its URL slug (`/photography/people/<slug>/`; empty: the title, slugified).
- `type`: `text`, `multiline` (lines), `number`, `image` (a `media/` path or R2 key), `images`
  (a list of image paths), `link` (a link object like every other link: `{ "href": "/path/" }`, `{ "page" }` or
  `{ "item" }`; `""` for none), `choice`
  (one of `options: ["a", "b"]`), `boolean`, `date` (`YYYY-MM-DD`). The same names as a
  widget's setting types: one list, `src/render/property-types.js`.
- `width: "half"`: two half properties next to each other share a row in the editor (one column
  when the panel is narrow); `required`, `help` (a hint under the field), `list` (shown under
  the name in Sources' item list).
- Keys a schema doesn't name are kept as they are, not edited or checked (`transition`).

**Checks.** Save and `bun run build` check every source against its schema: required values,
types, choice options, links, dates, valid unique slugs, and images that exist (in `media/` or
`content/images.json`). Save writes nothing and shows the problems
(`content/en/sources/people.json: item 1: "Name" is required`); the build stops with the list.

**No schema?** A source without one still works: its schema is inferred from its items, one
type per property across all of them (numbers, true/false, lists of images, media paths, text with
line breaks or over ~80 characters as `multiline`, text under ~24 characters as half width;
objects and mixed values are left out). The title is `name`, else `title`, else the first text
property; the slug is `slug`. Write a schema file to give properties labels, order, help and checks.

The editor uses the schema everywhere: Sources' fields (labels, widgets, widths,
help), the item names and list lines, the slug field, a new item's empty properties; the Content
tab's labels and widgets for source properties. Schema files are not sources: pickers and Sources don't list them. A new source is a new `<id>.json` (with its schema) by hand.

> ⚠️ **Placeholder content.** The two people (_Noor Vermeer_, _Daan Okafor_), the two places and
> the two DIY projects are placeholders (`"placeholder": true`, shown with a "Placeholder" tag).
> Their images are free Unsplash images (Unsplash License); photographer and source URL are
> each image's `credit` in `content/images.json` and shown as a credit in the album view. Replace them with
> real shoots. The email `hello@eeliyarasta.com` is a placeholder too.
> Pages of items with `"placeholder": true` get `noindex` and are left out of `sitemap.xml`;
> remove the flag (or set it to `false`) when the item is real.

### Layout

Every page is an ordered list of **sections**, `sections` in its file (a `[param]/index.json` too), and
every section is a grid of **widgets** (`src/render/layout/`):

```json
{
  "id": "sec-k3x9",
  "name": "Our people",
  "height": "half",
  "widgets": [
    {
      "id": "wdg-7qpa",
      "type": "text",
      "body": [
        { "style": "label", "text": [{ "t": "Photography / People" }] },
        { "style": "title", "text": [{ "t": "People " }, { "property": "people" }] }
      ],
      "layout": { "base": { "col": 1, "span": 120, "row": 1 } }
    },
    {
      "id": "wdg-2fq0",
      "type": "image",
      "src": "people/noor/01.jpg",
      "size": "aspect",
      "aspect": "4:5",
      "layout": { "base": { "col": 61, "span": 60, "row": 4, "rows": 20 } },
      "layer": 1
    },
    {
      "id": "wdg-c4pt",
      "type": "text",
      "body": [{ "style": "title", "fit": true, "text": [{ "t": "Noor, Amsterdam 2026" }] }],
      "layout": {
        "base": { "col": 61, "span": 40, "row": 26, "link": { "to": "wdg-2fq0", "gap": 1 } },
        "phone": null
      },
      "scale": true
    }
  ]
}
```

- **The grid (square):** **120 columns** and **real rows**, all
  one size, `--cell`, so **every cell is exactly square**, with no gaps either way (leave empty
  cells between widgets for a gutter: 2 cells ≈ 23px at 1440px). `src/client/modules/rows.js`
  measures each section's content width on load and sets `--cell` = width / 120 on it, floored
  to 1/64px (the browser's layout unit, so a column and a row lay out to exactly the same size;
  the under-2px left over is centred, `justify-content: center`); a ResizeObserver on every
  section and the window's `resize` keep it current (rAF-throttled, the resize itself at once).
  Before that runs (and without JS) `_layout.scss` uses `calc((100vw - 2 * var(--pad)) / 120)`
  (`100vw / 120` full width), within a fraction of a px of the measured cell; not container
  query units, because a size container would trap the fixed and fullscreen widgets. At 1440px
  a cell is 11.375px (12px full width), at 800px 6.3px. Rows never grow: every widget spans a
  whole number of rows; when its content needs more, it spans more (see Real rows below), so
  text never spills out. The old `rowHeight` is ignored. On phones the grid has **60 columns**
  (below).
- **A section:** `height` is `custom`: exactly `rows.min` rows of square cells (1–999, only
  with `custom`), its widgets at their rows **from the top** (not centred), so the rows below
  the last widget are empty space under it; never shorter than its content (when a widget
  grows, the section is its content's rows, the empty rows don't stack on top). Phones can
  have a height of their own, `phone.height` (any of the five, set only in the editor's phone
  preview, where a reset beside it goes back to following the desktop); unset, the desktop's.
  When the phone height is custom its rows are `phone.rows.min`, or else (the desktop custom
  too) half the desktop rows, rounded up, the way a widget's desktop area is halved there.
  `width` is shared. In the editor a
  line on its bottom edge drags its rows (the phone's in the phone preview, never below its
  content), and a widget dragged or resized past its bottom makes its rows its content's
  (they only grow that way: moving the widget back up leaves empty rows). Or `height` is a **minimum** with the rows
  centred: `auto` (default: its content, i.e. its rows),
  `third`, `half` or `full` (at least 1/3, 1/2 or all of the screen's height: `min-height`
  33.333svh / 50svh / 100svh; a custom one `.sec--h-custom`, its `--rows` at least
  `--minrows`, `--mminrows` on phones, kept so by `rows.js`). Its rows are always down to its lowest widget (uniform square
  cells, no row count of its own); when the section is taller than them they are **centred
  vertically** (`align-content: center`), and content taller than the minimum makes the
  section taller. `width` is `contained` (inside the page's side margins, `--pad`) or `full`
  (edge to edge); `enabled: false` turns it off: the public page leaves it out, the editor's preview
  renders it hidden (so the switch shows it again at once). A section has **no space of its own
  above or below**: the space between sections is the site's (**Space between sections**, below),
  and more above one section is empty rows (cells: a widget placed lower leaves rows above it),
  so it scales with the width like everything else (the side margins, `--pad`, stay). An old
  section's `sectionSpace` / `sectionSpacePhone` is a gone key: `ewcms check` warns, the render
  ignores it.
- **A section's background image** (`"background": { "image": "places/x/01.jpg", "fit":
  "contain", "shade": 30, "place": "left top" }`, the section pop-up's Style tab;
  `src/render/layout/background.js`): an image under its widgets, edge to edge. `fit` is `cover`
  (default: it fills the section, cropped), `contain` (all of it; the role colors' Background fills
  the rest) or `repeat` (tiles, each `tile` % of the section's width, 5–100, default 25; only with
  `repeat`). `shade` (0–100, default 50) is a veil of the section's role Background over it,
  `color-mix` rather than opacity, so the widgets keep their full strength; `place` (one of the
  nine places, default `center`) is the part kept in view (cover), where it sits (contain) or
  where the tiles start (repeat). Defaults are left out on save, and so is a background without an
  image; a section without one is as before.
- **Space between sections** (`content/theme.json` `"layout": { "sectionSpace": 8,
  "sectionSpacePhone": 4 }`, Theme › Layout, 0–999 grid rows): padding above every section, that
  many of its cells, except the first visible one of a page (it already starts under the header);
  the first footer section uses it too. Unset or 0: none. On phones an unset `sectionSpacePhone`
  is the desktop count; its 0 is none on phones. The same for every section (no per-section
  setting).
- **Contained width** (`content/theme.json` `"layout": { "containedCols": 115 }`, Theme › Layout, 60–120):
  a contained section is that many columns of the full-width grid's cell (window width / 120)
  wide, centred, and never nearer the window's edges than the side margins (`--pad`). Its
  content is still the 120-column grid, its cells smaller, so widgets keep their columns and a
  narrower setting scales the layout down like a narrower window (rather than N columns of the
  full-width cell, which would cut off widgets placed past column N). The default, 115, is the
  look before the setting (up to 1920px the margins are the narrower; wider, 115/120 of the
  width). Theme › Layout shows the resulting px at 1280, 1366, 1440, 1536 and 1920 wide, and the
  preview follows as you type. Phones: the full 60-column grid inside the side margins. On the
  page it is `--contain` on `:root` (only when not the default), read by `_layout.scss`
  (`--cpad`); `src/render/layout/contain.js`.
- **A section's name (its anchor):** optional `name`, slugified into the section's HTML `id`
  (`"Our People"` → `id="our-people"`), so `/page/#our-people` links to it. It lands just below
  the fixed header (`scroll-margin-top: var(--header-h)`), with native scrolling, on a link on
  the same page (the router's `router:hash`: a smooth scroll, a jump with reduced motion) and
  when the page opens with the hash: `src/client/modules/anchors.js` keeps the section in place
  for a moment while `rows.js`, fonts and images settle the layout above it (until you scroll).
  Validation: the name's slug must start with a letter (a number is an album image's hash), not
  be one of the page's own ids (`main`, `portal`, `page-curtains`, `theme-vars`,
  `phone-menu`), and be unique on the page; a clash with another id on the rendered page (a
  project row's slug, say) is a build warning (`[anchors]`). Without a name: no id.
- **A page** has no grid setting: the page grid is always 120 columns (a `grid` key is
  refused).
- **A widget:** its `type` and content (below), `layout` (below), `layer` (a whole number:
  its layer when widgets overlap, higher in front; the **Layer** buttons; `z` is refused), `size`, `scale` (Text widgets: Shrink to fit, below) and an optional `motion`
  (`{ "animation": "fade-scrub", "start": "top 70%" }`: an animation from the library plus its own
  timing, see Animations).
- **Size** (`size`): `auto` (**default**: as tall as its content), `aspect` (its width, from its
  columns, × `aspect`: a preset (`ASPECT_PRESETS` in `src/render/layout/index.js`) or any `"w:h"`; images fill it, cropped
  (`object-fit: cover`)) or `rows` (exactly its `layout.base.rows`, fixed). An aspect or auto
  widget spans the rows its height needs at the page's width. Only `aspect` and `rows` widgets
  store `rows`; an auto widget's rows are never stored: the page's script measures them (before
  it runs an auto widget spans one row).
- **Layout** (`layout`, `src/render/layout/grid.js`): `{ "base": { col, span, row, rows?, link? },
"phone"?: { …the same keys… } | null }`. `base`: its area on the 120-column grid
  (first column 1–120, columns, first row; without a layout it is full width in row 1), and its
  `link`. `phone`: only what changes on phones, over what it would show there (its
  base area halved, its base link with the gap halved); `null`: hidden on phones. A Rows or
  Aspect widget's phone area may leave its `rows` out (it got the area while it was Auto): they
  are its desktop box at its phone width (Rows) or its desktop rows halved (Aspect); the editor
  writes them whenever it writes the section.
  The same rule as hero images (`x/y/w` plus `phone`).
- **The navbar** (v0.1.19): a page's first section starts at the very top of the page (its
  background and preset height run behind the fixed header), but its grid starts below it: row 1
  begins at the navbar's bottom edge (its `padding-top: var(--nav-h)`), so no widget sits under
  the navbar, in the editor (grid, drag and resize, link circles) as on the site. `--nav-h` is
  the header's real height (`[data-header]` when it is fixed or absolute, else 0), measured by
  `src/client/modules/navbar.js` on load and when the header or window resizes (each
  breakpoint); `--header-h` before that (header.json `rows`, see "Menu", else the theme's). A theme's first-section widgets (hero,
  album) no longer add the header's height themselves. Other sections are unchanged.
- **Free widgets and links** (`src/render/layout/links.js`): widgets are **free**: each stays at
  the row it was placed on whatever the widgets above it do, and widgets may overlap (`layer` orders
  them). A widget can **follow** another widget of its section instead,
  `layout.base.link`, `{ "to": "wdg-2fq0", "gap": 1 }`: its top is that widget's bottom plus `gap` cells
  (negative: they overlap, e.g. a caption over an image's bottom edge), so when the leader grows
  or shrinks (text wrapping at another width, an aspect image) its followers move with it, and
  theirs with them. One leader per widget, any number of followers per leader, chains; no loops
  and no links to another section (validation rejects both, and a link to a widget that isn't
  there). A new widget starts out following the widget it lands flush under (the editor adds it below the others, or moves it to another section); with nothing flush above it, it is free. Gap 0 means the edges
  touch: the editor writes that link when a widget is added, placed or resized flush under another
  (overlapping columns), never when a page is loaded (`src/render/layout/auto-follow.js`).
- **Real rows** (`src/render/layout/flow.js`, applied by `src/client/modules/rows.js`): on the
  page, every auto or aspect widget is measured (its content, or its width × ratio) and spans the
  whole rows that needs (a fixed-rows widget keeps its rows). Then the links are resolved in their
  order (a leader before its followers): a follower's first row is its leader's last row now + 1
  - its gap (at least row 1); free widgets stay at their stored row. The section has the rows its
    lowest widget reaches now. This runs in the
    same measure pass as `--cell`: when the page mounts, at once on a window resize (and again on
    the next frame), when a widget's content changes size (ResizeObserver: images, fonts) and when
    the editor changes a layout; it sets `--fr` / `--frs` on the widgets and `--frows` on the
    section, over the stored `--r` / `--rs` / `--rows` (the phone grid's likewise). Links reach the
    page as `data-link="<id> <gap>"` and `data-mlink` (the phone's) on the widget. In a section
    with a minimum height a widget that fits in it gets the whole rows that fit (rows stay square, so up to a cell
    short; its content is still screen-high), centred. Without JavaScript the stored areas apply
    as they are (the editor keeps a follower's stored row at its leader's stored bottom + gap).
- **Text sizes** (`src/render/layout/type.js`): by default each line of a Text widget has its
  style's normal size from the stylesheets (`_text.scss`, the same at any widget width; no cap
  by the widget's width any more). Two things change that, both worked out live by
  `src/client/modules/fit.js` (on load, when the widget's width changes, a fixed-height
  widget's height too, and on every edit, at most once a frame; the height it gives an Auto
  widget is not a change, so no loop):
  - **Full-width line**, a line's `"fit": true` (any style; `[data-fit]` on the page): that line
    alone fills the widget's **width**, on one line (its own `--tkf` over its style's size in
    cells; never by its height). The other lines keep their style's size.
  - **Shrink to fit**, the widget's `"scale": true` (off by default; `.wgt--scale`): the whole
    text is laid out at its normal sizes at the widget's width, then scaled down as one
    (`--tks`, the text body's zoom, at its laid-out width `--tkw`), until it fits the
    widget's width (a word wider than it no longer breaks) and, with a fixed height (Rows,
    Aspect), its height. Same line breaks and proportions; shrink only. A full-width line still
    fills the width.

  A fit line starts from its style's size in cells of the 120-column grid (`--ts-<style>`,
  `_tokens.scss`: title 19, heading 3, subheading 2, statement 5, paragraph 1.4, label 1,
  small 1.05); its own factor scales that to the width, so it is only a starting point.

  **Type scale** (`content/theme.json` `typography`, Theme › **Typography**; `src/render/layout/type.js`): each
  style's usual font size grows with the window between `min` and `max` (px; equal: fixed),
  with a line height `line` (× the size): `{ "heading": { "min": 38, "max": 104, "line": 0.92 } }`.
  Each left out is the theme's (`--type-<style>-min`, `-max`, `-lh`: the site's
  `theme/tokens.scss`, the default site lists them; unset, the engine's in `_tokens.scss`; used by
  `_text.scss`); what `theme.json` sets goes on the page's `:root`, so it changes the preview
  and the built site, never the editor. Defaults: title 72–250 / 0.82, heading 38–104 / 0.92,
  subheading 22–36 / 1.15, statement 30–72 / 1.06, paragraph 16 / 1.75, label 11 / 1.55,
  small 12 / 1.5. On a phone (≤ 480px) the Title and the Heading take a size with the width instead,
  capped at their max (it may go under the min): `--type-title-phone` (13vw) and
  `--type-heading-phone` (10vw), theme tokens. The card lists the styles with their tags (Title · H1 … Small · P), one row of
  Min, Max and Line each (empty: the theme's, as the placeholder), and the preview follows as
  you type (no reload). **Preview** shows the type specimen (the dev server's `/__type/`,
  `src/render/layout/type-specimen.js`, never built): one full-width section of an auto-height
  Text widget per style, each following the last; the button reads **Close preview** and goes
  back to the page you were on, as does opening another area. The old cell-based `typography` is
  refused (`"typography" is gone`).
  In the editor: the toolbar's **Full-width line** icon (edit mode, after Style: the caret's line)
  and the **Shrink to fit** switch in the widget's pop-up (Layout tab, after Placement; also a
  toolbar shortcut after Auto height). A type opts in through its definition: `fitWidth: true`,
  `scaleToFit: true` (the Text widget; `src/widgets/index.js`).

- **The widget pop-up** has two tabs, the same for every widget: **Content** (source,
  settings, texts) and **Layout** (what its type's definition supports, in order: Size Auto /
  Rows / Aspect, Layer, what it follows, the **Content box**, Placement, Shrink to fit;
  `src/editor/widget-layout.js` `layoutParts`). The last tab picked is kept for every widget
  (browser-side, with the page tabs). The Content box is **Contain / Cover** on an image and
  **Fit / Fill** on a button (saved as `box`: `fit` / `fill` either way). Auto height and Shrink
  to fit have a toolbar shortcut that writes the same key through the same code.

- **Phones** (below 760px): every section is a **60-column** square grid (`--cell` = width /
  60, ~6px at 390px; its rows `--mrows`). Nothing stacks: a widget without a phone area of its
  own shows its **desktop area halved** (columns and rows, rounded to the cells it covers:
  `grid.js` `halfArea`), so a phone starts as the desktop layout scaled down, and its desktop
  link comes along with the gap halved. A widget's `layout.phone` changes that:
  `{ "col": 1, "span": 60, "row": 1, "rows": 20, "link": { "to": "wdg-…", "gap": 2 } }`: its own
  phone area and its own phone link (desktop and phone links are separate once it has a phone
  area). Why 60: half of 120, so halving is exact; 120 columns on a 390px screen
  would be 3px cells.
- **Ids:** every stored id has a three-letter prefix. Every section and widget has a stable id
  (`sec-…`, `wdg-…`), given once when it is made (`src/render/layout/ids.js`) and kept when it
  moves or changes. The editor finds them in the preview by it (`data-sec`, `data-widget`, dev
  only). `dd-`, `rc-` and `x-` aren't stored ids, so they stay as they are.
- **CSS:** positions are CSS variables on the elements (`--rows --mrows` on a section, its
  height preset a class: `.sec--h-third`, `.sec--h-half`, `.sec--h-full`,
  `--c --s --r --rs --z --ar --tk` and
  `--mc --ms --mr --mrs` on a widget), links as `data-link` / `data-mlink`, size and scaled text
  as classes (`.wgt--aspect`, `.wgt--auto`, `.wgt--scale`), laid out by
  `src/client/styles/_layout.scss`. Widgets carry no outer spacing of their own, and neither do
  sections (above and below): empty rows are the space.
- **Validation:** Save and the build check the layout (ids, enums, whole numbers, a widget
  ending by column 120 (60 on the phone), links within their section to a widget that is
  there and without loops, `scale` on Text widgets only (a widget's `fit` is refused: a line's now), `type` styles (min not over max), no id twice on a page,
  section names unique on their page and valid anchors (above), no section `aspect` /
  `spacing` / `mobile` / `rows` / `align`, which are gone) and each widget against its type (strings, lists,
  config values). An unknown widget type isn't an error: it logs a build warning and is skipped.
- **Bindings:** a widget's setting can show a source item's value instead of its own (below).

**Widgets.** The widget types live in **one registry**, `src/widgets/` (`index.js` explains the
shape): the build renders with it, and the editor reads it for each widget's settings and config
and for **Add widget**. A type is `{ type, label, icon, settings, config, defaults, render(data,
ctx, widget) }`; `list` makes it show a list of items, `item` skips the widget when it has no item.
Which items a widget shows is its `source` (see "Widget sources"). A widget's content
sits next to its type, how it works under `config` (`enabled`: on/off, `false` leaves it out of the
public page as a section that is off, the editor's preview keeps it hidden; look, …):

| type     | what                                                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `text`   | rich text: `body` lines (see "Text widget"); `place` top to bottom (`top` / `center` / `bottom`)                                                                                                                         |
| `image`  | one image (`src`) with an optional `caption`; in an Aspect or Rows widget its `box` (`fill`: cover / `fit`: contain) and `place` (one of nine, `left top` … `right bottom`)                                              |
| `button` | a button: `label`; config `link` (see Links), `textOverflow` (`clip`, the default: one line, cut at the widget's edge / `wrap`: more lines); `box` (`fit`: hugs its label / `fill`: the whole widget) and `place` (nine) |
| `form`   | a contact form (see "Contact form")                                                                                                                                                                                      |
| `hero`   | the home hero: `title` (one word per line), `eyebrow`, `body`, scattered `images`; as tall as its widget (Rows / Aspect), Auto: its section's preset height under the navbar                                             |
| `list`   | **list**: its source's items, each with a template (`config.template`: a preset such as `preset:card` or `preset:plain`, or a site template `tpl-…`); `columns`, `gap`, `phoneColumns`                                     |

- **Text widget** (`src/render/text.js`): `body` is a list of lines `{ style, list?, text: [runs] }`; a
  style (title, heading, subheading, statement, paragraph, label, small: the site's type scale)
  is a whole line's. Runs: `{ t, marks?: ["b","i"], link? }` text, `{ property, format? }` an
  item's property (from the widget's source, filled at build time; a source's name that isn't a
  property is how many items it has). Rendered to escaped HTML; the page's title is its first Text widget's title line.
  A line with `"list": "bullet" | "number"` is a list item (its style stays): on the site a run
  of items with the same list is one `<ul>` / `<ol class="ts-list">` of `<li>`s; while edited
  every line stays one element with `data-list`. The marker is CSS (`_text.scss`: a dot or a
  counter from 1 each run, currentcolor at .6, a 1.6em hanging indent, .4em between items).
  Edited only in the preview (double-click it): the widget toolbar's style, Fit (an icon), the
  two list buttons, B, I, link and + Property act on the caret's line or the selection. Typing
  `- ` (or `* `) or `1. ` at a line's start makes it an item; Enter continues the list, Enter on
  an empty item ends it, Backspace at an item's start takes its list off. Pasted HTML lists
  become list lines.
- **Item pages:** a `[param]/index.json`'s widgets render once per page it builds. A widget From
  URL shows the items matching that page's address (a List with a template is the usual main
  widget: its items, title and body come from that match).
- **Animations:** a widget's `motion` picks its animation (a new widget gets its type's default
  from the registry, e.g. text `lines-up`, image `image-reveal`, grid `grid-reveal`). Composite
  widgets (hero) keep `data-anim` **elements** inside them
  for their own pieces (see Animations).
- **A new type:** add it to a file in `src/widgets/` and to `WIDGET_TYPES` in `index.js`
  (and its styles); the editor shows it with no editor code.

### Custom widgets

Built-in widgets live in `src/widgets/<type>/index.js`, one module each (always on). A site
can add its own the same way: a folder with an `index.js`, listed in `ewcms.config.mjs`:

```js
export default { widgets: ['./widgets/quote'] };
```

```
widgets/quote/
  index.js     the definition (default export), required
  style.scss   its look, optional: bundled with the site's CSS
  client.js    optional: `export default (el) => cleanup?`, run on each `.wgt--quote` on a page
```

`index.js` default-exports a definition like a built-in's:

```js
import { html, esc, lines } from '#widget-api'; // the core's render helpers

export default {
  type: 'quote', // a-z, 0-9, -; not a built-in's
  label: 'Quote',
  icon: 'quote-left', // Font Awesome name (Add widget modal, outline)
  line: 'A pull quote and who said it', // the modal's description
  settings: [
    { key: 'quote', label: 'Quote', type: 'multiline' },
    { key: 'author', label: 'Author', width: 'half' },
  ],
  renderOnChange: ['quote', 'author', 'config.size'],
  config: [
    {
      key: 'size',
      label: 'Size',
      type: 'select',
      options: [
        ['', 'Normal'],
        ['large', 'Large'],
      ],
    },
  ],
  defaults: { quote: 'Something worth repeating.', author: 'Someone', config: {} },
  check: (w) => [], // optional: extra content problems
  warn: (w) => [], // optional: things `ewcms check` tells without failing (a leftover key)
  render: (data, ctx, widget) =>
    html`<figure class="quote">
      <blockquote ${widget.ed('quote', 'multiline')}>${lines(data.quote)}</blockquote>
      <figcaption ${widget.ed('author')}>${esc(data.author)}</figcaption>
    </figure>`,
};
```

That's all: the registry (`registerWidgets` in `src/widgets/index.js`) adds it next to the
built-ins for the prerender, content validation (its `settings` types and `check`), and, through
`virtual:site-widgets`, the editor: the Add widget modal, the inspector (from `settings`/`config`),
Motion and the widget/layout toolbars need no code of their own. Every type must declare
`renderOnChange` (the keys whose change needs a server render: a setting's key, or `config.<key>`).
An empty list `[]` is valid: nothing re-renders (the editor writes texts and in-place values
itself). A type with no list is not registered: it is not in Add widget, and the console warns
(`ewcms.config.mjs widgets: widget "quote" has no renderOnChange: it is not registered. Add
renderOnChange: [] if nothing needs a re-render, or list the keys that do.`). An instance already
on a page is skipped when the site is built, like an unknown type. `widget.ed(key)` marks the element
that shows a field: the editor's preview shows it as it is typed in the widget's settings, and a
double click there opens that field (only a Text widget's body is edited in place:
`widget.ed('body', 'rich', { inline: true })`, `data-edit-inline`); `widget.top` is true in the page's first section (load its
images at once: `img(ctx, src, { priority: widget.top })`). A bad definition or a built-in's type stops the build/dev
server with a message. Example and tests: `test/fixtures/site-b`, `test/site-widgets.test.mjs`.
After editing a widget's `index.js`, restart `bun run dev` (the editor's server endpoints load it once).

### Widget sources

Which items a widget shows is its `source` (`src/render/layout/source.js`), one of three modes; no
`source` is **None** (the widget's own texts):

```json
{ "mode": "item", "from": "people", "id": "itm-qw7b" }
{ "mode": "all", "from": "people" }
{ "mode": "url", "from": "shoots", "where": { "op": "and", "rules": [{ "param": "person", "property": "person" }] } }
```

- **Item** (one-item widgets: text, image, …): one item, picked. **All** (list widgets:
  List): every item, in order.
- **From URL** (any widget, on a `[param]` page): the items that match the page's address. Every
  param of the address (`/people/[person]/[year]/`) has a row: the source property it matches
  (`where.rules`, `{ param, property }`); a param with no rule is **Any** (doesn't filter). A
  property is compared as a URL part: `slug` is the item's slug (its `slug` property, else its
  name slugified), any other property its value slugified (`2018`, `Noor Vermeer` -> `noor-vermeer`);
  a property holding the id of the param's item matches too (a reference to another source's
  item). A new row defaults to the property of the same name, else `slug`.
- **One query:** `query(list, where, params)` in `src/render/query.js` is what the build, the
  preview and the editor all use. Rules can be groups (`{ op: "and" | "or", rules }`), so more
  kinds of rules can come later without a new format.
- **The main widget** of a `[param]` page (`"main": "<widget id>"` in its `index.json`) decides
  which pages are built (`src/render/routes.js`): for each page of the folder around it, the items
  matching the params above, one page per value of its own param's property among them (the first
  of those its item); a page exists when at least one item matches (a list main widget shows all
  of them). It must be From URL with a property for every param (no Any). If it can't decide (no
  main widget, not From URL, a param on Any or matching no property) the page still saves, builds no
  pages and the build warns (`No pages are built: [year] matches no property`); the editor shows the
  same line in the page head and still opens the page to fix it.
- **Checks:** `validate.js` checks the shape (a mode its widget kind has, an item id, one rule per
  param); `bindingProblems()` that the source is a list and a bound property without a source
  warns.

### Bindings

Any text, long text, image or link setting of a widget (and a link in its config, `link`) can show
values of a **source item** instead of its own, as **elements** (`src/render/layout/elements.js`,
`src/render/layout/bindings.js`):

```json
{
  "type": "button",
  "label": [{ "property": "role" }, { "t": " in Amsterdam" }],
  "config": { "link": [{ "property": "slug" }] },
  "source": { "mode": "item", "from": "people", "id": "itm-qw7b" }
}
```

- **Custom:** a plain string, as before.
- **Elements:** a list of `{ "t": "<text>" }` and `{ "property": "<name>", "format"?: "… {value} …" }`
  with at least one property. A Text widget's lines hold the same `{ property }` runs.
- **One property alone** (`[{ "property": "<name>" }]`) is the item's whole value. Its type must fit
  the setting's (a text setting takes `text`, `choice`, `number`, `date`, `link`; a multi-line text
  also `multiline`; an image `image`; a link `link`; a list of images (`[{ src }]`) `images`;
  see `BIND_TYPES` in `src/render/property-types.js`). Only text settings mix text and properties.
- **A name** is a property of the item (when the source's schema has it, it is never a source,
  even when the item leaves it empty); a name that isn't one but is a source's id is that source's
  list. A list shows its length (`{people}`: "12"; an empty list "0") in the text's own look.
  A name that is neither is an error, with or without a source. On a List widget (and the
  widgets inside its items) `{items}` is the List's own items (`{items}`: "4"); an item property
  called `items` wins over it, then a source called `items` comes after.
- **`{value}`** is only the placeholder of a `format` (`"format": "({value})"`); an element or a
  typed `{value}` is a property called `value`.
- **Typed:** `{name}` is a property, `{{` a literal `{` and `}}` a literal `}` (the editor's
  text and its inputs; the `+ Property` menu and the picker save the same elements).
- **Empty:** a property the item doesn't have or has empty (`null`, `""`; `0` and `[]` are
  values) leaves its element empty; the rest shows. When every property element of a widget is empty,
  **Hide** (default, `config.missing`) leaves it out of the site; **Show empty** keeps it.
  The editor shows it dimmed with a tag (Hidden / Empty on the page) and "No value for {name}"
  (no layout change).
- **The item:** the first item of the widget's source (see "Widget sources"): the one picked, or
  the first matching the page's address.
- **Rendering:** one resolver, `resolveWidget()`, swaps the values in before every widget renders
  (`src/render/layout/index.js`), so widgets don't know about bindings; values are escaped as
  always. A widget without parts renders exactly as before.
- **Checks:** Save and the build check their shape (`validate.js`; the old `{ "bind" }`, `{ "field" }` and
  Text `{ "count" }` shapes are errors that say what to write) and, against the sources' schemas,
  `bindingProblems()`: an unknown name, a whole value of a type that doesn't fit, or a source
  that isn't one is an error (Save refuses, the build stops; a changed schema that breaks a
  page's property too). An item that isn't in its source is a build warning.
- **The `[param]` pages** are built this way: a From URL List is the main widget, with a template
  (`preset:plain` on a new page, or a site template such as `tpl-albp` / `tpl-albl`) whose texts and
  image are bindings to the matching item (`[{ "property": "title" }]`, `[{ "property": "body" }]`, …).
- **In the editor:** bound values aren't typed in the preview; a click selects them and opens
  their widget on the setting. The widget's Content tab starts with its **Source**
  (`WidgetSource.svelte`): From URL, Item / All, None (From URL greyed on a page without
  params, its tooltip says why), the item selector (Item: an item; All, From URL: a source),
  on From URL a row per param of the address (`where [person] = person ▾`: the source's
  properties that can be a URL part, `same name` / `default` marked, or **Any**, off on the main
  widget with why), a red row and a note when its property isn't in the source, one line saying
  what it shows ("2 items match · the properties show the first"), and on a `[param]` page the
  **Main widget** switch (on makes it From URL; its hint: how many pages are built, or why
  none). Every bindable setting has a picker at the end of its label row: **Custom** (its own
  text: what it showed becomes it), one of the item's properties that fit, with its value, **Count of a
  source** (each source's number of items) on a text, and **Text with properties** (text and chips; `{name}` typed or
  **+ Property**). A whole bound value that isn't text is dimmed and read only (a lock). None turns
  bound settings into their own texts. The preview shows the values of the item it shows; what
  can't be filled shows as `{name}` there (only there), an unknown name's chip in the warning
  color. Editing a source renders the sections that
  show it again. Add widget fits a new widget's source to the page (From URL on a `[param]`
  page; elsewhere All for a list, the source's first item for one); removing the main widget
  leaves the page without one (the page head says so). Under the widget's card, on all its tabs, is its section's
  section settings card (the same as its card's pen opens), 12px under it.

### List widget

A **List** (`src/widgets/list/`) shows items as the same **column of widgets**, the
**preset**: either every item of its source (**From a source**: All or From URL), or items you
add by hand (**Custom**: `config.custom` and `config.items`). Each item widget is a real widget (Image, Text, Button), rendered by the same code as on a page, so bindings, formats and the hide
rule work as anywhere.

```json
{
  "type": "list",
  "source": { "mode": "all", "from": "people" },
  "config": {
    "template": "preset:card",
    "arrangement": "grid",
    "columns": "3",
    "gap": 2
  }
}
```

A List is a simple list: only its items, no heading and no See all link. A heading is a
**Text** widget and a See all a **Button** widget (its link written out, e.g.
`{ "href": "/photography/people/" }`), placed on the grid next to the List. A leftover
`heading` or `config.seeAll` renders nothing; `ewcms check` warns about it (the List type's
`warn`, on a page and in an item template).

- **Presets** (`config.template`, `presets.js`): **Card** (image, title, facts: Album cards),
  **Plain** (image, title, long text, a View button), **Panel** (a big image with its title and
  image count over it: the Photography panels, a custom List; the old Image panels widget
  (`panels`) is gone and content that still has one is rejected with a pointer to List), **Row** (a small image, the title, the facts on the right:
  project rows), **Image** (`preset:image`, an image only: no text, no box, no link; four
  columns: an image grid, an inner List of an item's images). Each preset is a column of widgets; its facts are the source's `list`
  properties (`·` between them) and Panel's count is the plain `{images}` (how many).
- **Item templates** (`content/templates/t-<id>.json`, step 7): site-wide (every language
  folder uses them, so they sit next to `content/en/`), each the registry's widgets placed on
  the template's own 120-column grid (as a page's section: see **The template grid** below),
  their values `{property}` elements:

  ```json
  {
    "version": 1,
    "kind": "template",
    "name": "People card",
    "basedOn": "preset:card",
    "clickable": true,
    "preview": { "from": "people", "columns": 3 },
    "sections": [
      {
        "id": "sec-card",
        "widgets": [
          {
            "id": "wdg-phot",
            "type": "image",
            "role": "image",
            "src": [{ "property": "cover" }],
            "size": "aspect",
            "aspect": "4:5",
            "layout": { "base": { "col": 1, "span": 120, "row": 1, "rows": 150 } }
          },
          {
            "id": "wdg-titl",
            "type": "text",
            "role": "title",
            "body": [{ "style": "heading", "text": [{ "property": "title" }] }],
            "layout": {
              "base": { "col": 1, "span": 120, "row": 1, "link": { "to": "wdg-phot", "gap": 2 } }
            }
          }
        ]
      }
    ]
  }
  ```

  A template is **one section**, exactly (`sections` holds one): its widgets at
  `/sections/0/widgets`, as a page section's, so every editor path a page uses works for it.
  That section has only `id`, `height` (`"auto"`, the default: its content; or `"custom"` with
  `rows.min`: every item at least that many rows, on a phone half as many) and `widgets`; a
  page section's screen heights (`third`, `half`, `full`), `width`, `enabled` and phone height
  are refused (the List places and sizes the item). Top level: `name` (its name in the Template
  picker; the editor's **Name**), `clickable` (`false`: the item is no link to its page; left
  out: true; **Whole item clickable**), `preview` (the template editor's only: `from`, the
  source its sample item comes from, and `columns`, 1–6, the item as wide as in a List of that
  many columns; it never changes a List), `basedOn` and `style`. A template's Text has one
  line (`body` of one): a second line is a Text of its own, placed on the grid (following the
  first: a link), so each line is placed and sized there.

  A List picks one with `config.template: "t-<id>"` (the **Template** picker in the Content
  tab lists the presets, then the site's templates); without `config.template` it shows its
  preset (Card) as before. From a source and Custom Lists use the same templates.
  **Duplicate** (next to the picker; **Duplicate template** when a template is picked) copies the picked preset, as it shows now (facts joined, a custom Panel's count as `{count} {unit}`), or the
  picked template, into a new `tpl-` file (the dev server's `POST /__editor/templates`: Save
  never creates files) and points the List at it, saving that switch at once (unless the page has
  other unsaved edits: then it stays unsaved and a note says "Saved as template tpl-…"). A copied
  facts line keeps `"join": " · "`: the separator goes only between facts with a value; `basedOn` notes the preset or template it was copied from (only a note). `role` names a widget's place in the
  item (`.li__<role>`); a button's `"itemLink": true` opens the item's page; `clickable` makes the
  whole item a link. A template's optional
  `"preview": { "from": "<source>" }` (Duplicate records the List's) only names where the template editor's
  sample item comes from; its widgets have no `source` (the List gives each copy its item), no
  List inside it yet (nested Lists come later); `ewcms check` and Save
  reject anything else with a message. A List pointing at a missing template warns and shows
  Card.

- **The template editor** (local editor): **Theme > Templates** lists every
  `content/templates/tpl-*.json`; opening one works like opening a page (its ← and Done come
  back to Theme),
  and **Edit template** (next to the List's Template picker, shown only while a template is
  picked, its place always kept) jumps to it. The preview (the dev server's
  `/__template/<id>/`, never built) shows the template as a List of one sample item: the first
  item of its `preview.from`, else a custom sample, in a List of its `preview.columns`
  (left out: 1), so the item is as wide as there. Two tabs:
  - **Widgets**: an always-selected section card of its widgets (`SectionCard.svelte`; not
    collapsible; no section gear, height/width, move, delete, hide/duplicate, locator or
    curtain). Drag a row's grip to reorder (a widget that followed a removed one follows what
    it followed). **Add widget** (`SectionToolbar`, add only) opens the widget picker for the
    types a template can hold (text, image, button, list, summary and details; a new one is
    full width, following the lowest widget the preview shows). Click a row to select that
    widget in the preview, and click it in the preview to select the row. While a widget is
    selected, the card is followed by its two tabs, as a page widget's (the last one picked
    kept for every widget):
    - **Content**: one line with its text's size in the preview ("Text 14 px here"; under 11 px a
      warning: "under 11 px, hard to read"; text has no minimum size, `src/editor/lib/small-text.js`;
      switch the preview to a phone to check the phone size), then its **Role** (`.li__<role>`);
      a Text its one line (**Style** and **Text**; a second line is a Text of its own, placed
      on the grid), a Image its image, a Button its label and **Opens the item's page**
      (`itemLink`), an inner List its source and template, and **Remove widget**. A line's
      bold, italic and links stay through an edit (typed text takes the marks of the text
      before it). Every value takes `{property}` chips: type `{name}` or pick one from the
      source's properties.
    - **Layout** (`WidgetLayout.svelte`, as a page widget's): its height (**Auto height | Rows |
      Aspect**) and **Layer**, what it **Follows** (its link and gap, and **Detach**),
      its content box,
      placement and Shrink to fit; an inner List's **Arrangement**, **Columns** and **Space
      between items**. In the phone preview it shows the phone's.
    - **The Grid Engine**: the template's widgets are placed and sized on the preview grid
      exactly as a page's (`overlay.js`): drag one to move it, drag its handles to resize it,
      drag its top circle onto another widget's bottom circle to make it follow that one, or leave
      it flush under another to follow at gap 0,
      Ctrl/Cmd+click or a box on the empty grid to select several and move them together, the
      arrow keys to nudge; the tag's Auto toggle; a Custom height item's bottom edge sets its
      rows. Each is one undo step. In the phone preview a drag edits the phone areas (the
      first one gives every widget its desktop area halved as its own; the item's phone rows
      stay its desktop rows halved). Only in the template's own editor: on a page a List is one
      widget. A clickable item (a link, details' summary) takes no pointer in arrange mode
      (no hover look, nothing follows): its widgets are found by where the pointer is
      (`lib/template-hit.js`). The editor edits the template's own file (`targetFile`), its widgets at
      `/sections/0/widgets` as a page's, with `layer` as a page widget's.
  - **Settings**: **Name** (`name`, its name in a List's Template picker), **Whole item
    clickable** (`clickable`: the whole item opens the item's page; off when the template has
    Summary and details), **Columns** (`preview.columns`, 1–6: the preview shows the item as
    wide as in a List of that many columns; the preview's only, never a List's), and the
    preview line ("Preview: the first item of <source>", or a custom sample when it has no
    source).

  **Save** writes the template file (validated as above); every List using it shows the change.
  Templates are site-wide, shared by every language.

- **{number}**: every List item has `number`, its place in the List as shown (after any match):
  "01", "02" … "99", then "100". An item's own `number` property wins. In the template editor it is
  **Number (01, 02 …)** among the item's properties. Inner Lists use the same name.
- **{back}**: every List item has `back`, the page around it (a `[param]` page's parent), else
  the page of all of its source (as the Album's back link). An item's own `back` wins. In the
  template editor: **Back (the page around it)**; bind a button's link to it
  (`"config": { "link": [{ "property": "back" }] }`, label "← People").
- **{credit}, {creditUrl}**: an item showing an image (its template's first image's property)
  gets that image's credit from `images.json` ("Image: Name / Unsplash") and its `source` link.
  An item's own wins.
- **Arrangement Carousel** (`config.arrangement`: `"grid"` default | `"carousel"`,
  `src/widgets/list/carousel.js`, `carousel-client.js`): the items one at a time in a fixed
  slide box. Layout tab, and an inner List's rows in the template editor; the rows show only
  with Carousel (Grid hides them, and picking Grid drops them):

  | key          | values (default first)                     | row                                                                          |
  | ------------ | ------------------------------------------ | ---------------------------------------------------------------------------- |
  | `counter`    | `true` \| `false`                          | **Counter** "01 / 08"                                                        |
  | `thumbnails` | `"images"` \| `"numbers"` \| `"none"`      | **Thumbnails**                                                               |
  | `arrows`     | `true` \| `false`                          | **Arrows**                                                                   |
  | `credit`     | `true` \| `false`                          | **Credit** (the slide's {credit}; empty: hidden)                             |
  | `slideRatio` | `"auto"` \| `"4/5"` \| `"3/2"` \| `"16/9"` | **Slide ratio** (auto: the tallest image's, so the box never changes)        |
  | `alsoGrid`   | `false` \| `true`                          | **Also as a grid**: a Carousel / Grid switch (the grid uses columns and gap) |
  | `deepLink`   | `false` \| `true`                          | **Open slide from #n**: `#3` opens slide 3; moving writes it                 |

  Accessibility: a region with `aria-roledescription="carousel"` and a label ("Carousel", the strings' `carousel.carousel`);
  each slide `aria-label="3 of 8"`, the ones not shown `inert`; arrows and thumbnails are
  buttons, the current thumbnail `aria-current`; the counter `aria-live="polite"`. Keys only
  while the carousel has focus (it is focusable): ← → one slide, Home / End, G the grid (with
  alsoGrid). Swipe and a sideways wheel (one step per gesture) too. Reduced motion: no fade.
  No shift: the slide box is fixed, the bar's rows are reserved, both views are rendered.
  Checks: the values above; carousel keys with Grid are refused; one deep-linked List per page;
  no carousel inside a carousel; a template whose items open can't be a carousel;
  `thumbnails: "images"` with no image in the template warns (numbers show). The Album widget
  stays for now.

- **The template grid** (`src/widgets/list/item-grid.js`, `item-grid-render.js`): each
  item is a grid of its own, as a page's section (`.sec.sec--item`, 120 columns, 60 on a phone)
  and its widgets are placed as page widgets are, with the same keys and the same mechanism
  (`src/client/modules/rows.js` flows it with the page; `data-tw` names a widget): `id`,
  `layout.base` (`col`, `span`, `row`, `rows`, `link: { to, gap }`), `layout.phone`, `size`
  (`auto` default, `aspect` + `aspect`, `rows`) and `layer`. Its height is its section's
  (`fit`, or `custom` with `rows.min`).
  - **Auto height**, as on a page: a text grows with its content and pushes the widgets that
    follow it (`link`) down; widgets on the same grid line take the tallest one's height; an
    inner List grows too. Nothing is cut: no fixed size, no ellipsis.
  - **On a phone**: the widget's own phone layout (`layout.phone`) when it has one, else its
    desktop layout scaled down (halved, on 60 columns).
  - **Hide** (When a value is missing) leaves a widget out exactly as on a page: the widgets
    that follow it move up.
  - No shift: before the script the rows are the stored ones (container units: an item's cell
    is `100cqw / 120`); the script sets the measured rows in the same flow as the page's, under
    the page's first paint (checked with a layout-shift observer: no shift inside an item, none
    when an item opens).
  - The presets (Card, Row, Panel …) keep their stack until step 12; **Duplicate** places a
    preset's widgets on the grid, each full width below the one before (an image with a ratio as
    `size: "aspect"`), its style without the keys the grid took over.
  - **Gone, and what replaced it** (`ewcms check` and Save name the replacement):

    | gone                                                                       | now                                                                    |
    | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
    | `sideBySide` (Side by side)                                                | its widgets next to each other on the grid, each with its own `layout` |
    | a widget's `grow` (Fill the space), an image's `config.width` (Image width) | the columns it spans (`layout`)                                        |
    | `imageFirst`                                                               | the image's own `layout`                                               |
    | `style.padding`, `style.spacing`                                           | the widgets' places and rows (a link's `gap`)                          |
    | `style.imageRatio`, `style.imageFit`, `style.imagePlacement`               | the image's `size: "aspect"` + `aspect`, its fit, its `layout`         |
    | `style.textOverImage`                                                      | the text over the image on the grid, a higher `layer`                  |
    | `style.align`, `style.titleSize`                                           | each text's own alignment and style                                    |
    | `opens`, `{ "type": "toggle" }`, `"details": true`                         | a `details` widget (Summary and details, below)                        |

- **Summary and details** (`"type": "details"`, `src/widgets/list/details.js`): an item
  that opens. The template is the **summary** (always shown); the `details` widget sits on its
  grid where the +/× goes and names the **details' template**, shown below once opened, on its
  own grid and filled from the same item.

  ```json
  {
    "id": "wdg-popn",
    "type": "details",
    "layout": { "base": { "col": 116, "span": 5, "row": 1 } },
    "config": {
      "template": "tpl-pmor",
      "several": false,
      "icon": "plus",
      "screenReaderName": [{ "property": "title" }],
      "open": "none"
    }
  }
  ```

  | key                       | values (default first)                   | row                                                             |
  | ------------------------- | ---------------------------------------- | --------------------------------------------------------------- |
  | `config.template`         | a template id (`tpl-…`)                    | **Details template**                                            |
  | `config.several`          | `false` \| `true`                        | **Several open at once** (off: opening one closes the open one) |
  | `config.icon`             | `"plus"` \| `"none"`                     | **Icon**: + / × (it turns into × when open), or none            |
  | `config.screenReaderName` | parts (left out: what the summary shows) | **Screen reader name**                                          |
  | `config.open`             | `"none"` \| `"first"`                    | **First item open**                                             |
  - Its place is a widget's: `layout`, `layer`, and `size` (`auto`, `aspect`, `rows`): a Rows
    +/× (`"size": "rows"`, `layout.base.rows`) makes every item at least that tall (a project
    row's height).
  - Items start closed (unless `open: "first"`); `#<slug>` in the page URL opens that item.
  - The summary is the item's button (`role="button"`, `tabindex="0"`, `aria-expanded`,
    `aria-controls`, `aria-label` from `screenReaderName`); the details a `region` labelled by
    it, `inert` while closed. Click, Enter or Space opens and closes; Esc closes and gives the
    summary focus back; the arrow keys move between summaries as between links.
  - The details open with their grid row (`0fr` → `1fr`) and fade in: nothing is measured, the
    summary and the item's width never move (the items below follow). Reduced motion: no
    transition.
  - Template editor: **Add summary and details** (once per template; it turns Link off), its
    rows above. The preview shows the first item open.
  - Rules (`ewcms check`, Save): one per template; not with Link (`"clickable": false`; a button in
    the details can link); no button in the summary; the details' template exists and has no
    Summary and details of its own; not in an inner List's template, nor a carousel's.

- **Nested Lists** (two levels): a template's stack can hold a `list` widget, an inner List
  filled per item. **Add list** in the template editor adds one (disabled, with its reason, in a
  template that is itself shown inside another List). Its `source` is one of:

  | `source`                                                                                                                 | Items from                     | Items                                                                                                               |
  | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
  | `{ "mode": "property", "property": "images" }`                                                                           | A property of this item        | each entry of a list property of the outer item: an image `{ image }`, a text `{ title }` (each with its `{number}`) |
  | `{ "mode": "match", "from": "shoots", "where": { "op": "and", "rules": [{ "property": "person", "parent": "slug" }] } }` | A source, matched to this item | that source's items whose `person` is the outer item's `slug` (`"op": "or"`: any rule)                              |
  | `{ "mode": "all", "from": "places" }` / `{ "mode": "item", … }`                                                          | A source                       | a fixed source, as on a page                                                                                        |

  ```json
  {
    "type": "list",
    "role": "images",
    "source": { "mode": "property", "property": "images" },
    "config": { "template": "preset:image", "columns": "4", "gap": 1 }
  }
  ```

  Its settings are `template`, `columns` and `gap` only (no limit). Its rows in the template
  editor are always there, the ones its **Items from** doesn't use disabled: **Property**,
  **Source**, **Match: their property** _is this item's_ **Property**, **Template**, **Columns**,
  **Space between items**. Its widgets reach the outer item with `{ "property": "title", "of":
"parent" }`, the chip `{parent: title}` (type `{parent: title}`, or pick it under the item's
  properties). Two levels at most: an inner List's template can't hold a List, and a template
  can't lead back to itself ("This list can't use Cards, because Cards already contains it.").
  `ewcms check` and Save reject both; the editor leaves a loop out of the Template picker and
  shows a third level disabled; a deeper List never renders (it warns). These source forms are
  for an inner List only; a page's List keeps its own. The property form is the shape a later
  top-level "One item per" can reuse.

- **Item style** (a template's `style`; the template editor's **Style** tab): how each item
  looks, over the theme's `--item-*` tokens. Every key is optional; a picker's first option,
  **Theme**, leaves the key out of the file (never saved). Sizes are px on the 4px grid:

  | Key               | Label                 | Values                                                                                                                                                   |
  | ----------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `imageRatio`      | Image ratio           | `"1/1"`, `"4/5"`, `"4/3"`, `"3/2"`, `"16/9"`, `"auto"` (Natural)                                                                                         |
  | `imageFit`        | Image fit             | `"fill"` (Fill: cropped to the ratio), `"fit"` (Fit: all of it)                                                                                          |
  | `radius`          | Corner radius         | 0, 4, 8, 12, 16, 24                                                                                                                                      |
  | `border`          | Border                | `"none"`, `"line"`, `"strong"`, `"bottom"` (a divider: square, 16px more above and below)                                                                |
  | `shadow`          | Shadow                | `"none"`, `"s"`, `"m"`, `"l"`                                                                                                                            |
  | `padding`         | Padding               | 0, 8, 12, 16, 24, 32                                                                                                                                     |
  | `spacing`         | Space between widgets | 0, 4, 8, 12, 16, 24                                                                                                                                      |
  | `textOverImage`   | Text over image       | `"none"`, `"bottom"` (on a shade at the image's foot)                                                                                                    |
  | `hoverEffect`     | Hover effect          | `"none"`, `"accent"` (Accent title), `"zoom"` (Zoom image), `"shift"` (Slide title), `"lift"` (Lift); all but none turn a linked item's title the accent |
  | `align`           | Align                 | `"start"`, `"center"`, `"end"`                                                                                                                           |

  ```json
  {
    "style": {
      "imageRatio": "3/2",
      "imageFit": "fit",
      "radius": 8,
      "border": "line",
      "padding": 16
    }
  }
  ```

  A border is an inset box-shadow ring (`--item-border`, listed with `--item-shadow`), so it
  never shifts the layout. An item's fill is not a style key: it is the Background its template
  sets in `content/theme.json` (`roleColors.<theme>.templates.<id>.background`; left out: no
  fill), the same on hover. The old `style.background` / `style.hoverBackground` are gone
  (`ewcms check` names a leftover). The presets are style values only (`PRESET_STYLES` in
  `src/widgets/list/item-style.js`): Card `imageRatio 4/5, imagePlacement above,
hoverEffect accent, titleSize m, textBody lines`; Plain `imageRatio 4/3, imagePlacement above,
padding 0, border none, shadow none, hoverEffect accent, titleSize s,
textBody prose`; Panel `imageRatio 4/5, imagePlacement above, padding 0, textOverImage bottom,
hoverEffect zoom, titleSize m, textBody lines`; Row `imageRatio 4/3, imagePlacement beside,
border bottom, hoverEffect shift, titleSize l, textBody lines`; Image `imageRatio 4/5, imageFit
fill, imagePlacement above, padding 0, spacing 0, border none, shadow none, textOverImage none,
hoverEffect none, titleSize s, textBody lines` (its
  radius the theme's). Duplicate writes the preset's
  style into the new template (a template copy keeps its own). A template looks as its own
  `style` says, nothing else: `basedOn` is only a note of where it came from (its columns'
  default is 3, as Card's). The List stylesheet names no preset. `ewcms check`
  and Save reject an unknown key or value.

- **Which properties a preset shows**: each role the property of its own name, when its type
  fits: **Title** the schema's declared title property (`title` when it names none; text,
  words, multi-line, number), **Image** `image` (an image), **Text** `body` (multi-line); the
  facts are the schema's `list: true` properties, Panel's count `{images}`. Nothing is guessed
  (no "first image property") and there is no mapping: a role the source has nothing for is
  left out (a source whose image is `cover` shows Card without an image). To show other names,
  **Duplicate** the template and point its parts at them (`{cover}`): a List is a simple list,
  and its template names the properties it shows. A leftover `config.properties` (the old
  mapping) is ignored; `ewcms check` warns about it.
  Picking **Row** sets **Columns** to `"1"`; the others default to `"3"`.

- **Arrangement** (Layout tab): **Grid** or **Carousel** (`config.arrangement`: `"grid"` default |
  `"carousel"`). **Grid** (`columns` `"1"`–`"6"`; 2 on a tablet, 1 on a phone). Arrow keys, Home
  and End move between the items in every column count. **Space between items** (`gap`): a whole
  number of cells of the grid the List sits on (a page's: its section's `--cell`; an inner
  List's: its item's), 0 to 24, rendered as `gap: calc(n * var(--cell))`; 0, the default (left
  out), puts the items side by side (the space inside an item is its template's). The item's
  own cell (`100cqw / 120`) is set inside it, so the items of a List of 6 with a gap of 2 are
  each (120 − 5 × 2) / 6 page cells wide: a template scales to any width. The Carousel's
  **Also as a grid** uses the same gap. (The old Arrangement **Rows** is gone: write
  `"columns": "1"`.)
- **Phone columns** (`config.phoneColumns`: `"1"` default \| `"2"` \| `"3"`): the Columns row
  per layout. In the editor's phone view the Columns row shows **Phone columns** in its place
  (no shift) and sets this key; the desktop's `columns` stays. Left out, a phone shows one
  column as before; a tablet still shows two. On an inner List too.
- **When a value is missing** (`config.missing` on **every** widget, Content tab): **Hide**
  (default, omitted) leaves the widget out of the published page; **Show empty** keeps it empty
  so neighbours line up. A List's item widgets inherit the List's choice unless they set their
  own. The build warns once per List; the editor dims the widget and tags it **Hidden on the
  page** or **Empty on the page**.
  - `config.needs` (a list of property names) is still honoured if already in content: with Hide
    the widget is also left out when one of them is empty. A fixed "Placeholder" tag with
    `"needs": ["placeholder"]` shows only on placeholder items. The editor's hint says
    "Needs {placeholder}" (its own values: "No value for {url}"). It is not offered in the
    editor (no migrations: existing values stay).
  - A **button** is left out when its link or its label comes out empty (never an empty button,
    or one to "/"): label `{linkLabel}`, link `[{ "property": "url" }]` shows only when both are
    set. A property goes in the link itself: `{ "href": [{ "property": "url" }] }` is refused.
  - For hiding, `false` is empty too (a boolean property that is off).
  - In an item template each text, image and button has **When a value is missing**, offering
    **Inherit** (the key left out), Hide, Show empty. Not on Summary and details.
  - Hidden widgets stay in the editor's preview, dimmed and as big as they are (no shift).
  - `ewcms check` warns when every summary widget of an item that opens can be hidden ("Its
    summary can be empty"); the +/× icon, or a widget set to Show empty, keeps it.
- **From a source / Custom** (`config.custom`): Content tab. From a source is today's source
  picker; Custom edits `config.items` (`[{ title, image, link, source, unit }]`). A pointed
  `source` fills the link (that source's page) when it is empty, and Panel's count is how many
  items it has (two digits, `04`) plus `unit`. The image is the item's own `image` (nothing is
  taken from the source's items). Switching modes keeps unused source and items.
  No items: "Nothing here yet.".
- **Look:** items use the theme's `--item-*` tokens (the site's `theme/tokens.scss`), so a theme
  restyles every List at once.
- **In the editor:** settings marked `tab: 'layout'` in a widget definition show in its Layout tab
  (`layoutOptions()` in `src/editor/widget-layout.js`), the rest in Content. The pickers and
  - Property offer `{items}` under **Count of this List** on a List
    (`src/editor/property-groups.js`).
- Album (the item), Album cards, Image grid and Project list are gone (use a List with a template).

### Menu

`content/header.json` holds the menu: `header` (the nav pill, its dropdowns and the
phone menu). An item is a link (see Links) with a
label: to a page by its id (`page`), to an item's page (`item`), or anywhere else (`href`,
opens in a new tab). A page or item that isn't there gives a `[links]` build warning and `#`:

```json
{ "label": "About", "page": "pag-lyos" }
{ "label": "Noor", "item": { "source": "people", "id": "itm-qw7b" } }
{ "label": "Shop", "href": "https://shop.example.com" }
{ "label": "Photography", "page": "pag-evsk", "all": "All photography",
  "children": [{ "label": "People", "page": "pag-yzuw", "items": "people" }, …] }
{ "label": "Projects", "page": "pag-cwyg", "all": "All projects", "items": "projects" }
```

The header's height is a number of grid rows (the Header's **Style** tab; `src/render/header-rows.js`):
`"rows": 8` on desktop and `"rowsPhone": 11` on phones (below 760px), whole numbers from 1 to 30.
A row is a contained section's square cell (`--grid-row`: on desktop 1/120 of the contained width,
on phones 1/60 of the width inside the side margins), so the header grows with the window as the
sections' rows do. An unset `rowsPhone` is the same number of rows as `rows`. They are site-wide
(no per-page value) and set `--header-h` in the head (`<style id="header-rows">`, over the theme's
`tokens.scss`). Without them the theme's `tokens.scss` `--header-h` is the height, as before; once
`rows` is set, a site can drop its `--header-h` from `tokens.scss`.

Where the menu sits (`"menu": { "col": 21, "span": 60, "row": 2, "rows": 4 }`;
`src/render/header-menu.js`): its area on the header's own grid, 120 columns of `--grid-row` and as
many rows as the header has, the items centred in it across and down. In the editor the Header's
menu is selected, moved and resized in the preview like a widget. Every key is optional and a
default is left out (col 1, span 120, row 1, no `rows`: down to the header's bottom edge), so a
site without `menu` renders as it always did. Desktop only: a phone has the Menu button.

### Footer

`content/footer.json` is the footer: `{ "version": 1, "sections": [] }`, nothing else (no `"kind"`).
Pages and the footer hold sections the same way (`src/render/files.js` `docKindOf`, `docOf`): a
page file has `"kind": "page"`; the footer is part of the site shell (with the Header), not a kind
of page, so it has only `sections`.
Its sections are widgets exactly like a page's (the same grid, widgets, phone layout and motion; validated and tidied
like a page's), rendered under every page by `src/render/shell/footer.js`. It starts empty
(nothing shows). It sits outside the page's view, right after `<main>`, so page transitions swap
the page and leave the footer be; it is in the view's layer (`.site-footer`: z-index 2, between
`#backdrop` and `#portal`; the curtain covers it). Its rows, animations and widget scripts mount
with each page (`src/client/main.js`).

In the editor the footer is **Footer** in Pages (Site parts), or click it in the preview: a locked
footer (a dashed outline on hover, its label) picks nothing inside; the first click opens it
(a solid outline, the Footer is the target) and its sections and widgets are picked and dragged
like a page's, while the page's are locked. Esc with nothing picked, or a click outside it,
locks it again. An empty footer shows a 96px placeholder in the editor to click.

### Synced sections

A synced section is one section shown on many pages: edited once, every page that shows it
changes. It lives in `content/en/synced/sy-<id>.json` as
`{ "version": 1, "kind": "synced", "name": "Closing band", "sections": [ { "id": "sec-…", "widgets": [ … ] } ] }`
(exactly one section, checked like a page's). A page holds only a reference where the section goes:
`{ "id": "sec-…", "synced": "sy-…" }`, plus `"enabled": false` to hide it on that page only.
Its place and Hide / Show are the only things a page sets; anything else is the synced section's
(to change it on one page, Detach it there). No migration: a page without references is as before.

One resolver, `resolveSynced` in `src/render/files.js` (`contentFromFiles`), turns each reference
into the synced section under the reference's id; nothing else reads a synced file into a page
(`test/synced-sections.test.mjs` guards it). A reference to a synced section that is gone renders
nothing, with a warning.

`ewcms check` reports a reference to a missing synced section (naming the page and the id), the
same synced section twice on one page, and a reference with keys other than `id`, `synced` and
`enabled`; the footer can't hold one. Deleting a synced section a page still shows is refused,
naming the pages (`POST /__editor/synced`, `syncedOp`).

In the editor: Pages lists **Synced sections N** under Site parts, each with "Used on N pages",
Duplicate and Delete (off while in use); a click opens it in its own view (`/__synced/<id>/`, its
file is the synced section's; ← Done goes back to the page it was opened from). On a page it is a
locked, dimmed card "Synced · <name>" with a lock, Edit and Detach (a copy of its own, new ids,
one undo step); a click on it in the preview picks nothing, and it has no Duplicate. **Add section**
opens the Add section dialog: Empty section, then each synced section not on the page yet.
A section's ⋯ › Make synced… asks for a name and makes it one (one undo step on the page).

### Links

A link in the content says what it points at; its URL is made at build time
(`src/render/hrefs.js`, `hrefOf()`), so renaming or moving a page or changing an item's slug
never breaks one: `{ "page": "pag-k3x9" }` (a page by its id, the `"id"` in its file),
`{ "item": { "source": "people", "id": "itm-k3x9" } }` (an item's page) or
`{ "href": "https://…" }` (a full URL, `mailto:`, `#anchor`). Widget settings (a button's,
a heading's `link`), hero images and the menus use them; the editor picks them from one list
(pages, items, the widget's item properties, External URL). Redirects stay paths: they are for
URLs from outside.

A header item with `children` (one level deep) or `items` opens a dropdown on click; `all`
labels the link to the item's own page at its end. `items` names a source
(`content/en/sources/<id>.json`) and lists its items: with their image and image count when the
source has item pages (a `[param]/index.json` shows it), else by title and type, linking to their spot
on the item's page (`/projects/#<slug>`) or, with `linkOut`, to their own site. The menu button labels are in `strings.json` (`header`).
`src/render/shell/header.js` renders it; `checkContent` validates its shape.

### Pages and URLs

Every page is a folder in `content/en/pages/`, and the folders are the URLs. Each page file is a
document of `"kind": "page"` (see "Footer") with a stable `"id"` (`"pag-k3x9"`, given when the page is made): links point at it, so the folder can
move. A page's own file is
`index.json` in its folder; home's folder is `content/en/pages/` itself:

| file                                      | URL                                                            |
| ----------------------------------------- | -------------------------------------------------------------- |
| `pages/index.json`                        | `/` (home)                                                     |
| `pages/404/index.json`                    | `404.html` (not in the sitemap)                                |
| `pages/people/index.json`                 | `/people/`                                                     |
| `pages/people/whatever/index.json`        | `/people/whatever/`                                            |
| `pages/people/whatever/deep/index.json`   | `/people/whatever/deep/` (any depth)                           |
| `pages/people/[person]/index.json`        | `/people/<slug>/` for **every item** of its source: a template |
| `pages/people/[person]/[year]/index.json` | `/people/<slug>/<year>/`: a template in a template (nested)    |

- **Ids:** code names a page by its folder path: `home`, `people`, `people/whatever`,
  `people/[person]` (`pageFile(id)` / `pageIdOf(file)` in `src/render/files.js`). Nothing else is a
  page file: `pages/about.json` or `pages/people/x.json` are ignored.
- **Templates:** a `[param]` folder (a named param: `[person]`, `[place]`, `[year]`; a-z first,
  then a-z, 0-9, dashes) is a template. Its `index.json` names its **main widget** (`"main":
"wdg-…"`), whose source decides which pages exist (see "Widget sources"); its pages are sections
  and widgets like any page (the album's back link names the folder's page, its heading's title).
  Its id is `people/[person]`, its pattern (redirects, `pathOfId`) `/people/:person/`; each route
  has `params` (`{ person: "noor" }`) and `count` (how many items match). An item's slug is its
  `slug` property, else its name (or title) slugified (`Noor Vermeer` -> `noor-vermeer`). Items
  without a URL part or with an invalid one get no page, a duplicate slug shows the first, each
  with a build warning (`[routes] ...`). A template page is an album (the person/place look):
  `route.album` is its item. A folder can have one `[param]` folder; there is none at the root.
- **Nested templates:** a `[param]` folder can hold one more `[param]` folder
  (`people/[person]/[year]/`) and nothing else (a normal page in it gets no page and a
  warning). Its main widget's rules match each param, the outer ones too (`[person]` on the
  shoots' `person` property: by slug, or the person's id), so `/people/noor/2024/` exists when a
  shoot of Noor's is from 2024. There is no other matching rule.
- **Fixed beats template:** `pages/people/noor-vermeer/index.json` replaces the template's page for
  that item (it is a normal page then).
- **Views:** a page is its sections of widgets. Its view name (`view--<name>` on `<main>`, `data-page` on
  `<html>`, for styles and scripts) is its `view` key, else its own name for the built-in
  pages (`home`, `photography`, `people`, `places`, `projects`, `about`, `404`), else `page`.
  A template's is `album`. New pages start with a section holding a Text widget (its title line, the H1).
- **Head:** title, description, share image and robots come from the page's `meta` and the
  site's defaults; see "SEO".
- Links to an item (menu dropdowns, grids, next) come from the routes, and an item's `{back}`
  goes to the page that shows its source (the folder of its top-level `[param]` page, else the first page
  with a widget of it), so they follow a folder rename. A new page is in the menu when added
  with In the menu on (the pages list), else add it there or in Pages › Header (see "Menu").
- **Own page off:** `"ownPage": false` in a folder's page (the pages list's Own page switch):
  its URL has no page of its own and sends visitors to its first sub page (the menu's order,
  else the folder's): a 302 (`_redirects` in the build, plus a small redirect page; the dev
  server answers it too), and links to it (`{ "page": … }`) go straight there. It stays out of
  the sitemap. Not for home, 404 or a `[param]` page; with no sub page it is kept (a warning).

`bun run build` prints every route with its file. `bun run check:links` (after a build) checks
that every internal `href` / `src` in `dist/` points at a file.

### Contact form

A **Contact form** widget (Add widget > Contact form; `src/widgets/form/index.js`): title,
intro, its fields, the button and the messages are content, edited in the Content panel. Each
field: label, placeholder, name (what the email calls it; `name`, `email` and `phone` get the
browser's autofill), type (text, email, phone, long text, choice), required, and a choice's
options (comma-separated). A form needs a field named `email` of type email: replies go
there. `checkContent` checks the fields.

**Where it sends** (Site settings > Forms, `site.json` `forms`; a form can pick its own under
"Sends to"):

| target                        | how                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| `function` (default)          | POST `/api/contact`: the Cloudflare Pages Function `functions/api/contact.js`, which emails it (Resend) |
| `endpoint` + `forms.endpoint` | POST to a form service's URL (Formspree and the like)                                                   |
| `email`                       | the visitor's mail app (`mailto:` the site `email`); also used when `endpoint` has no URL               |

The page works without JavaScript (a plain `<form method="post">`; the function answers with a
small page and a link back). With it (`src/client/modules/form.js`): messages under each field
(the widget's "required" / "invalid" texts), the button disabled with a spinner while sending,
and the widget's success or error message in a live region that gets the focus.

**The function** checks the email address and lengths, drops spam without telling (a hidden
`website` field people leave empty, and less than 3 s between showing the form and sending),
checks Cloudflare Turnstile when `TURNSTILE_SECRET_KEY` is set, then sends through Resend's
HTTP API. Nothing secret is in the site or the content: the keys and the recipient live in the
Cloudflare project's variables. Without them it answers 500 and logs which ones are missing.

**In `bun run dev`** the dev server answers `/api/contact` with the same function, but only
logs the message in the terminal (`[contact] would send: …`); add `?contact-fail` to the page's
URL to see the error message. Nothing is sent, no keys needed.

**Setup, once hosting is on Cloudflare Pages:**

1. Resend (resend.com): create an account, **Domains > Add domain** (e.g. `eeliyarasta.com`),
   add the DNS records it shows (in Cloudflare DNS) and wait for "Verified".
2. Resend **API Keys > Create API key**, permission "Sending access", that domain.
3. Cloudflare dashboard > Workers & Pages > the site's project > **Settings > Variables and
   Secrets**, for Production (and Preview if wanted):
   - `RESEND_API_KEY`: the key (type Secret)
   - `CONTACT_TO`: the address that receives messages (comma-separated for several)
   - `CONTACT_FROM`: e.g. `Website <contact@eeliyarasta.com>`, on the verified domain
4. Redeploy (variables apply to new deployments). Pages finds `functions/` in the repo by
   itself; the build output stays `dist`.
5. Send a test message from the live site. Problems show in the project's **Functions > Logs**
   (`[contact] …`).
6. Optional spam check: Cloudflare **Turnstile > Add widget** for the domain; its site key goes
   in Site settings > Forms (public), its secret key in the variable `TURNSTILE_SECRET_KEY`.

Another host: pick "External endpoint" (e.g. a Formspree form's URL) or "Email link" in
Site settings > Forms; `functions/` is then simply unused.

### Redirects

`content/redirects.json` is a list of `{ "from": "/old/", "to": "/new/", "status": 302 }`
(`status` 301, moved for good, is the default and left out). `from` is a path, or a pattern for
item pages (`/old/:person/` -> `/new/:person/`, any number of named placeholders:
`/old/:person/:year/`); `to` is a page of the site or an `https://` URL.
The build writes them to `dist/_redirects` (Cloudflare Pages and Netlify read it: one
`from to status` line, plus the same without the trailing slash); the dev server ignores them.
It warns (`[redirects]`) about a redirect to no page, and leaves out one from a path that is a
page (it would hide it). `checkContent` checks the shape: `from` starts with `/`, no two from
the same path, `to` a path or URL, status 301 or 302. `bun run check:links` stays strict: links
in the site must point at pages, not at redirects.

The editor keeps them up to date by itself (`src/render/redirects.js`):

- **Rename a page** (its Settings tab, Address): every path of its folder redirects to the new one, its
  item pages with one pattern per level (`/people/:person/` -> `/models/:person/`,
  `/people/:person/:year/` -> `/models/:person/:year/`). Links by id need
  nothing; an `href` that is such a path is updated; the toast says how many.
- **Rename a param** (a `[param]` page's Settings tab, Address · param name: `[person]` -> `[model]`):
  the URLs stay, so no redirect. The folder moves with the levels in it (their widgets' rules
  follow the new name, matching the same property), and redirects that name it in a pattern under it follow
  (`/p/:person/` -> `/people/:person/` becomes `:model`). Not a name already in its URL, above
  or in it.
- **Duplicate a page** (a row's copy button): its own file copied next to it (not its sub
  pages), with a new page id, the address `<name>-copy` (`-copy-2`, … when taken) and its name
  with " copy". The copy isn't in the menu (Not in the menu). Not Home, 404 or a `[param]` page.
- **Delete a page**: its paths redirect to its parent page (the default), another page, or
  nowhere ("No redirect": the 404 page; links to it stay and the toast counts them). Page links
  to it go to the page picked; item links to a deleted `[param]` page's items stay (broken, the
  build warns). A `[param]` level in another one (`[year]` in `[person]`) redirects one level
  up by default, each page to the same outer item (`/people/:person/:year/` ->
  `/people/:person/`; links to `/people/noor/2024/` become `/people/noor/`), or nowhere.
- **Change an item's slug** (Sources; or its name, when it has no slug): Save adds a
  redirect from its old page; links by its id need nothing.
- No chains: a redirect to a moved path follows it (A -> B, B renamed C: A -> C). A redirect to
  itself goes, and one from a path that is a page again (a new page, a rename back) is
  removed, with a note.

**Site settings > Redirects** lists them: from, to (a page, or External URL), status; add, move,
remove, every change one undo step.

### SEO

What `<head>` says about a page: `src/render/seo.js` (`seoOf`), from the site's defaults and the
page's own `meta`. Edited in the editor: Site settings > SEO (the defaults) and a page's Settings tab (Pages, the
page open; the SEO card, with a search-result and a share-card
preview and the 60/160 character counts).

**Site defaults** (`content/site.json`):

| key             | what                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `title`         | home's title, in full                                                                              |
| `titleTemplate` | every other page's title: `{page}` is its own title, `{site}` the site `name` (`{page} \| {site}`) |
| `description`   | the description of pages without their own                                                         |
| `ogImage`       | the share image of pages without their own (a media/ path or R2 key)                               |
| `url`           | the site's address: canonical links, `og:url`, `og:image`, `sitemap.xml`                           |
| `robots`        | `index` (default) or `noindex`: keeps the whole site out of search engines                         |
| `lang`          | `<html lang>` (default `en`)                                                                       |

**A page's own** (`"meta"` in its `index.json`), every key optional: `title` (else its first
heading's title, else its folder name), `description`, `image` (share image), `noindex: true`
(not in search, not in `sitemap.xml`), `canonical` (a path or URL, when the page copies
another; else its own URL).

**Item pages** (`[param]/index.json`), least magic: the title is `<item name> | <section>` in the
template; the description is the item's `body`, else the template's `meta.description`, else
the site's; the share image is the item's cover, else the template's `meta.image`, else the
site's. The template's `meta.noindex` hides every item page; an item with `"placeholder": true`
gets `noindex` too. 404 is always `noindex`.

**Output:** `<title>`, `description`, `canonical`, `og:title` / `description` / `url` / `type`,
`og:image` (absolute: the R2 address or the site URL + the local path, the 960px size, with its
`width` / `height` from the image's sizes and `og:image:alt` from its alt text), `twitter:card`
(`summary_large_image` with a share image, else `summary`), `robots` when noindex, and the JSON-LD on
home (a Person: `name`, `url`, `jobTitle`, `country`). `bun run build` prints `[seo]` warnings
for indexable pages without a description (and no site default), titles over ~60 characters and
descriptions over ~160. `checkContent` validates `meta` and the defaults.

Pages are never placeholders: About is a normal page, indexed unless its `meta.noindex` is set.
Only source items can be placeholders.

### Map, Video and Embed

Three Add widget types on one shared frame (`src/widgets/embed/`): **Map** (an address or a
Google Maps link), **Video** (a YouTube or Vimeo URL; YouTube is always embedded from
`youtube-nocookie.com`), and **Embed** (pasted HTML, typically an `<iframe>`, or a page URL).
The Content tab is the link or code field, plus an ErrorRow if the value is invalid; the ratio lives on the
Layout tab's Size (Auto / Rows / Aspect). A new Video or Map starts on Aspect 16:9; Embed starts
on Auto. They load in the preview and on the published site regardless of the cookie banner.
Empty or invalid widgets are left out of the published page. A bare `<script>` in an Embed is
rejected: scripts go in Custom code.

### Cookie banner

A site setting (`content/site.json` `cookieBanner`, optional `cookieBannerText`), off by
default (the key is omitted). The published site shows **Accept** and **Decline** only, using
the site's Role colors. The choice is stored at `localStorage['ewcms:consent']` (`accept` or
`decline`) on that origin. When the banner is on, a **Cookie settings** link in the site footer
reopens it so the visitor can change their choice (always in the flow, so nothing jumps after
they have chosen). The banner and the link are omitted in the `?edit` preview. Map, Video and
Embed are not gated by it.

**Look** (omit a key for its default): `cookieBannerStyle` `bar` (default, across the page) or
`pill` (a fully rounded card floating in a corner); `cookieBannerPlace` `bottom` (default) or `top`; `cookieBannerSide`
`right` (default) or `left`, used by a pill only. Edited in Site settings > Cookie banner.

**Consent Mode.** With the banner on it always uses Google Consent Mode, with no switch. Google
tags in Custom code (`googletagmanager.com`, `google-analytics.com`, `gtag(`, a `GTM-` id) load at once, after a `gtag('consent','default', …)` that denies
`ad_storage`, `ad_user_data`, `ad_personalization` and `analytics_storage`. Accept sends
`gtag('consent','update', …)` with all four granted (Decline sends denied); a visitor who accepted
earlier is granted before the tag runs. Other Needs consent snippets (a Meta pixel) still wait for
Accept. A snippet mixing both is split by element. With the banner off, every snippet loads as
written, with no consent defaults, and the editor shows a warning in Site settings when Custom
code needs consent (a Needs consent snippet or a Google tag).

### Custom code

Site-wide HTML/JS (tracking, a booking widget), pasted as written and inserted raw into
the prerendered page. Edited in the editor: Site settings > Custom code. It does not run
in the `?edit` preview. Custom code is not per page: `ewcms check` rejects a `customCode`
key on a page.

**Site** (`content/site.json` `customCode`), optional; omit empty slots, and omit the
object when nothing is set. The keys are `headEnd` (end of `<head>`, after SEO and theme,
before the client module) and `bodyEnd` (end of `<body>`). Each slot is
`{ "html": "…", "needsConsent": true or false }`. When **Needs consent** is on and the
cookie banner is on, the snippet's Google tags load under Consent Mode and the rest is not
written into the HTML, and runs only after the visitor accepts. With the banner off, it
loads as written. The row meta appends ` · Needs consent`. Site code
runs once per visit and is not re-run when the visitor opens another page (it lives
outside `<main>`, which is all the client router swaps). A leftover `head` key is a
check error (rename it to `headEnd`). A leftover plain string is a check error (store
`{ html, needsConsent }` instead).


### Images

`src/cli/images.mjs` (runs before `dev` and `build`) converts every file in `media/` into
480/960/1600 px WebP files in `public/media/` and writes `.generated/media.json` with sizes,
a tiny blurred placeholder (LQIP) and the image's most vivid color. Templates use it for
`srcset`, `width/height` (no layout shift) and lazy loading. Unchanged images are skipped.
Images load lazily, except the first ones at the top of a page (`firstImages(i)` in
`src/render/helpers.js`, by template position): the first hero image, people/places card and
photography panel gets `loading="eager" fetchpriority="high"`, the next two `loading="eager"`.
Album pages load their first two slides eagerly, and About its image.
If `sharp` is missing, originals are copied and the site still works. Both output folders are
generated, so they're git-ignored. Sizes, format and quality are in `src/cli/image-variants.mjs`,
shared with images uploaded to R2 (below).

**Alt text and credits belong to the image**, not to the page using it: one entry per image in
`content/images.json` (`alt`, `credit`, `focal`), keyed by its `media/` path or R2
key, edited in the editor's Media window. Everything else refers to an image by its path only
(a source's `images` is a list of paths, `cover` and `image` are paths). Every `<img>` takes it from there (`altOf()` / `img()` in
`src/render/helpers.js`); thumbnails and repeats are `decorative` (`alt=""`). An image without
alt text renders `alt=""` and the build warns.

### Images on Cloudflare R2

The editor's **Media window** uploads images (its Upload button, or drop files anywhere on it,
several at a time; JPEG, PNG, WebP, AVIF, GIF or TIFF, up to 60 MB). The dev server treats each like an image in
`media/`: auto-rotated from EXIF, metadata stripped (no GPS or camera data), WebP at 480, 960
and 1600 px (never wider than the original). Each size goes to the R2 bucket as
`photos/<name>-<hash>-<width>.webp` (the hash of the original bytes: the same image gets the
same keys, uploads nothing the second time, and is cached forever). The original is not kept:
the largest size is the fallback `src`, and the key the content stores (e.g.
`photos/noor-01-3f9a0c1b2d-1600.webp`). Each tile shows "Uploading N%" then "Resizing…".

Each upload adds an entry to **`content/images.json`**: size, the keys of its widths,
the blurred placeholder and the accent color. The build renders `srcset`, `width/height` and
the placeholder from it, exactly like for `media/` images, without downloading anything from R2.
Publish commits it with the content (Save never writes it: uploads, alt text and deletes in the
Media window write it right away). A key missing from it renders as a plain `<img>` and the
build warns. **Delete** in the Media window (only for images nothing uses) removes every size
from R2 (`deleteImage`, a SigV4 `DELETE` per key) and the entry.

The content stores keys, not URLs: `mediaUrl()` / `imageOf()` (`src/render/helpers.js`) turn a
value into URLs when the page is rendered. A path that is in `media/` stays local, a full
`https://` URL is used as is, anything else is `site.json` `mediaUrl` + `/` + key (Site settings >
Images). So the image domain can change in one place, and existing images keep working.

The keys live in `.env.local` (git-ignored; template: `.env.example`). Only the dev server reads
them (`loadEnv` in `src/cli/vite-plugin-static-site.mjs`, R2_* only); nothing reaches the
browser or `dist/`. Uploads and deletes: `src/cli/r2.mjs` (SigV4 via `aws4fetch`, tested
against a mock S3 by `bun run test`). Without keys they say "R2 not configured: add keys to
.env.local".

Setup, once:

1. Cloudflare dashboard > **R2** > **Create bucket**, e.g. `eeliyarasta-images` (location:
   automatic).
2. The bucket > **Settings** > **Public access** > **Custom Domains** > **Connect Domain**, e.g.
   `images.eeliyarasta.com` (the domain's DNS must be on Cloudflare; it adds the record). Leave
   the r2.dev URL off: it is rate-limited and meant for testing.
3. **R2** overview > **Manage API tokens** > **Create API token**: permission **Object Read &
   Write**, **Apply to specific buckets only**: the bucket above. Copy the **Access Key ID** and
   **Secret Access Key** (shown once) and the **Account ID** (R2 overview).
4. Copy `.env.example` to `.env.local` and fill in `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`.
5. Restart `bun run dev`.
6. Editor > Site settings > **Images**: set the image address to `https://photos.eeliyarasta.com`,
   Save.

No CORS rule is needed: the dev server uploads, and pages only show the images.

### Album accent colors

Each person/place can set `"accent": "#hex"`. Without one, the accent is derived from the
cover's vivid color (greyscale covers fall back to the site accent). When you open an album,
GSAP tweens the CSS variable `--accent`, which tints the glass UI and the background glow.
`--brand` is the site's fixed color (`content/theme.json` `color.brand`, Theme › Color; left out,
the theme's own in `theme/tokens.scss`), never tweened: links, the menu's active item, focus
rings, the header's dot and the glass stay on it; the album `--accent` tints only the background
glow.

### Animations: one config, one engine

Markup only says **what** an element is: `data-anim="hero.title"`. All the **how** lives in
`content/animations.json`:

```jsonc
{
  "animations": {
    "fade-up": {
      "type": "reveal",
      "from": { "autoAlpha": 0, "y": 40 },
      "to": { "autoAlpha": 1, "y": 0 },
      "duration": 1.1,
      "ease": "expo.out",
      "trigger": "scroll",
      "start": "top 85%",
    },
    "split-chars": {
      "type": "split",
      "split": "chars",
      "mask": "chars",
      "from": { "yPercent": 110 },
      "to": { "yPercent": 0 },
      "stagger": 0.035,
    },
    "scatter-drift": {
      "type": "scatter",
      "drift": { "amplitudePx": 14 },
      "scroll": { "distanceVh": 55 },
    },
  },
  "targets": {
    "hero.title": { "animation": "hero-title" },
    "page.title": { "animation": "split-chars", "trigger": "load", "delay": 0.1 },
  },
  "interactions": { "...": "card cycle" },
  "transitions": { "...": "page curtain, accent tween, menu" },
}
```

**No defaults, no comments.** A value equal to its default is left out
(`src/render/defaults.js`): a section's `enabled: true`, `width: "contained"`, `height: "auto"`; a
widget's `size: "auto"` and `config.enabled: true`; a hero image's `layer: "back"`. Validation
reports a stored default, and the editor's save strips them. Keys starting with `_` (comments)
are refused anywhere in content: this README documents the shape. The animation library is the
exception: each animation carries every value it uses (there is no global layer below it).
Eases are GSAP's names (`power2.out`, `expo.out`, `none`, …) everywhere.

**Units in key names.** A number that isn't a GSAP property says its unit in its key:
`containedCols`, `speedPct`, `amplitudePx`, `rotationDeg`, `minDurationSec`, `distanceVh`,
`xPct`, `glideSec`, `intervalSec`, `wheelThresholdPx`, `wheelLockSec`, `dragThresholdPx`. GSAP's
own keys (`duration`, `delay`, `stagger` in seconds, `x`/`y` in px, `yPercent`, `scale`,
`autoAlpha`) keep GSAP's names and units.

The page scrolls natively (`src/client/scroll.js`); every ScrollTrigger reads the window's
scroll position.

The final spec for an element is
`animation ← target overrides ← its widget's element overrides ← data-anim-options`. Element overrides
are a widget's `motion.elements` (`{ "<target>": { … } }`), written by the visual editor. With
`"trigger": "scroll"`, reveals play once at `start`, or follow the scrollbar between `start` and
`end` when `"scrub"` is `true` or a number (seconds of smoothing).
Types (`src/client/anim/types.js`): `reveal`, `split` (SplitText chars/words/lines, masked),
`scroll` (from → to tied to the scrollbar between `start` and `end`, always scrubbed, linear by
default), `scrub-words`, `parallax`, `scatter` (hero image burst + endless drift + scroll depth),
`hero-title`, `hover-preview`. New effect = new type function + animation. Entrance animations
(reveal/split, played once on load or when scrolled to) and scroll-linked ones (scroll,
scrub-words, parallax, or any reveal with `scrub`) are all just animations: the library has e.g.
`fade-up`, `lines-up`, `grid-reveal`, `list-up`, and for scroll motion `parallax-y` (y 80 → -80
while it crosses the screen), `fade-scrub` (fades in from `top 95%` to `top 55%`) and
`scale-scrub` (0.85 → 1).

**Widget motion.** A widget (Layout, above) picks its animation in its own content:

```json
{ "id": "wdg-2fq0", "type": "image", "motion": { "animation": "parallax-y", "end": "bottom 20%" } }
```

`animation` is an animation id; every other key is a timing override (`TIMING_KEYS` in
`src/render/layout/motion.js`: duration, ease, delay, stagger, trigger, start, end, scrub). What
the animation does (type, from/to, split, …) only comes from the library. The widget renders
`data-motion="parallax-y"` and `data-motion-options` (its timing), and the engine
(`src/client/anim/engine.js`) builds it as `animation ← motion`. It animates the widget's
**content** (its children, or the animation's `children` selector, e.g. `[data-prow]` for
`list-up`), never the widget element itself; scroll positions are measured on that content.
Only the types that work on any markup can go on a widget (`WIDGET_ANIM_TYPES`: reveal, split,
scroll, scrub-words, parallax); `scatter`, `hero-title` and `hover-preview` stay on their
`data-anim` elements.

`data-anim` is still used for what is not a widget (curtain, header, menu) and for the
**elements** of composite widgets (hero images/title/meta). The old per-element hooks widgets
replace (text, image, form title, intro, grids, album grids/panels, projects list, the Album
widget) are gone: their targets were removed from `animations.json`.

**Validation.** A widget's `motion` must have that shape (`checkMotion`); an animation id that
isn't in the library (or a markup-only type) is a **Save error** in the editor and fails the
build (`motionProblems`). Saving `animations.json` checks every page, so removing an animation
that widgets still use is refused.

`prefers-reduced-motion` is respected everywhere: no widget motion, drift/parallax/splits or
scroll scrubs (content is simply shown), a quick crossfade
between pages.

### Visual editor (`?edit`, dev only)

A WYSIWYG editor for **text and animations** (`src/editor/index.html` → `src/editor/`). It only exists
while **`bun run dev`** runs: `bun run build` bundles just the public site, so `dist/` has no
editor page (`?edit` on the built site is an ignored param), no editor code and no editor endpoints, and the editor shortcut isn't in the
public bundle either (the code that connects the site to the editor sits behind
`import.meta.env.DEV`).

**Open it:** add `?edit` to any page of the dev site while running `bun run dev`:
`http://localhost:5173/?edit` (home), `http://localhost:5173/photography/people/?edit` (that
page). The URL's path is the page in the preview and follows it as you browse; the other editor
params come after it (`/about/?edit&tab=motion`). Shortcut: **Ctrl/⌘ + Shift + E** on any page
of the dev site opens that page in the editor (and from the editor goes back to the page). The
dev server serves the editor for `?edit` only to a top-level page: the preview iframe (which
loads pages with `?draft=…`) always gets the site, so the editor never opens inside itself
(`src/editor/lib/editor-url.js`).

Layout: the real site in a same-origin iframe, with a glass side panel. The page (or site part)
being edited is named over its page tabs (`PageHead.svelte`), a column on
the panel's 12px edges: a 32×32 filled square ← (**Back to pages**: back to the pages list in
**Pages**; an item template: **Back to theme**), beside a two-line title: its name, then its address (a path part: that
folder; a `[param]/` part, its slash too, in the widget accent; an item template: "Templates";
Header: "The menu and its labels"; Footer: "Its sections and widgets" — the pages list's
lines, `src/editor/lib/site-parts.js`). A `[param]` page has a **Preview** line
under it, its values in the widget accent (`Preview noor-vermeer / 2018 ▾`): the page of it the
preview and every tab show. It opens the item selector (`PreviewModal.svelte`), one step per
param, each listing only the values under the ones picked before it (`[year]` after
`[person] noor-vermeer`: her years), "Nothing found" and why when there are none; its crumbs
and Back go back a step. The page shown is remembered per page (`ui.previewAt`, editor state
only, never saved), else its first; links in the preview go to another. When its main widget
can't decide its pages, a warning line follows (only then: the head grows by it), e.g.
"No pages are built: [year] matches no property"; a click opens the main widget on that param's
row. In the editor and its preview such a page still has pages to edit it on (`unbuilt`
routes, at its pattern where a param matches nothing: `/people/noor/:year/`). The pages list and a page's view
swap with the editor's slide (`src/editor/lib/slide.js`, as the Sections panes): a page opened
comes in from the right, the list comes back from the left; reduced motion: no slide.

**Areas** (`src/editor/areas.js`, `AreaList.svelte`): the editor opens on one list, a card per
part of the site with what it holds (a 20px icon, its name, a count): **Pages**, **Media**,
**Sources**, **Theme**, **Animations**, **Site settings**, **History**, **About**. Each part opens from
there only (no top tabs, no footer buttons). Pages, Theme, Animations and Site settings open in
the panel (`ui.panel`: `pages`, `theme`, `animations`, `site-settings`; the list is `areas`; the
URL's `tab`; an old `tab=settings` is `site-settings`), under a head with ← **Back to areas**; Media, Sources and About open their window over the
editor (half-width cards under the list, two a row). About: ewcms's version for the site or
its update (see **Updates**), what ewcms is and the engine the site pins. An area not built yet (History) is disabled and says
**Coming soon**. Theme holds **Type**, **Layout**, and **Fonts and styles** (Coming soon);
Templates the item templates; Animations the default timing,
the Animations library and the **Page entrance**; Site settings the rest (name, SEO, forms,
redirects, images). **Edit** opens the page in the preview in Pages from any area.

**Pages list** (the Pages area, ← on the page head; `PagesList.svelte`, `src/editor/lib/page-tree.js`):
the site's pages one folder at a time, flat, on the navigation cards' color (`--c-page-card`,
warm sand; their paths and badges in `--c-page-accent`: a card's color says its type, as the
widget rows in a section card are teal: `--c-widget-card`, their title line `--c-widget-accent`, a hovered row a 1px ring of it at 50%: `--c-widget-line-hover`). Its header:
at the top the area's (← **Back to areas**, **Pages**) and **+** (Add page); in a folder ← (or
Esc) up one level, the folder's path, "Back to /parent/" and the same **+**. Going into a level
slides it in from the right, going back from the left. Then:

- at the top, **Site parts**: Header and Footer (no grip, no delete);

- one list in the menu's order (`header.json`, the order on the website): at the top **Home** and
  the other top pages (Home can move and leave the menu, never be deleted); in a folder its
  **root** row first (its own page, `/`, locked: a lock, no grip), with the **Own page** switch
  at its end when the folder has a normal sub page (off: `"ownPage": false`, see "Pages and
  URLs"; the row stays, quieter, and the first sub page is tagged **As /**: the folder's URL
  opens it), then its pages. The grip drags one to another place (the menu's order, one undo
  step). Its `[param]` page is pinned last (a lock and a tag with its count of pages:
  "per item · 4", or "per [person] · 4" in another; 0 (no item matches, or its main widget can't decide) is amber; a
  double click goes into it, where its own `[param]` page can be
  added: + is off once it has one). A plain page's level: its root row and "No sub pages yet";
- **Not in the menu**: every page that isn't in the menu, the whole site's (**All**) or this
  folder's (**This folder**; no filter at the top), in the site's order (home first, then by
  path).

A row without a grip or a lock has no empty icon column: its text starts 12px in.

Linking is a drag: a row from the menu list into Not in the menu takes it out of the menu, a row from
Not in the menu into the menu list puts it in the menu there. The row in hand leaves its place and a
dashed placeholder card shows where it lands (Not in the menu has no order of its own: it waits at
the page's place in the site's order); a drop that can't land shows why in red. A page of another folder dropped on a folder's menu list
**moves** into that folder and into the menu there, in one op on disk (its address changes,
links follow, no redirect: pre-v1), unless a page of that name is there already or the name is
reserved at the top (`home`, `404`, `edit`, `assets`, `media`, `sandbox`: `RESERVED` in
`src/render/files.js`, for adding, renaming and moving alike). 404 and `[param]` pages don't move. The website's dropdowns
show a folder's "All …" link first, as its root row is first here.

Rows show only their own segment under the folder (`people/`; elsewhere the full path) and
titles and paths as written. A click selects a row and shows it in the preview; a double click
(or Enter) goes into the page's level (any page: a plain one shows its root row and "No sub
pages yet"), and on a level's root row, Home, 404, Header or Footer opens it (its Sections,
Page motion, Style, Settings tabs; Header and Footer have their own). Every row also has a quiet **edit** button (a pen, 30% until hovered or
focused, like the trash) that opens that page's Sections the same way in one click (no select,
no drag; Header and Footer open theirs; a `[param]` page that builds no pages too, to fix its main widget). A row's end is fixed 24px slots, `copy | trash | ›` (copy: Duplicate; `›`: a click goes inside)
(an empty slot where a row has no trash, as Home, 404, Header and Footer), so the buttons line up; the
`›` (muted) marks a page with pages inside (there are no counts of sub pages). A level's root
row ends with edit, then its Own page switch (or its empty place). A dot after a
title: unsaved changes in its file; an eye: hidden from search. Pages › Header has the menu's
labels and dropdowns. **+** opens **Add page** (title -> URL name, In the menu; or a **[param]
page**: a template with a source and a param name, `[slug]` by default, one per folder, none at
the top; in a `[param]` folder only this kind): a new folder with its `index.json`.
**Delete** asks over the row: one line (the trash, then Cancel) when nothing links to it; a page in
the menu or linked to gets a panel over the rows below (nothing moves) asking where visitors and
links should go (its parent page by default, another page, or no redirect: its menu items go
too, on disk with the folder: header.json never points at a page that is gone). The address is renamed in the page's Settings tab (**Address**: the whole folder moves). These
keep links and redirects up to date (see "Redirects") and say so in a toast. Names are slugs (a-z,
0-9, dashes); home and 404 can't be renamed or deleted. Adding, renaming, moving and deleting write to disk
right away through the dev server (`POST /__editor/pages`), one at a time (one asked while
another runs waits); the menu edits are normal edits (Save), except a move's link and a
delete's unlink, which the op writes with the files.
Renaming or deleting a page with unsaved edits asks for Save first. Publish commits the new and
removed files. `&pages=/people/` in the URL reopens the list on that folder. There's also a phone
(390 px) preview toggle.

In the Content panel every **section** of the page is a box (Section 1, 2, …, with its name
under it when it has one): ↑ / ↓ move it, **Duplicate** copies it below (new ids), **Delete** asks first (over the card: the trash then Cancel), the switch
turns it on/off, and the caret folds it. Under the bar are its section settings (**Name**, the whole row, empty by
default, with the `#anchor` it makes shown under it, or what's wrong with it: taken by another
section on the page, …; then side by side **Height**, five quiet icon buttons with tooltips: custom
(a **Rows** number field appears below: the section's rows, the ones below its last widget
empty space; picking it starts from the section's rows), fit
content, 1/3, 1/2 or the full screen, each icon the screen with that share filled (the content
is always centred), and **Width**, two such buttons: contained (a centred band in the screen)
or full width (a band edge to edge)) and its **widgets**, in order, each with ↑ / ↓, Duplicate,
Delete and on/off (the rows on the widgets' card color, teal `--c-widget-card`, the widget's
title in `--c-widget-accent`); **Add widget** adds one below the others, **Add section** at the end a
section (empty, or with a widget). Clicking a widget (or a text of it in the preview) opens the
**widget inspector**: **Content** (its widget settings, from the registry), **Layout**
(see below) and **Motion** (the widget's animation and timing, the same view as in the Motion
tab). Its head row is the quiet ← (back to the sections) and the widget's name. A list field (hero images,
photography panels) has its items in boxes with ↑ / ↓ / Remove and an
**Add** button (a new image opens the Media window). Each of these is one undo step. Typing in
a field (a number in Layout too) is one undo step until you leave it, press Enter or pause for a
second. A field's **Source** switch binds it to an item (see "Bindings").

While the **Content** tab is open the preview is a layout canvas (always; there is no toggle):
a **click** picks a widget (its inspector opens; a click on another widget switches to it), a
**click on empty space** (no widget, handle, circle or link line) or **Esc** drops the
selection (the panel shows the sections again), **dragging** moves it and the **handles** on
its edges and corners resize it, snapping to the section's columns and its real rows; Esc
cancels, and a drag is one undo step. A drag starts from where the widget is shown and also
stores where the section's other widgets are now (their real rows, see Layout), so what you see
is what is stored. An aspect or auto widget's rows follow its width: only its sides resize (the
whole left or right edge is a grip, not only its middle handle). A widget added from the editor
is Rows, 40 columns × 6 rows; a Text Auto, 80 columns wide; a List Auto, all 120; a Hero the section's full width × 68 rows (about a screen under
the header at 1440 × 900; a type's `added: { span, rows }`; `added.lang.<lang>`: its texts on a site in that language, e.g. a Contact form's in Dutch). A
**double click** on a text edits it in place (until you click elsewhere, press Esc or Enter in
a one-line text); a double click on an image or a bound value opens its field in the panel.
Links, buttons and forms in the preview don't act on clicks (Alt+click follows a link).
**Links:** the selected and the hovered widget show a small circle above their top edge and one
below their bottom edge. Drag a widget's **top circle onto another widget's bottom circle** (the
widgets it may follow show theirs while you drag: its section's, none that would make a loop)
to link it: it follows that widget from then on, staying where it is (the gap is the rows
between them now, negative when they overlap). Leave a widget immediately under another (their
columns overlapping) and it is linked automatically with gap 0: a solid bar on the joined edge,
with **Detach** (it stays where it is). The same Detach is in the Layout tab. Existing pages are
not rewritten when they load. Drop the circle anywhere else to unlink it (it stays on the row it
shows). A line joins each leader's bottom to its followers' tops (with the gap next to the
selected widget's; a gap-0 follow shows the bar instead); click a line to select that link and
press **Delete** (or Backspace) to remove it. Dragging a gapped follow up or down keeps the link
and changes its gap (its label shows it); moving a gap-0 follow off the edge unlinks it. The
widgets that follow a leader move along live. A filled top circle marks a widget that follows one.
**The grid** shows by itself, only while a widget is selected (or dragged or resized), and only
for that widget's section: its square cells as faint white lines (6%, every 5th 12%; the accent
is for the selection, the circles and the link lines). Nothing selected: no grid. The canvas lives in the preview's own layer (`src/editor/overlay.js`,
a Shadow DOM). In the **phone preview** a drag edits the widget's phone area on the 60-column
grid, snapping to its cells, and links are the phone's: a widget without a phone area starts
from its desktop area halved, and its first phone drag or link gives it its own (its desktop
link comes along, the gap halved). Preview uses the site normally.

The **Layout** tab (`LayoutTab.svelte`) holds only what can't be dragged, for the layout the
preview shows (switch it with the phone toggle in the panel's head). At the top, read only,
where it is in cells (`col 61 · row 12 · 40 × 18`: its column, the row it shows, its width and
the rows it spans, the phone's in the phone preview) and its link (`follows <widget>, gap -10`,
or free); links and gaps are dragged in the preview. Then **Size** as buttons (Auto | Aspect |
Rows; with Aspect its ratio as buttons with their outlines, portrait and landscape side by side, or Custom "w:h"), the layer with Down / Up (desktop) and **Reset phone** (phone), which removes every phone area
and link of the section's widgets (they show their desktop layout halved again).
**Theme** is `content/theme.json`: **Color** (Brand color: a hex field, `#rrggbb`, with a swatch
that opens the color picker; empty: the theme's `--brand`, shown greyed), **Typography** and
**Layout**; the preview follows every value as you type. A **palette slot** (Theme › Color's
Palette, a page's Style tab) is a card like an image's: its swatch, its name (Background end, Near
background, Middle, Near text, Text end), its hex (a page slot that
follows the site: a dimmed "Site color"), a droplet and the reset arrow. The swatch or the droplet
opens the **color picker** under it (`ColorPicker.svelte` in `ColorSlot.svelte`, no library): a
saturation / brightness square, a hue slider, the tabs Hex / RGB / HSL / HSB (it reopens on the last
one used; the editor's state only) and an eyedropper where the browser has one (`EyeDropper`). A
color is always an opaque `#rrggbb` in the files (never `hsl()`; opacity belongs to the roles).
**Theme › Typography** sets the text styles' sizes (fitted text keeps their proportions): min and
max in px and the line height, saved in `content/theme.json` `typography`; the preview follows as
you type.

**Buttons:** action buttons are `Button.svelte`, with five looks: default (filled), primary
(the main action, light), danger (red), ghost and link. Ghost has no fill at rest and the normal
text color; on hover it gets the `--field-hover` fill and white text. Utility tools (phone view,
undo / redo, back, close, and Sources / Pages / Media beside the page menu, each with its
tooltip) are ghost. A button with an icon and no text is automatically a 32×32 square, in any
look (the filled default Add page + stays filled).

The preview follows the section and widget settings, places and on/off right away (classes
and CSS variables, `src/editor/layout-sync.js`). **A server render is opt-in.** By default an
edit renders nothing: a text, a Button's link, a List's gap, a deleted widget, a section's
shade, place and tile, the header's labels and the site's name are written into the preview
itself. A widget type lists the keys whose change needs new HTML in `renderOnChange` (a setting's
key, or `config.<key>`; the widget format in `src/widgets/index.js`: Image `src` and `caption`,
the Text `body` when its edit ends, Embed, Video and Map their address, the Hero `style` and
`images`, the Form's texts, fields and `config.target`, the List's items, template, arrangement,
columns and Carousel settings; a site's own widget must list its own, or `[]` if nothing
re-renders: a type with no list is not registered), a section its background
image and fit; the type, the source and `config.missing` of any widget, and a value bound to an
item's property, always do. A change to a listed key (or a widget or section added or copied)
has the dev server render just the sections it touched from the editor's copy of the page (`POST
/__editor/render`) and the preview swaps them in and mounts the page again, without a reload.
A field that is none of listed, written in place (`inPlace`) or kept (`blank: 'keep'`) fails a
test. An item template or a source edited: the sections whose Lists use it (or show its values) are
rendered again the same way (`src/widgets/list/template-uses.js`), the template editor's
preview too. The preview loads again only for an edit that changes the routes or the menu
(`src/editor/lib/needs-reload.js`, by file: an item or page added, removed or moved, a slug, a
name the menu lists; the menu, the site settings, images and UI strings); templates, the footer,
animations and redirects never. Other pages render from the unsaved edits too: the editor sends them to the dev server (`POST
/__editor/draft`, cleared on Save), which renders dev pages from them.

**Pages › Header** (a site part: **Site parts** at the top of the pages list, or click the header
in the preview) edits `header.json` and the header's labels (`strings.json` `header`: the menu and close
buttons) in three tabs: **Menu**, **Elements** (title, logo, CTA button, labels) and
**Style** (the header's height: **Height (rows)** and **Height (phone)**, empty: the theme's and
desktop's, a reset arrow on a value of its own; the preview takes them at once, no reload). The menu with its items: label,
link (a page from the page tree, or External URL with its URL), ↑ / ↓ / Remove, **Add link**,
and a dropdown: the items of a source, or **Dropdown links** (one level) and the
"all" link's label. The preview renders the menu again on each change; undo works as anywhere. On a `[param]` page the page head's **Preview** line
picks which of its pages the preview shows.

**Sources** (in the areas list) opens a window on the files in `content/en/sources/` (with their
item counts): click one to edit its items, **←** goes back to the files. A grid's Source edit
button, or a click on a person/place/project in the preview, opens straight into that item. In
a page open in Pages, a group whose texts come from a source (a person on their page) shows its file
(`people.json`) as a button in its bar (beside each field only when a group mixes sources): it
opens Sources on that item (with a property highlighted: `&property=` in the URL). What Sources
shows comes from the source's schema (see "Sources & schemas").
**The order is the source's**: each item row has a grip; drag it (or Alt+↑/↓ on it) to move the
item, and Save writes the new order to `sources/<id>.json`. Every List of that source (All, From
URL) shows its items in that order; there is no per-List order. A List's **Custom** items have
the same grip in its Content tab.

Fields come in rows: two `half` fields (a schema's or a widget type's `width: "half"`) share
one, a lone half takes the row, and a panel under ~340px shows one column. The bar of the
section you are scrolling through stays on top of the panel. The footer sums up what's left in
one line (`Unsaved changes`, `2 changes to publish`, `All published`); its tooltip has the
details (files, commits not pushed, the last save).

**Image fields** show the image (64 px), its file name and sizes (`1600×2000 · 3 sizes · R2`,
`1280×1600 · local`); no text input. The thumbnail or **Change** opens the **Media window**
(also the images button in the toolbar): every image, R2 and local, filtered All / R2 / Local,
with Upload (see [Images on Cloudflare R2](#images-on-cloudflare-r2)). The selected image shows
its sizes, where the content uses it (click to go there) and its alt text. Opened from a field,
**Use this image** puts it in the field (one undo step). **Delete** is offered only for images
nothing uses: an R2 image loses all its sizes, a local one its file in `media/` (the next
Publish commits that removal). `&media=<key>` (and `&pick=<field>`)
in the URL reopens it.

**Refresh** keeps your place. The URL holds the page (its path), the tab, Menu/Footer and the open Sources item, so a shared link opens the same view:
`/photography/people/?edit&source=people&item=noor-vermeer` (`tab`: pages (the **Pages** tab), settings, preview;
the page's own tab, Sections | Page motion | Style | SEO, is kept per page in sessionStorage; `view`: header,
footer; `animation`: Animations > Motion's Animations library, open on that animation). Open/closed sections, the selected field or Motion
element and the scroll positions are kept per browser tab in sessionStorage. See
`src/editor/svelte/persist.js`.

| mode        | what it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Preview** | The ▶ toggle in the toolbar (or Ctrl/⌘+E), not a tab: use the site normally. The mode tabs hide (the toolbar stays put); the panel shows unsaved changes per file with _Discard_, and what is saved but not published. Off again: back to the tab you were in.                                                                                                                                                                                                               |
| **Content** | Animations pause. The preview is a layout canvas: click a widget to open it, drag it and its handles to move and resize it, double-click a text to type in it (Enter ends a single-line field; multi-line fields take Enter as a line break). The panel lists the same fields as inputs, and both stay in sync.                                                                                                                                                              |
| **Motion**  | In the Sections tab too: select a widget's row and its motion opens in its card. Pick its animation (the info button lists what it moves, start and end) and set its own timing (duration, ease, delay, stagger, trigger, scroll start/end/scrub); what the animation does is edited in Animations > Motion's Animations library. A row's ▶ (**Replay**) runs that widget again, and the **Scroll** field moves the page through it. |

In the edit modes, clicks select instead of following links (in Content no link, button or
form acts). Hold **Alt** to click through.

In the editor and in `animations.json` (`animations`) it is an **animation**. A page's
motion is in its **Sections** tab, in the same tree as its sections and widgets (there is no
Element motion tab any more). Each widget row shows its animation as a quiet tag ("none"
without one) and a ▶ **Replay** button (disabled without an animation); a widget with
`data-anim` elements inside it has a chevron that lists them under its card. Select a widget
and its motion opens in its own card, under its row: its **Animation** (none or any widget
animation; the pen opens it in the library, the info button lists its properties with their
start and end values), then its timing (stored in the widget's `motion`). Only the timing
fields the widget sets for itself show; **Customize timing** shows the rest. Scroll start and
Scrub show only when it plays On scroll, Stagger only when the animation moves several
elements in it, and the **Scroll** field (after them) moves the page through the widget. Click
an **element** in a widget's list (or under **Outside the widgets**, the curtain and header,
after Add section) to edit it in place; choose where its edits go:

- **This widget**: the widget's `motion.elements["<target>"]` in the page file, e.g.
  `"motion": { "elements": { "hero.title": { "animation": "stagger-up" } } }`. Only the elements with
  that `data-anim` name inside this widget. This is how you give a widget's element a different
  animation without touching templates (`animation`, plus timing only). A widget with only elements
  has no `animation`. Elements outside the widgets (header) only have **All**.
- **All "target"**: `targets["hero.title"]`. Every element with that `data-anim`.

A widget's timing fields (`TIMING_KEYS` in `src/editor/svelte/motion.js`) follow the reset
arrow rule: a value of its own is bright with a reset arrow (back to the animation's value, one
undo step); an inherited value is dimmed but still editable (an edit gives the widget its own);
the yellow dot after a label means unsaved, as everywhere. An element's timing fields each have
a **Custom** switch. Off (a faint "inherit" before it): the field's control shows the inherited
value, dimmed and inert (no clicks, no focus); nothing is stored. On: the inherited value is
copied to the chosen scope as a start and can be edited; switching off removes it (one undo
step). Everything else the animation does is read-only here.

In the Sections tab the preview's clicks arrange (a click picks a widget): the page's
animations stand still, except while a Replay or the Scroll field plays them; they stop again
when the widget's motion closes, a text edit starts or the clicks change. A page's Page motion
tab holds the page's own cards (the preview's clicks arrange there, as on Sections): **Scroll backdrop** (its backdrop), then **Page entrance**
(how visitors arrive at this page: the page's curtain, Site default or Off (page fade), with
a link to Animations > Page entrance). The Animations library and the default timing are in Animations > Motion (an
element's Animation edit button opens the library there), next to the one **Page entrance**
section (the site's curtain and page fade). The library is the only place that defines what an animation
does: pick an animation to edit `animations["fade-up"]`, every value including timing, and add
or remove from/to properties. There is no global default layer: each animation carries every
value it uses, so what you see in the library is what it does. Edits play in the preview at
once; **Replay** runs them again. Seconds are in the labels: `Duration (s) / ease`,
`Delay (s)`, like the curtain's rows. The list shows how many widgets and elements on this page use each animation and which `data-anim` names
use it on the site.

Older non-timing overrides on an element or `data-anim` name (e.g. a parallax `speedPct` in
`targets`) are listed in a notice in the element view: **Move to animation** copies them into
the animation (which changes it for every element using it), **Drop** removes them.

Shortcuts: **Ctrl/⌘+E** toggles edit mode, **Ctrl/⌘+S** saves, **Ctrl/⌘+Z** / **Shift+Ctrl/⌘+Z**
undo/redo, **Esc** deselects (a dialog first, then the selected link, then the widget).

**How text maps to JSON.** Templates mark text with the `ed()` helper, e.g.
`<h2${ed('pages/about/index.json', ['sections', 0, 'widgets', 0, 'headline'])}>` (in a widget type:
`widget.ed('headline')`), which renders `data-edit="pages/about/index.json#/sections/0/widgets/0/headline"` (a
JSON Pointer). Use `ed(file, path, 'multiline')`
for multi-line text (`\n` ⇄ `<br>`), `'number'` for numbers and `'words'` for text rendered one
`<span>` per word (the hero name: edited as plain text, re-split into words and re-animated after the edit). Page copy (titles, intros) lives
in each page's `pages/<page>/index.json`, shared copy (nav) in `site.json`, for this reason. The editor only ever writes
existing JSON files in `content/en/pages/`, `content/en/sources/`, `content/en/synced/`, `content/en/strings.json`, the shared files at `content/` and `content/templates/` (the
content folder: `ewcms.config.mjs`; the folders: `src/render/files.js`); only the pages list (and Address) creates, moves or deletes page files, and the template and synced section operations (`POST /__editor/templates`, `/__editor/synced`) their own files.
These editor markers (`data-edit`, `data-edit-type`, `data-edit-inline`, `data-sec`, `data-widget`,
`data-curtain-edit`) are only rendered by the dev server; `bun run build` leaves them out
(`renderRoute(route, content, { editable })`), which makes the built HTML about 9% smaller.

**Save and Publish**

- **Content checks** (`src/render/validate.js`): broken JSON in a content file stops the build and
  the dev server with the file, line and column (the editor shows the same error). Save checks
  the shape of every file first (pages are objects, a `[param]` page names its source, sources
  are lists of objects, `site.json` has `name` and `url`, `animations.json` has `animations`,
  `targets` and `transitions`) and writes nothing when one is wrong; files are written to a
  temporary file and renamed, so a crash never leaves half a file.
- **Save** (**Ctrl/⌘+S**) writes the changed files to `content/en/` on disk. That's a **draft**:
  the preview (and Preview) shows it, and nothing leaves your machine. The preview shows the
  edits already: it reloads only when what was saved changed the routes or the menu (as
  above), and an item page whose slug moved is shown at its new path; the editor keeps its
  tab, scroll, open groups, selection and undo history.
- **Edits outside the editor** (your IDE, a `git checkout`) are picked up too: the preview
  reloads, and the editor takes the files on disk with your unsaved edits on top (a "Changed
  on disk" note; undo history starts over for that change).
- **Publish** commits **every saved change in the site folder in one commit** (content, theme,
  images in `media/`, other files) and pushes it, so you can batch many edits into one publish.
  Files in the site's `.gitignore` (`.env*`, `node_modules`, `dist`, `public/media`, …) are
  never committed. The dialog lists the changed files grouped (content, sources, templates,
  theme, media, other) with the number of changes, `+/-` lines or the size, and any earlier
  commits on the branch that aren't pushed yet, and asks for a commit message. If you have
  unsaved edits it offers to **save them first** and include them.
  - It refuses, with nothing staged, when a changed file looks like a secret (`.env`, `.env.*`
    but `.env.example`, `.dev.vars`, `*.pem`, `*.key`, `id_rsa*`, `*.p12`) or is over 95 MB
    (add it to `.gitignore` or remove it), when HEAD is detached, a rebase, merge or
    cherry-pick is in progress, or git has no name and email (`git config user.name`/`user.email`).
  - Then `git add -A -- .` and `git commit -- .` (the site folder only, even inside a bigger
    repo; hooks run). If the commit fails (e.g. a hook), only what Publish staged is unstaged.
  - With an upstream it runs `git fetch origin <branch>` and, when GitHub has new commits,
    `git rebase origin/<branch>` (your unpushed commits on top). If GitHub changed the same
    files, the rebase is aborted and the dialog lists them: your commit stays on this machine;
    resolve it in the terminal (`git pull --rebase`) and Publish again.
  - Then `git push origin <current branch>` (`-u` for a branch not on origin yet). On success it
    links to the commit on GitHub. If the fetch or push fails (e.g. git has no GitHub login on
    this machine), the commit stays local, the error output is shown, and **Retry push** pushes
    it later without a new commit.
  - It never forces a push, skips hooks, stashes, resets, cleans, edits `.gitignore` or
    resolves a conflict, and runs one publish at a time.
- The panel footer always shows how many **saved changes aren't published** yet (and commits
  not pushed).

The endpoints live in `src/editor/server/editor-server.mjs` (`/__editor/content`, `/save`, `/draft`,
`/render`, `/status`, `/upload`, `/media`, `/pages`, `/publish`). Load, save, status and publish
go through the **data layer**: `createLocalDataLayer()` in `src/editor/data/` in the editor, and
in `src/editor/server/local-data-layer.mjs` on the dev server (the site's files and git repo),
the same `load()`, `save(files)`, `status()` and `publish(message)` in both. They exist only on the dev server, accept **only requests from this machine**
(loopback address, localhost `Host`, same-origin `Origin`); Save only writes the content files in
those folders, and Publish only commits the site folder. The GitHub links come from the git remote, else from `ewcms.config.mjs` `repo`. Git runs without a shell and never prompts in the terminal, so pushing
needs a working git login for GitHub on the machine running `bun run dev` (e.g. `gh auth login`
then `gh auth setup-git`).

All JSON is written by the same formatter (`src/editor/lib/json-format.js`), so saves only
change the lines that changed.

**Later:** adding, removing and reordering album images isn't in the editor yet (replacing one is:
Change in its field, see the Media window above). Edit
`content/en/sources/*.json` by hand for that.

### Design notes (the theme: `theme/`)

- Black background, off-white type. Display: **Momo Trust Display**; UI/body: **DM Mono**
  (Google Fonts, `display=swap` with serif/monospace fallbacks).
- Glass UI (`.glass`): blur + saturation backdrop filter, a flat translucent fill (faintly
  tinted by the album accent, no gradient), a thin inner highlight border and a soft shadow. The blur lives on `::before`, so glass nested in glass (nav pill →
  dropdown) still blurs the page behind it.
- The normal system cursor everywhere (no custom cursor), and nothing follows the mouse: the hero
  images only drift and react to scrolling, and the project list preview sits next to the hovered row.
- Navigation opens on **click only** (never hover): Photography (People, Places with names),
  Projects, About, Home. Small screens get a full-screen glass menu.
- Inspiration: Gregor Collienne and Hannah Miles (home hero), Faint Film (album slider/grid),
  House of Yellow (a proper website with sections and a big footer).

## Breaking content changes 0.8.0

The shared files moved out of the language folder: `content/en/settings/` is gone, its files
sit at the content root, next to `templates/` (they are the same in every language), and
`nav.json` is `header.json` (the Header). `content/en/` keeps only `pages/`, `sources/` and
`strings.json`. A leftover `content/en/settings/` is an error (`ewcms check`, the build and the
editor) that says where its files go. The `strings.json` key `nav` is `header`
(`header.menu`, `header.close`, `header.clock`, and the other header labels). No converter; per site:

```sh
cd content
git mv en/settings/site.json site.json
git mv en/settings/nav.json header.json
git mv en/settings/footer.json footer.json
git mv en/settings/animations.json animations.json
git mv en/settings/images.json images.json
git mv en/settings/redirects.json redirects.json
```

Then, in `en/strings.json`, rename the `"nav"` key to `"header"` (the files' other contents
don't change). In the engine: `NAV` is `HEADER` (src/render/files.js), the
render content's `nav` is `header`, `ROOT_FILES` lists the shared files (the language folder's
are `LANG_FILES`), and `@site-content` is the content root (`@site-content/animations.json`).

Also in 0.8.0 (see CHANGELOG.md): a site needs its own `theme/`; the
contact form imports `ewcms/server/contact` (was `ewcms/functions/contact`); a List's `heading`,
`config.seeAll` and `config.properties` are gone (a Text and a Button widget next to the List;
leftovers only warn); an item template is one section (`name`, `clickable`, `preview.from`,
`layer`, `config.gap` in cells).

## Breaking content changes 0.4.0

The List widget: Arrangement **Rows** is gone (write `"columns": "1"`; the validator says so).
Carousel is available (Arrangement **Grid** | **Carousel**). `config.missing` is now on every widget (Content tab; default Hide).
Fixtures never used Arrangement Rows.

Bound values are **parts** now (see "Bindings"), and what a source's item has is its
**properties** (a widget's own inputs are its **settings**). Nothing reads the old shapes: `ewcms
check`, Save and the build report them as errors that say what to write. There is no converter;
change them by hand (or with a one-off script):

| Where                       | Old                                         | New                                                |
| --------------------------- | ------------------------------------------- | -------------------------------------------------- |
| a bound value               | `{ "bind": "role" }`                        | `[{ "property": "role" }]`                         |
| a bound value with a format | `{ "bind": "year", "format": "({value})" }` | `[{ "property": "year", "format": "({value})" }]`  |
| a part, a Text run          | `{ "field": "role" }`                       | `{ "property": "role" }`                           |
| a Text count run            | `{ "count": { "source": "people" } }`       | `{ "property": "people" }` (and a space before it) |
| a Text count of the items   | `{ "count": { "of": "items" } }`            | gone (no replacement)                              |
| a source's `*.schema.json`  | `"fields": [ … ]`                           | `"properties": [ … ]`                              |
| a widget's `source.where`   | `{ "param": "person", "field": "slug" }`    | `{ "param": "person", "property": "slug" }`        |
| a custom widget definition  | `fields: [ … ]`                             | `settings: [ … ]`                                  |

Also: a count renders in the text's own look (`"4"`, not a superscript `"04"`; the `ts__count`
class is gone); a name that is neither a property nor a source is an error with or without a
widget source (it was a warning without one); a property in the source's schema is never a
source of the same name, even when the item leaves it empty; a widget whose bound properties
are all empty (missing, `null` or `""`; `0` and `[]` are values) isn't rendered; typed text
reads `}}` as a literal `}` (as `{{` is a `{`); `isBinding` / `bindingsOf` / `formatted`
(bindings.js) and `countText` / `fieldText` (text.js) are gone (`parts.js`, now `elements.js`: `isParts`,
`isWhole`, `partText`, `parseTyped`); `src/render/field-types.js` is `property-types.js`
(`PROPERTY_TYPES`, `SOURCE_PROPERTY_TYPES`, `SETTING_TYPES`). In the editor: **+ Property**,
**Text with properties**.

## Breaking content changes 0.3.0

A Text widget's whole-widget `"fit"` is refused: `ewcms check` reports it as an error. A text widget
scales as a whole with Scale to fit (`"scale": true`, the pop-up's Layout switch) instead, and one
line fills the width with Fit width (that line's own `"fit": true`). The old cqi caps on the text
styles are gone; Scale to fit replaces them. Content already on the 0.2.0 names needed only this
change (done by hand; the one-off converter that shipped with 0.2.0/0.3.0 is gone):

| Where         | Old                              | New                            |
| ------------- | -------------------------------- | ------------------------------ |
| a Text widget | `"fit": true` (the whole widget) | `"scale": true` (Scale to fit) |

Also in 0.3.0 (the editor, no content change): the side panel's first tab is Pages (Back to
pages); a page's Motion tab is split into Element motion and Page motion (Scroll backdrop, Page
entrance); the widget pop-up has Content | Layout tabs; per-line Fit width and Scale to fit
replace the whole-widget fit; the theme's Transition* / TransitionBackdrop files are Entrance* /
ScrollBackdrop (CSS classes `entrance__*`, `scroll-backdrop__*`); the engine's tests are by
topic, not by version.

## Breaking content changes 0.2.0

0.2.0 renamed things in a site's content. Nothing reads the old names. Sites that still had the
pre-0.2.0 shapes were converted once (by hand, or with a one-off script that shipped with 0.2.0 /
0.3.0 and is no longer in the engine). The table is the changelog of what changed:

| Where                                         | Old                                            | New                                            |
| --------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| widget ids (and every link to them)           | `"b-xxxx"`                                     | `"w-xxxx"`                                     |
| `settings/animations.json`                    | `"presets": { … }`                             | `"animations": { … }`                          |
| `settings/animations.json`                    | `targets["…"].preset`                          | `targets["…"].animation`                       |
| a widget's `motion`                           | `"anim": "fade-up"`                            | `"animation": "fade-up"`                       |
| a widget's `motion`                           | `"parts": { "hero.title": { … } }`             | `"elements": { "hero.title": { … } }`          |
| an element in `motion.elements`               | `"preset": "stagger-up"`                       | `"animation": "stagger-up"`                    |
| a page's `transition`                         | `{ "preset": "none" }`                         | `{ "curtain": "off" }`                         |
| a source's `*.schema.json` field              | `"type": "longtext"`                           | `"type": "multiline"`                          |
| a source's `*.schema.json` field              | `"key": "images"` / `"key": "image"`           | `"key": "photos"` / `"key": "photo"`           |
| a source item (people, places, projects)      | `"images": [ … ]` / `"image": "…"`             | `"photos": [ … ]` / `"photo": "…"`             |
| a widget's binding                            | `{ "bind": "images" }` / `{ "bind": "image" }` | `{ "bind": "photos" }` / `{ "bind": "photo" }` |
| `settings/animations.json`                    | `"image-reveal"` (the animation)               | `"photo-reveal"`                               |
| `settings/animations.json`, `motion.elements` | `"place.card.image"` (the target)              | `"place.card.photo"`                           |
| a widget's `motion` or an element             | `"animation": "image-reveal"`                  | `"animation": "photo-reveal"`                  |
| `settings/site.json`                          | `"ogImage"`                                    | `"ogPhoto"`                                    |
| a page's `meta`                               | `"image"` (its share photo)                    | `"photo"`                                      |
| the site's `package.json` scripts             | `"images": "ewcms images"`, `--no-images`      | `"photos": "ewcms photos"`, `--no-photos`      |
| a Button widget                               | `"fit": true`                                  | (dropped: its label's style size)              |

A theme's own widget code (not content) needs, by hand: field type `'block'` is
`'multiline'` (also in `ed(…, 'multiline')`); the third argument of `render(data, ctx, widget)`
is called `widget` in the docs (only the name); a widget field's `type: 'image'` is `'photo'`
(also a list's `src: 'image'`); the edit type `ed(…, 'image')` is `ed(…, 'photo')` too. The editor's URL
`&anim=` is `&animation=`.

The commands are `ewcms photos` (was `ewcms images`) and `--no-photos` (was `--no-images`).
"image" stays only where it names the DOM element or an outside standard: `<img>`, the
`og:image` tags and `summary_large_image` (the output is unchanged), MIME types `image/*`, CSS
`background-image`, `as: 'image'` and icon names. Photos keep their names: the Photo widget
(`"type": "photo"`), a hero's and a backdrop's `"photos"`, the field types `photo` / `photos`,
`settings/photos.json` and the CSS classes.

## Deploy

A site deploys like any static site: build command `bun run build`, output `dist/`.

**Cloudflare Pages:** build command `bun run build`, output directory `dist`. It reads
`dist/_redirects` and runs the site's `functions/` (the contact form re-exports
`ewcms/functions/contact`: set its variables, see "Contact form"). Pages' own dependency step does not
detect `bun.lock`: set the build variable `SKIP_DEPENDENCY_INSTALL=1`, make the build command
`bun install --frozen-lockfile && bun run build`, and pin Bun with `BUN_VERSION` (1.4 or newer).
`bun install` installs ewcms from GitHub by the commit in the site's `bun.lock`, so the build machine needs read access to
`EverythingWidget/ewcms`: either the repo is public, or the build gets a token (e.g. a
`GITHUB_TOKEN` variable and a git `url.insteadOf` rule in the build command).

**Vercel / Netlify / GitHub Pages:** the same build command and output directory.
