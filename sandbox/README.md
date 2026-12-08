# Editor mock sandbox

**Making mocks (any agent or bot): start with [MOCKUP-PROTOCOL.md](MOCKUP-PROTOCOL.md)**: rules, the
one-command push, the kit's every prop, a template and reference screenshots (`docs/`). The
protocol also says which way to mock: by default the real editor in a throwaway copy, and this
sandbox kit for brand-new UI that has no real home yet.

Dev-only page for trying editor UI fast, with the editor's real styles (`editor.scss`, tokens,
fonts), Font Awesome icons and Svelte components. Never built (`vite.js`, the preset, builds
`index.html` only).

What is in git: the builder (this folder's `main.js`, `Viewer.svelte`, `sandbox.scss`, the kit
in `kit/` with its demo `kit/demo.svelte`, `scripts/mock-serve.mjs`, `scripts/mock-api.mjs`,
`scripts/mock.mjs`). What is not: the mocks themselves. `sandbox/mocks/` (and
`sandbox/history/`, `sandbox/thumbs/`) are git-ignored and live only on the machine that makes
them.

## Serve

    npm run mock:serve

The same on Windows, macOS and Linux (plain Node, no shell). A Vite dev server with HMR on
`MOCK_PORT` (default **5199**, so it runs next to `npm run dev` on 5173). It prints the URL:
**http://localhost:5199/sandbox/**. `npm run dev` serves the sandbox too, at
`/sandbox/` on its own port (the old `/sandbox/` redirects there).

## The viewer

`/sandbox/` lists the mocks newest first (name, last changed), plus the kit's demo
(`kit-demo`, tracked). The viewer (the list, and the bar with "← Mocks" over a mock) has its own
plain look (`viewer.css`, `Viewer.svelte`: black, the system font, no editor tokens or components);
the editor's styles, icons and panel load only on a mock page, for the mock. Click one to open it live. A new `sandbox/mocks/*.svelte` appears by
itself, and edits to an open mock hot-reload. Each mock has a delete button, and **Delete older
than N days** removes every mock last changed before then (both ask first).

Deletes go through `POST /__mocks/delete` (dev server only, `scripts/mock-api.mjs`): JSON only,
this page's origin only, and only a plain `<name>.svelte` / `.html` directly in
`sandbox/mocks/`. The path is resolved and checked, so `../`, absolute paths, subfolders and
other files are refused.

## A mock

`sandbox/mocks/<name>.svelte` (or `<name>.html`). Build it from the real components
(`../../src/editor/svelte/…`: Section, Field, Button, Select, …, or the kit: `../kit/index.js`)
with made-up props, and copy only the piece the mock changes, so it can't drift from the
editor.

Open `/sandbox/?mock=<name>` (`?mock=a,b,c` stacks several with their names,
`&width=N` sets the panel width, default `--panel-w`, `&bare=1` drops the panel, `&shot=1`
drops the viewer's bar and the scrollbars: what `npm run mock` uses; `&scrollbars=1` keeps them).

## Screenshot (optional)

    npm run mock -- <name> [<name> ...] [--width N] [--out path] [--bare] [--scrollbars] [--variant name]

Prints the PNG path: `$MOCK_DIR/<name>.png` (default `../mocks`, next to the checkout), or
`<first>+N.png` for several (stacked, labelled). It reuses a dev server on `MOCK_PORT` (default 5199, the same as `mock:serve`; one constant,
`MOCK_PORT` in `scripts/mock-api.mjs`) or starts one in the background (its PID goes to
`sandbox/.mock-server.pid`), and drives
headless Chrome over the DevTools protocol at 2x. Chrome: `CHROME`, else its usual install path
on Windows or macOS, else `/usr/bin/google-chrome`. About 2 s per call with the server up.

Scrollbars are hidden in screenshots (they take no room, as Chrome's `--hide-scrollbars` did).
For a mock about scrolling, keep them: `--scrollbars` (or `&scrollbars=1` on the URL), or let
the mock ask for it, so every screenshot of it has them:

```svelte
<script module>
  export const scrollbars = true;
</script>
```

A mock bigger than Chrome's 1200×1600 viewport grows the viewport to fit, so its scrollbars are
drawn too. The PNG holds what shows: a scroll area's rows below its edge don't make it
taller (an open menu reaching out of the panel still counts).

### Variants

One mock file, several states, one PNG each: export `variants` (a name and the props to draw
it with) and take them as props:

```svelte
<script module>
  export const variants = [
    { name: 'few', props: {} },
    { name: 'many', props: { pages: 'many' } },
  ];
</script>

<script>
  let { pages = 0 } = $props();
</script>
```

`npm run mock -- <name>` then saves `<name>-few.png` and `<name>-many.png` (with `--out
path.png`: `path-few.png`, …); `--variant many` only that one. In the browser,
`/sandbox/?mock=<name>` stacks all of them with their names, `&variant=many` shows one. A mock
without `variants` works as before (one PNG). Several mocks in one call stack every variant in
one PNG. The kit's `EditorState` props make good variants (`kit/README.md`); `ui` is one per
page, so on the stacked page the last variant's state wins (each PNG is its own page).

A mock that fails to load (a cold dev server's first load can end in "Failed to fetch
dynamically imported module" while Vite optimizes dependencies) is loaded again, up to four
times (it prints `(mock: …; loading again)`); a dev server the call starts gets one warm-up load
first. The page reports a failure in `window.__mockError` (`main.js`), also when a held load
failed (`kit/ready.js` `settled()`), and a "Failed to fetch" shown inside the drawn mock counts
too. After four failures it exits non-zero and saves no PNG.

## Pushing mocks in one command

`scripts/mock-push.mjs` (`npm run mock:push`; plain Node, also in PowerShell) reads a base64 tar.gz of `.svelte` files from stdin, writes them into `sandbox/mocks/`, and checks that the mock server lists them. Add `--rm a,b` to delete mocks first.

```bash
echo <base64> | node scripts/mock-push.mjs --rm old-mock
```
