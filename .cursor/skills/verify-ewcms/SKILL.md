---
name: verify-ewcms
description: Launch the ewcms visual editor (`?edit`, Svelte 5 + Vite on bun) on a throwaway copy of a test site, drive it in headless Chrome like a user (edit text, add a page, pick an image, add a widget), and prove the result with screenshots plus the content JSON on disk. Use it to verify an editor change end to end before you say it works.
---

# Verify ewcms

Surface: the editor, a web UI at `http://localhost:<port>/<page>?edit`. It writes site content as JSON files (`content/…`). Proof = what the screen shows **and** what the JSON on disk says.

All helpers are plain bun scripts in `scripts/` (run from the repo root, any OS). They reuse the repo's own `scripts/shot.mjs` (headless Chrome with its own profile and the editor's `data-ready` flag). Paths below are relative to the repo root.

Rules: never press **Publish** (it commits and pushes to GitHub). Never `bun run mock:push`. Never point this at a real customer site. Never use `bun run dev` for verifying: it edits the tracked fixture `test/fixtures/site-b` in place.

## Launch

```bash
bun .cursor/skills/verify-ewcms/scripts/launch.mjs
```

- Copies the frozen test site `test/fixtures/site-b` to `$VERIFY_RUN/site` (default `<tmp>/verify-ewcms-run`) and links `ewcms` into its `node_modules` (the fixture's own widget imports `ewcms`).
- Starts `bun src/cli/bin.mjs dev --root <copy> --port <free port from 5391> --no-images`, detached, log in `$VERIFY_RUN/dev.log`, pid and url in `$VERIFY_RUN/state.json`.
- Ready = the editor is drawn (`data-ready="ok"`), not just the port. Last line: `READY url=… run=… evidence=… pid=…`. Cold start 5 to 60 s.
- Env: `VERIFY_PORT` (fixed port; fails if taken), `VERIFY_RUN` (run folder), `VERIFY_EVIDENCE` (proof folder), `VERIFY_REPO` (checkout, default the one holding this skill), `CHROME` (Chrome path, default the installed Google Chrome).
- Refuses to start when a run is already up. To run two side by side, give the second its own `VERIFY_RUN`. Never drive an editor you did not start (other agents and the tests run editors on 5173 and up and 5392).
- The dev server binds `localhost` only. On some machines that is `::1`, so use the name `localhost`, not `127.0.0.1`.

## Doctor

```bash
bun .cursor/skills/verify-ewcms/scripts/doctor.mjs
```

Read-only. Exit 0 and `READY` = worth driving. It checks: pid alive, `/?edit` answers, ewcms version and engine path are this checkout, the site is the throwaway copy, and `/__editor/status` says `git:false` (so Publish cannot push). Run it first whenever a drive fails oddly.

## Drive

```bash
bun .cursor/skills/verify-ewcms/scripts/drive.mjs <edit-text | add-page | pick-image | add-widget | all>
```

Each journey restores the site copy to its frozen content, opens a fresh headless Chrome at `<url>/?edit`, goes through the UI with real handles, saves with Ctrl+S, reads the JSON from disk and prints `ok`/`FAIL` per check, then `PASS`/`FAIL <journey> -> evidence <dir>`. Exit 1 on any FAIL.

Stable handles in the editor (use these, not coordinates):

- Area cards: `section[aria-label="Areas"]` buttons (`Pages`, `Header`, `Footer`, `Theme`, `Templates`, `Animations`, `Site settings`, `Media`, `Sources`, `About`).
- Page rows: button named `<Title> <slug>`, for example `About /about/`. Double-click opens the page. `Add page` button (aria-label) in the Pages head.
- Dialogs are `<dialog aria-label="…">`: `Add page`, `Media`, `Sources`, `Publish to GitHub` (do not touch), `Add widget to <Section>`.
- Preview iframe (`iframe`): widgets are `[data-widget="wdg-…"]`. Fixture ids: About page `wdg-ab0h` (statement text), `wdg-wrvr` (image). Double-click a text to edit in place; double-click an image to open its popup.
- Save: Ctrl/⌘+S. Toast: `section[aria-label="Notifications"] .toasts__toast` ("Saved About (draft, not published)", with line breaks inside).
- Status line: the `status` role in the panel head: `Unsaved changes`, `Publish unavailable` (normal on the copy).

For a quick look without a journey: `bun run editor:shot -- "<url>/about/?edit" --out <png>` (the repo's own shooter; `--click`, `--preview-dblclick wdg-ab0h` work). It cannot type, so it is for looking only.

Feature recipes with the exact path, observable end state and gotchas: `features/README.md`.

## Evidence

Every journey writes `$VERIFY_EVIDENCE/<journey>-<time>/` (default `<tmp>/verify-ewcms-evidence/`):

- `NN-<step>.png` and `NN-<step>.aria.yml`: the screen and the panel's ARIA tree at each step (start, action, unsaved, saved).
- `before-<file>` and `after-<file>`: the changed content file, flattened path. This is the side effect.
- `dev-server-saves.log`: the dev server's `editor saved …` lines. `summary.json`: checks and result.

Proof standard: the real user path (clicks and typing, no store setters), the action and the state after it, and the file on disk. A screenshot alone is not proof. A PASS with no checks is a FAIL. Read at least the `saved` screenshot and the `after-` file before you report.

## Cleanup

```bash
bun .cursor/skills/verify-ewcms/scripts/cleanup.mjs
```

Kills the dev server's process group by the pid in `state.json` (never by name, never `pkill`), checks the port is free, removes `$VERIFY_RUN`. It does not touch `$VERIFY_EVIDENCE`. Run it after every failed attempt too. Headless Chrome profiles are removed by the shooter itself when each journey ends; do not run `bun run shot:clean` (it belongs to mockup jobs).

## Helpers

| Script                | Call                        | What                                            |
| --------------------- | --------------------------- | ----------------------------------------------- |
| `scripts/launch.mjs`  | `bun …/launch.mjs`          | start the throwaway editor, wait until drawn    |
| `scripts/doctor.mjs`  | `bun …/doctor.mjs`          | read-only health check, exit 0 = ok             |
| `scripts/drive.mjs`   | `bun …/drive.mjs <journey>` | run a journey, write evidence                   |
| `scripts/cleanup.mjs` | `bun …/cleanup.mjs`         | stop what launch started, remove the run folder |
| `scripts/lib.mjs`     | imported                    | paths, state file, process-tree kill            |

All are executable (`#!/usr/bin/env bun`), so `./.cursor/skills/verify-ewcms/scripts/doctor.mjs` works too. To add a journey, add a function to `JOURNEYS` in `drive.mjs` and a feature file; keep the four H2s.
