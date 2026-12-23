# Tooling: tests, linting, screenshots, mockups

## Bun

ewcms runs on Bun (1.4 or newer) everywhere: the CLI, the editor's dev-server endpoints, scripts
and tests. `src/cli/bin.mjs` starts with `#!/usr/bin/env bun`; started by Node, it runs itself
again with bun. There is no `package-lock.json`. Bun does not run a dependency's install script
unless the project trusts it: `@parcel/watcher`'s is left blocked.

`ewcms dev` without `--port` takes the first port from 5173 that is free on both 127.0.0.1 and ::1 (#130); `--port auto` takes the first free one from 5300, and `--port N` stays on N or fails when it is busy.

## Tests

`bun run test` is `bun test --parallel`. The flag matters: each test file then gets its own
globals. A plain `bun test` shares them between files, so the DOM globals one test installs
make Sass load its browser build in the next. `bunfig.toml` preloads
`test/helpers/svelte-plugin.mjs`, which compiles the editor's `*.svelte.js` runes modules and
reads `x.scss?raw` as text, as Vite does. Shared test helpers live in `test/helpers/`
(`test-layout.mjs`, `grid-helper.mjs`, `load-ui.mjs`, `temp-dir.mjs`, `dom.mjs`).
One file: `bun test test/render/foo.test.mjs`.
Fast tests sit in `test/{render,widgets,client,cli,editor}/` by the behaviour they assert.
`*.browser.test.mjs` files live in `test/browser/`; `*.slow.test.mjs` files live in `test/slow/`.
`bun run test:quiet` is the same run showing only failures and the totals (agents use it).
`bun run test` leaves out `test/tools/` (tests of our own tools: mock, shot and editor:shot), the slow tests (`*.slow.test.mjs`) and the browser tests (`*.browser.test.mjs`, see below). `bun run test:tools` runs the tool tests, `bun run test:slow` every slow test, `bun run test:browser` every browser test. The pre-push hook runs the ones the push needs (see "Pre-push hook").

- **Bulk edits:** do renames and formatting with a script, `bun run lint:fix` or prettier, not by hand.
- **Tests while working:** run only the test files for the change. The whole suite runs once,
  at push (the pre-push hook).
- **What tests check:** behaviour and technical contracts (what the code does, what data it
  accepts or rejects, that a shared building block stays the one copy). Best are regression
  tests: after a real bug, once its cause is understood. Don't write removal guards: tests that
  only assert old wording, a removed class, key or file stays removed (`doesNotMatch` on the
  old text, `*-gone` tests).
- **Fixtures:** tests never read the live content. They read `test/fixtures/site-a` (a frozen
  copy of a site, `test/fixtures/index.mjs`); tests that change files copy it to a temp folder
  first.
- **Temp folders:** a test that needs a folder makes it with `tempDir(prefix)` from
  `test/helpers/temp-dir.mjs`, never with `fs.mkdtempSync` itself. The folders a test file
  makes are removed when that file is done, also under `--parallel`
  (`test/slow/temp-cleanup.slow.test.mjs`).

## Linting

- **ESLint** (`eslint.config.js`): JS recommended + Svelte recommended (Svelte 5, a11y checks).
  Browser globals for `src/`; worker globals for the Pages Functions; the Node
  globals (which Bun has) for `src/cli/`, `src/editor/server/`, `scripts/`, `test/` and
  configs. `console.log` warns in browser code.
- **Stylelint** (`stylelint.config.mjs`): standard SCSS rules, relaxed, BEM class names
  (`block__elem--mod`), Svelte `<style>` blocks too.
- **Editor-only rules** (`scripts/stylelint-editor-rules.mjs`, for `src/editor/**` except `src/editor/sandbox/`):
  - `local/grid-4px`: padding, margin, gap, sizes, radius, offsets, inset and translate in
    multiples of 4px (0, 1px and 999px pills are fine; font sizes, line heights, borders and
    %/em/vw are not checked).
  - `local/no-alpha-text-color`: no transparent text colors.
  - `local/no-raw-tokens`: no raw hex or rgb()/hsl() colors, or px font sizes, outside the token files.
- Prettier owns formatting.
- Disable a rule only inline, for one line, with the reason:
  `// eslint-disable-next-line no-console -- why` or
  `/* stylelint-disable-next-line local/grid-4px -- why */`.

**Pre-push hook:** `.githooks/pre-push` runs `bun run lint && bun run test` before every
`git push`. `bun install` turns it on (`postinstall`: `scripts/hooks.mjs` sets
`git config core.hooksPath .githooks`, only in a git checkout of ewcms itself).
Don't run the full suite yourself: the pre-push hook runs it. While working, run only the related test files (`bun test test/render/foo.test.mjs`). If the push fails on a test, rerun only that file, fix it or confirm it's a flake, then push again.

Pushing runs the fast tests, then only the slow, browser and tool tests the push needs. A test that starts a real program (git, a build, a server, bun) is a slow test, named `*.slow.test.mjs`; a browser test is `*.browser.test.mjs`. Both start with one line naming the app files or folders they check (a folder ends in `/`): `// covers: src/editor/server/publish.mjs, src/cli/`. `scripts/tests-for-push.mjs` reads the pushed changes and runs, one file at a time, every slow or browser test whose covers line matches a changed file, and every one that changed itself. `test/tools` runs when the push changes `scripts/`, `src/editor/sandbox/` or `src/cli/bin.mjs`. A test with no covers line is a fast test and always runs. A test that starts checking a new file adds it to its covers line. `bun run test:slow` and `bun run test:browser` run every slow or browser test on demand. A behaviour gets a browser test only when no fast test (linkedom or pure functions) can check it, meaning it truly needs real layout, real focus or selection, or the real browser; this holds for a new case in an existing browser file too. A new browser test or case needs Eeliya's OK.

## Workflow for coding jobs

- **`bun run ticket:brief <N>`:** read-only; prints one compact agent brief with the issue
  title, state, body and comments plus the `## Ticket build workflow` section read from
  `AGENTS.md` (the single source of truth for the build steps).
- **`bun run check:changed [--staged]`:** lints (eslint, stylelint) and runs the fast tests
  that match the changed files (working tree plus untracked, or only staged with `--staged`;
  never browser tests). `ticket:land` runs it on the staged files before committing and
  aborts, keeping the branch and index, when it fails.
- **Pre-v1: no migration paths.** When a format changes, change ewcms and fix the eeliyarasta
  content directly in the same job.
- **One dev/editor server per job:** start it once and keep it running through all screenshot
  rounds. Record its PID when it starts, and stop it by that PID at the end (`kill <pid>`;
  PowerShell `Stop-Process -Id <pid>`). Never `pkill`/`killall`.
- **Board:** https://github.com/orgs/EverythingWidget/projects/1 (Waiting on you, Queued, In
  progress, Done). Queued means approved and ready to work; the next job is the top Queued
  card. A card goes to In progress at start, back to Waiting on you when it needs review or an
  answer, and to Done when the push lands.
- **Editor UI:** use the components in [building-blocks.md](building-blocks.md). A second copy
  of a pattern is extracted into its component, with a guard test, before it is committed.

## Screenshots

`scripts/shot.mjs` takes screenshots with `playwright` on its bundled Chromium, which
`bun install` downloads (`playwright install chromium` in postinstall, kept in Playwright's
cache). Tests and shots pick the browser in one place, `scripts/browser-path.mjs`: `CHROME` if
set (an override only), else that Chromium. So every machine runs the same browser. If the
browser can't start, the browser tests fail at once with a message naming its path. Shots taken
with Chromium may differ by a few pixels from older shots taken with Chrome. Both pages set a ready flag, `data-ready` on their root
(`src/editor/lib/page-ready.js`): `"ok"` once drawn with the fonts in, `"failed"` (with
`data-ready-error`) when they can't be shot. The shot waits for it while the page is loading, so a
cold dev server is simply waited for; a page that loads nothing for a minute (`EWCMS_SHOT_IDLE_MS`)
and still has no flag exits non-zero with its console errors and failed requests. On `"failed"` it
exits non-zero and saves no PNG.

```bash
bun run mock -- <name> [--bare] [--width N] [--out file.png] [--variant name] [--scrollbars] [--dpr N] [--keep-profile]
bun run editor:shot -- <url?edit> [--serve [root]] [--out file.png] [--width N] [--height N] [--dpr 1] [--click "<selector>"]... [--js "<expr>"]... [--preview-click "<widget id | selector>"]... [--preview-dblclick "<widget id | selector>"]... [--crop x,y,w,h] [--keep-profile]
bun run shot:clean
```

- `bun run mock` shoots sandbox mocks; several names stack in one PNG. Output: `--out`, else
  `$MOCK_DIR/<name>.png`.
- `bun run editor:shot` shoots the real editor; after each `--click` / `--js` step it waits for
  the ready flag again. `--preview-click` / `--preview-dblclick` click inside the preview iframe
  (widget id, section id or selector); in Edit mode a double-click on a widget opens its popup.
  Open the screen by its `at` URL (the "Screens and URLs" table in `docs/building-blocks.md`); never
  `--click` to reach a screen, and no probe scripts. `--crop x,y,w,h` (CSS px of the viewport)
  keeps only that rectangle; a crop outside the viewport exits non-zero. `--serve [root]` starts
  `ewcms dev` for that root (default `test/fixtures/site-b`) on a free port, shoots paths such as
  `/?edit` against it for every `--then` shot, and always stops it afterwards; full URLs are refused.
- DPR 1 unless `--dpr`.

**Chrome profile.** Every shot gives Chrome a profile folder of its own. A one-off shot removes
its folder (`<tmp>/ewcms-once-…/`) when it exits. Shots of one mockup job share one
profile (`<tmp>/ewcms-shot-job/`): pass `--keep-profile` on the job's first shot, later shots
join it by themselves. **Last step of a mockup job, once the mockup is decided:**
`bun run shot:clean` removes it.

## Mockups

Editor UI mockups are made in the mock sandbox (`src/editor/sandbox/`, served by `bun run mock:serve` on
port 5199). Follow [src/editor/sandbox/MOCKUP-PROTOCOL.md](../src/editor/sandbox/MOCKUP-PROTOCOL.md): one sheet with
all likely variants, fixed mock data, kit helpers from `src/editor/sandbox/kit/`. Mocks
(`src/editor/sandbox/mocks/<name>.svelte`) are git-ignored; never commit them.

