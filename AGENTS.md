# ewcms: working notes

- Svelte 5 runes only: `$state`, `$derived`, `$effect`, `$props`; no `export let`, no `$:`. Runes files are `*.svelte.js`.
- Bun runs everything (CLI, dev server, scripts, tests). Install with `bun install`.
- Tests: `bun run test:quiet` (failures and totals only). `bun run test` lists every test. One file: `bun test test/foo.test.mjs`. Don't run the full suite yourself: the pre-push hook runs it. While working, run only the related test files (`bun test test/foo.test.mjs`). If the push fails on a test, rerun only that file, fix it or confirm it's a flake, then push again. Pushing runs the fast tests, then only the slow (`*.slow.test.mjs`: real git, a build, a server or bun) and browser (`*.browser.test.mjs`) tests whose `// covers:` line (first line of the file, app files or folders ending in `/`) names a file the push changes, or that changed themselves; a test that starts checking a new file adds it to its covers line; a test with no covers line is fast and always runs. `bun run test:slow` and `bun run test:browser` run every one on demand. A behaviour gets a browser test only when no fast test (linkedom or pure functions) can check it, meaning it truly needs real layout, real focus or selection, or the real browser; this holds for a new case in an existing browser file too. A new browser test or case needs Eeliya's OK.
- Lint: `bun run lint`; `bun run lint:fix` fixes what it can. Use a script, `lint:fix` or prettier for bulk renames and formatting, not hand edits.
- Map: engine `src/render` + `src/client`; widgets `src/widgets/<name>`; editor `src/editor`; CLI `src/cli`; tests `test`.
- Docs: `docs/README.md` (index), `docs/agents.md` (agent guide), `docs/architecture.md` (file map), `docs/tooling.md` (tests, lint), `docs/editor-style-guide.md` (editor UI).
- `.rgignore` hides `bun.lock` and binaries from searches; `rg -uu` reads them.
- Verify the editor end to end: .cursor/skills/verify-ewcms/SKILL.md (launch, doctor, drive, cleanup).
- Settled decisions: DECISIONS.md (don't re-propose one without a new reason).
