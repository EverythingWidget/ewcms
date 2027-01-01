# ewcms

The engine behind **eeliyarasta.com** (and the next sites): a static site builder with an
in-page visual editor. Vanilla JS (ES modules) + SCSS + Vite + GSAP, no framework on the public
site. Content lives in JSON, every page is prerendered to static HTML at build time, and the
browser then takes over as a single-page app with GSAP page transitions. The editor (Svelte 5)
runs in the dev server only and never ships.

A **site** is only its own things; ewcms is everything else:

| The site's repo                                  | ewcms (this repo, package `ewcms`)                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| `content/` (JSON), `media/` (source images)      | `src/render` (render, routes, validation), `src/client` (browser JS and styles)  |
| `theme/` (tokens, fonts, `meta.json`)            | `src/editor` (the editor app and its dev-server endpoints in `server/`)          |
| `public/`, `ewcms.config.mjs`, `package.json`    | `src/cli` (command, Vite plugin, build, images, R2), `src/worker/contact` (contact) |
| optional `widgets/`                              | `default-site/`, `src/render/shell/index.html`, `src/cli/bin.mjs`, `src/cli/vite.js`, `src/editor/sandbox/` (mock kit) |

The file map is in [AGENTS.md](AGENTS.md).

## Getting started

ewcms needs **Bun 1.4 or newer** everywhere, a site's machine too (https://bun.sh). Node is not
needed: started by Node, `src/cli/bin.mjs` runs itself again with bun. `bun install` writes
`bun.lock` (commit it). **Delete `package-lock.json` before the first `bun install`**: when bun
migrates it, the install can fail with `Integrity check failed for tarball: ewcms`.

A site depends on ewcms by a git tag, e.g. `"ewcms": "github:EverythingWidget/ewcms#v0.12.0"`,
and its scripts call `ewcms`. In a folder with no site, `ewcms dev` first copies
`default-site/` (only what is missing).

**Deploy:** build command `bun run build`, output `dist/`. On Cloudflare Pages, Pages' own
dependency step does not detect `bun.lock`: set `SKIP_DEPENDENCY_INSTALL=1`, pin Bun with
`BUN_VERSION` (1.4 or newer) and use `bun install --frozen-lockfile && bun run build`. The build
machine needs read access to the private `EverythingWidget/ewcms`. Contact form setup:
[docs/agents.md](docs/agents.md).

## A site's commands

| Command                                      | What it does                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------- |
| `ewcms dev [--port N] [--host] [--no-images]` | image sizes, then http://localhost:5173 (hot reload; editor at `?edit`)      |
| `ewcms build [--no-images]`                  | image sizes, then `dist/` (one `index.html` per route, 404.html, sitemap.xml, `_redirects`) |
| `ewcms preview [--port N]`                   | serve `dist/` on http://localhost:4173                                       |
| `ewcms check [--links] [--no-lint]`          | content, sources, bindings, motion and the site's JS/SCSS; `--links`: `dist/`'s links |
| `ewcms images`                               | `media/` → `public/media/*.webp` sizes + `.generated/media.json`             |
| `ewcms publish-media`                        | `media/` images → Cloudflare R2 (`.env.local` R2_* keys)                     |
| `ewcms spacing-check --reference <url> [--build <url>] [--map <file>] [--json <file>] [--tolerance <px>] [--shots <dir>] [--full-page] [--jpeg-quality <1-100>] [--sections-only] [--header-widths <list>]` | compare a reference site with the build (`http://localhost:4173` by default) without changing either |
| `ewcms import squarespace <url> [--out <dir>] [--probe <paths>] [--max-pages <n>] [--no-media] [--no-tokens] [--no-draft] [--from <dir>] [--lang <code>] [--force]` | write a Squarespace inventory, measured tokens and boxes, and draft content; `--no-tokens` skips measuring; `--no-draft` stops after inventory and tokens |
| `ewcms coverage [--inventory <dir>] [--json <file>] [--root <dir>]` | report how much imported live Squarespace content is in the site's content files and `media/` |

A site's `package.json` maps them (`bun run dev`, `bun run build`, `bun run check`). A site
needs no `vite.config.js`: the CLI uses the preset `ewcms/vite` (`siteConfig({ root })`).

**Updates (dev only).** When a newer ewcms tag exists, the editor's **About** area offers
**Update to vX.Y.Z**: it sets the tag in `package.json`, runs `bun install` and restarts
`ewcms dev`. A linked engine is never offered one.

## Working on ewcms and a site together (the workspace)

```
ewcms-dev/
  package.json        {"private": true, "workspaces": ["ewcms", "sites/*"]}
  ewcms/              git clone EverythingWidget/ewcms
  sites/<site>/       git clone <the site>
```

`bun install` at the root links `node_modules/ewcms` to `ewcms/`. The `ewcms` command runs the
workspace's checkout (`src/cli/locate.mjs`), and the site's own `ewcms/…` imports get its files
too (`src/cli/resolve-plugin.mjs`, a Bun plugin). `EWCMS_ENGINE=<folder>` picks another ewcms.
Run from the root: `bun run --filter <site> dev`. An edit in `ewcms/` reloads with no install.
Works the same in PowerShell, cmd and WSL.

**Releasing:** bump `version` in `package.json`, commit, tag `vX.Y.Z`, push the tag; each site
moves its pin to `#vX.Y.Z` and runs `bun install`.

## Developing ewcms

```bash
bun install             # once; also turns on the pre-push hook (bun run lint && bun run test)
                        # and downloads Playwright's Chromium, the browser for tests and shots (CHROME overrides)
bun run test            # bun test --parallel (one file: bun test test/render/foo.test.mjs)
bun run lint            # ESLint + Stylelint (bun run lint:fix fixes what it can)
bun run dev             # ewcms dev for test/fixtures/site-b
bun run mock -- <name>  # screenshot an editor UI mock; bun run mock:serve serves the sandbox
bun run editor:shot -- <url?edit>   # screenshot the real editor
bun run shot:clean      # end of a mockup job: remove the shared Chrome profile
```

Rules for coding jobs (tests, servers, the board) and the screenshot tools:
[docs/tooling.md](docs/tooling.md). Building the editor UI: read
[docs/building-blocks.md](docs/building-blocks.md) first.

## Docs

Agent docs in `docs/`:
[agent guide](docs/agents.md) · [colors](docs/COLORS.md) ·
[editor building blocks](docs/building-blocks.md) · [tooling](docs/tooling.md).

