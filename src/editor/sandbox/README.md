# Editor mock sandbox

**Making mocks (any agent or bot): start with [MOCKUP-PROTOCOL.md](MOCKUP-PROTOCOL.md)**: rules, the
one-command push, the kit's every prop, a template and reference screenshots (`docs/`). The
protocol also says which way to mock: by default the real editor in the agent's standing clone, and this
sandbox kit for brand-new UI that has no real home yet.

Dev-only page for trying editor UI fast, with the editor's real styles (`editor.scss`, tokens,
fonts), Font Awesome icons and Svelte components. Never built (`src/cli/vite.js`, the preset, builds
`index.html` only).

What is in git: the builder (this folder's `main.js`, `Viewer.svelte`, `sandbox.scss`, the kit
in `kit/` with its demo `kit/demo.svelte`, `mock-api.mjs`, `scripts/mock-serve.mjs`,
`scripts/mock.mjs`). What is not: the mocks themselves. `src/editor/sandbox/mocks/` (and
`src/editor/sandbox/history/`, `src/editor/sandbox/thumbs/`) are git-ignored and live only on the machine that makes
them.

## Serve

    bun run mock:serve

The same on Windows, macOS and Linux (plain Node, no shell). A Vite dev server with HMR on
`MOCK_PORT` (default **5199**, so it runs next to `bun run dev` on 5173). It prints the URL:
**http://localhost:5199/sandbox/**. `bun run dev` serves the sandbox too, at
`/sandbox/` on its own port (the old `/sandbox/` redirects there).

## The viewer

`/sandbox/` lists the mocks newest first (name, last changed), plus the kit's demo
(`kit-demo`, tracked). The viewer (the list, and the bar with "← Mocks" over a mock) has its own
plain look (`viewer.css`, `Viewer.svelte`: black, the system font, no editor tokens or components);
the editor's styles, icons and panel load only on a mock page, for the mock. Click one to open it live. A new `src/editor/sandbox/mocks/*.svelte` appears by
itself, and edits to an open mock hot-reload. Each mock has a delete button, and **Delete older
than N days** removes every mock last changed before then (both ask first).

Deletes go through `POST /__mocks/delete` (dev server only, `src/editor/sandbox/mock-api.mjs`): JSON only,
this page's origin only, and only a plain `<name>.svelte` / `.html` directly in
`src/editor/sandbox/mocks/`. The path is resolved and checked, so `../`, absolute paths, subfolders and
other files are refused.

## A mock

`src/editor/sandbox/mocks/<name>.svelte` (or `<name>.html`), built from the real components. How to make,
view and shoot one: [MOCKUP-PROTOCOL.md](MOCKUP-PROTOCOL.md).
