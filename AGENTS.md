# ewcms: working notes

To build or rebuild a site, start with [docs/agents.md](docs/agents.md).

- Builder routing and ticket style: [#199](https://github.com/EverythingWidget/ewcms/issues/199) is the canonical policy; read it before building or writing tickets.
- Svelte 5 runes only: `$state`, `$derived`, `$effect`, `$props`; no `export let`, no `$:`. Runes files are `*.svelte.js`.
- Comments in `src/` and `test/` stay at about 1% of non-blank lines or lower (`test/comment-cap.test.mjs`). No narrative comments, no JSDoc that restates types or names, no section banners, no `#N` ticket-history notes. Make the code self-documenting. Keep only rare non-obvious why notes (browser or CSS quirks, security or order invariants, external format constraints) and required directives (`eslint-disable`, `/* global */`, `// covers:`).
- Bun runs everything (CLI, dev server, scripts, tests). Install with `bun install`.
- Tests: `bun run test:quiet` (failures and totals only). `bun run test` lists every test. One file: `bun test test/render/foo.test.mjs`. Don't run the full suite yourself: the pre-push hook runs it. While working, run only the related test files (`bun test test/render/foo.test.mjs`). If the push fails on a test, rerun only that file, fix it or confirm it's a flake, then push again. Pushing runs the fast tests, then only the slow (`*.slow.test.mjs`: real git, a build, a server or bun) and browser (`*.browser.test.mjs`) tests whose `// covers:` line (first line of the file, app files or folders ending in `/`) names a file the push changes, or that changed themselves; a test that starts checking a new file adds it to its covers line; a test with no covers line is fast and always runs. `bun run test:slow` and `bun run test:browser` run every one on demand. A behaviour gets a browser test only when no fast test (linkedom or pure functions) can check it, meaning it truly needs real layout, real focus or selection, or the real browser; this holds for a new case in an existing browser file too. A new browser test or case needs Eeliya's OK.
- Lint: `bun run lint`; `bun run lint:fix` fixes what it can. Use a script, `lint:fix` or prettier for bulk renames and formatting, not hand edits.
- Map: engine `src/render/{check,content,layout,shell,theme}` + `src/client/{anim,lib,modules,styles}`; widgets `src/widgets/<name>`; editor `src/editor/{overlay,preview,data,forms,fonts,lib,sandbox,server,styles,svelte}`; worker `src/worker`; CLI `src/cli`; tests `test/{render,widgets,client,cli,editor,browser,slow,tools,helpers,fixtures}`.
- Docs: `docs/agents.md` (building and rebuilding a site, content JSON, grid and spacing), `docs/COLORS.md` (palette, roles, Button modes), `docs/building-blocks.md` (editor components, Screens and URLs), `docs/tooling.md` (Bun, tests, lint, shots, mockups).
- `.rgignore` hides `bun.lock` and binaries from searches; `rg -uu` reads them.
- Verify the editor end to end: .cursor/skills/verify-ewcms/SKILL.md (launch, doctor, drive, cleanup).
- Settled decisions: docs/DECISIONS.md (don't re-propose one without a new reason).

## Ticket build workflow

- Read the ticket with `bun run ticket:status <N>` or `bun run ticket:brief <N>`. Trust the ticket and its comments (#199) unless something is genuinely ambiguous or missing.
- Start work with `bun run ticket:start <N> <slug>`.
- While working, run only targeted fast tests (#127; browser tests only with Eeliya's OK), then `bun run check:changed` before landing.
- UI tickets only: verify with `bun run editor:shot --serve ...`.
- Land with `bun run ticket:land <N> "<subject>"`: it sets the commit author, adds `Closes #N`, runs `check:changed` on staged files, ff-merges to `main`, pushes, and deletes the branch.

## Svelte MCP and skills

- When creating, editing or reviewing a `.svelte` file or a `*.svelte.js` module, use the `svelte` MCP server (`.mcp.json`) or the `@sveltejs/mcp` CLI: call `list-sections` first, then `get-documentation` for the relevant Svelte 5 sections, and run `svelte-autofixer` on the changed file until it returns no issues.
- Run `bun run svelte:check` (or `bun run svelte:check <file...>`) to run `svelte-autofixer` locally against the installed Svelte version; `bun run check:changed` and `bun run ticket:land` also run it automatically on touched `.svelte` and `*.svelte.js` files.
- Skills and subagents: `.cursor/skills/svelte-core-bestpractices/SKILL.md` (Svelte 5 best practices), `.cursor/skills/svelte-code-writer/SKILL.md` (`@sveltejs/mcp` CLI guide for agents without MCP), and `.cursor/agents/svelte-file-editor.md` (subagent isolating Svelte 5 doc lookup and `svelte-autofixer` loops).
- While `ewcms dev` runs, Svelte DevTools is served at `/.svelte-devtools/` and its read-only MCP endpoint at `/__svelte-devtools/mcp` (via the `svelte-devtools` server in `.mcp.json`).
