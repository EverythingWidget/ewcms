# Mockup protocol (for any agent or bot)

Read this once, then make mocks right away. Everything you need is here: rules, where files go,
how to push them, the kit's every prop, a copy-paste template and reference screenshots. It
replaces `sandbox/README.md` for a mockup job: don't read that one.

**What to read.** This file, plus only the `docs/building-blocks.md` entries for the components
the mock uses. That file is one bullet per job, starting `- **<job>**` (e.g. `- **A choice of
2–5 options**`, `- **A floating panel from a button …**`). Find one by grepping its heading or
the component's name and read that bullet only. **Use its example first** (a few lines under the
bullet: the import and the main props); open a component's source only if the example isn't enough:

    rg -n -A10 "^- \*\*.*Popover" docs/building-blocks.md

## 1. What a mockup is

- **"mup"** in a request = mockup only: show 2+ design options side by side. **Never build it in
  the app** (`src/`) until Eeliya approves a variant. ("jex" = explain only, build nothing.)
- **Default for a change to an existing editor part: the real editor in a throwaway copy.**
  1. Make the copy with `bun run mock:copy -- <dir>` and edit the real editor components there
     (`src/editor/svelte/…`).
  2. In the copy, run the editor with the sample site: `bun run dev` (it serves
     `test/fixtures/site-b`). Open the URL it prints with `?edit`, e.g.
     `http://localhost:5173/?edit`.
  3. Shoot it: `bun run editor:shot -- "http://localhost:5173/?edit" --out <file.png>`, with
     `--click "<selector>"` to open the part first (§3).
  4. Never commit or push from that copy. Once Eeliya picks a direction, build it in the real
     checkout.

  The one-copy and PID-only stop rules below apply to this copy and its `bun run dev` server
  too.
- **The sandbox kit** (`sandbox/mocks/<name>.svelte`, §2–§5) is for brand-new UI that has no
  real home yet.
- Mocks are **local only**: `sandbox/mocks/<name>.svelte` is git-ignored. Never commit, push or
  copy them into the repo's history. (The kit, viewer, scripts and this doc are tracked.)
- **Data: fixed mock data.** Mocks use the kit's fixed fixture, `<EditorState files={SAMPLE_FILES}
  …>` or `sampleLive(…)` (§5), with several variations if the comparison needs them. Use real
  site data only when Eeliya asks for it.
- **Variants: show the likely ones in the first round.** Put every variant you think Eeliya
  might pick side by side in the first screenshot, so it takes as few rounds as possible.
- **Screenshots: at most one crop per screenshot, no zooms** unless something looks wrong. Keep
  only the delivered sheet; don't save crops or intermediate shots.
- **Scope: show only the setting or component being changed,** not the whole editor panel
  around it, unless Eeliya asks for the full panel.
- **No spacers, no surface wrapper.** A mock page is already on the editor's page surface, so
  picked states and fields have their real colors, and an open `Popover` or `Dropdown` is
  included in the shot by itself. Add no empty space for a popup and no `surface()` wrapper.
- Make them **on the PC Eeliya is using**, not on your own machine:
  - Home PC (Windows): repo at `S:\eeliyarasta-website` → `S:\eeliyarasta-website\sandbox\mocks\`
  - Work PC (WSL): repo at `~/work/eeliyarasta-website` inside WSL (commands start in Windows
    PowerShell) → `~/work/eeliyarasta-website/sandbox/mocks/`
- Don't touch Eeliya's uncommitted work on those PCs (e.g. untracked `content/pages/`).
- **Working on your own computer instead**: keep **one** working copy, with its installed
  packages, through all feedback rounds of a mockup. `bun run mock:copy -- <dir>` makes it from
  a `git archive` of origin/main and writes the hash to `<dir>/.mock-base` (it keeps
  `node_modules` and `sandbox/mocks/` when it refreshes). Before each round,
  `bun run mock:copy -- <dir> --check` says whether origin/main moved; refresh only then.
  Delete the copy only once Eeliya has picked a direction and the mock is done.
- **Stopping a mock server**: stop only the one you started, by its PID. When `bun run mock`
  starts a server it writes the PID to `sandbox/.mock-server.pid`; if you started
  `bun run mock:serve` yourself, note the PID of the real Vite process (`ss -ltnp` / `lsof -i
  :5199`), not the `bun run` wrapper: killing the wrapper leaves Vite running. Then `kill <pid>`
  (PowerShell: find it with `Get-NetTCPConnection -LocalPort 5199`, stop it with
  `Stop-Process -Id <pid>`). Never a broad `pkill`/`killall` (a port 5199 server may have been
  killed that way on Dec 8 2026). Keep it running through all screenshot rounds.

## 2. Push in one command

Pack the mock files as a base64 tar.gz on your side:

    tar czf - section-cards-a.svelte section-cards-b.svelte | base64 -w0

**Work PC** (from PowerShell, in the ewcms checkout, `S:\ewcms-dev\ewcms` or WSL's; `scripts/mock-push.mjs` writes, checks the server, prints timings; plain Node, no bash):

```powershell
'<b64>' | bun scripts/mock-push.mjs
'<b64>' | bun scripts/mock-push.mjs --rm old-a,old-b
```

Why base64: PowerShell rewrites `$…` and strips double quotes inside the command before WSL sees
it. Base64 has neither, so the payload arrives intact; wrap the command in **single** quotes and
put no `$` or `"` in it. Plain commands go as they are, e.g.
`wsl.exe bash -lc 'curl -s localhost:5199/__mocks/list'`.

**Windows PC** (plain PowerShell, no bash): write each file from its own base64 (no quoting
problems either), one command for all files:

```powershell
$d='S:\eeliyarasta-website\sandbox\mocks'; [IO.File]::WriteAllBytes("$d\section-cards-a.svelte",[Convert]::FromBase64String('<b64 of the file>')); Remove-Item "$d\old-a.svelte" -ErrorAction SilentlyContinue; (Invoke-WebRequest -UseBasicParsing http://localhost:5199/__mocks/list).Content
```

Output of `mock-push.mjs`: `wrote: …`, `deleted: …`, `server: all listed` (or `missing …` / `not
running`), `delete=…ms write=…ms check=…ms`. Overwriting a same-named mock is fine; `--rm` is
optional (only when asked to redo or clear mocks).

## 3. View and screenshot

    bun run mock:serve          # Vite on port 5199 (MOCK_PORT), HMR; new mocks appear by themselves

- List: `http://localhost:5199/sandbox/` · one mock: `…/?mock=<name>` · stacked:
  `?mock=a,b` · panel width `&width=N` · no panel `&bare=1` · `/__mocks/list` (JSON).
- Send Eeliya the links: `http://localhost:5199/sandbox/?mock=<name>`.
- Screenshot (Playwright on the installed Chrome, **DPR 1** by default; `--dpr N` for another
  scale): `bun run mock -- <name> [--bare] [--width N]
[--out file.png] [--scrollbars] [--variant name] [--dpr N]` → `$MOCK_DIR/<name>.png` (default `../mocks/` next to the checkout).
  Chrome: `CHROME`, else the installed Google Chrome. `bun run mock` and `bun run editor:shot`
  share one screenshot module, `scripts/shot.mjs` (launch, ready wait, PNG).
- **Ready flag.** A mock page sets `data-ready="ok"` on `#sandbox` once it is drawn and its fonts
  are in (`src/editor/lib/page-ready.js`); the editor sets it on `#editor` once its preview has
  rendered its page and the fonts are in. The shot waits for the flag, with no time limit: a
  cold dev server is simply waited for. `data-ready="failed"` (why in `data-ready-error`) means
  the page can't be shot.
- Scrollbars are hidden in shots; a mock about scrolling keeps them with `--scrollbars`, or by
  itself with `<script module> export const scrollbars = true; </script>`.
- A failed load is loaded again by itself (up to 4 tries), no need to run it twice: a cold
  server's "Failed to fetch dynamically imported module", a failed hold (`kit/ready.js`), or
  "Failed to fetch" shown inside the drawn mock. If it still fails, `bun run mock` exits
  non-zero and saves no PNG.
- A mock bigger than Chrome's 1200×1600 viewport grows the viewport to fit. The PNG holds what
  shows: a scroll area's rows below its edge don't make it taller (an open menu reaching out of
  the panel still counts).
- Several mocks in one call (`bun run mock -- a b`) stack every variant in one PNG.
- **Variants of one mock** (one mock file, several states, one PNG each): export `variants` and
  take them as props:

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

→ `<name>-few.png`, `<name>-many.png` (`--variant many`: only that one). In the browser,
`/sandbox/?mock=<name>` stacks all of them with their names, `&variant=many` shows one. A mock
without `variants` gives one PNG. The kit's `EditorState` props make good variants; `ui` is one
per page, so on the stacked page the last variant's state wins (each PNG is its own page).

- The real editor (`?edit`), not a mock: `bun run editor:shot -- <url?edit> [--out file.png]
  [--width N] [--height N] [--dpr N] [--click "<selector>"]... [--js "<expression>"]...` waits
  for the editor's ready flag (above). After each `--click` / `--js` step the editor checks the
  flag again: fonts, and running animations and slides done (a preview that loads another page
  takes the flag away until that page is drawn). A bad flag (`--width` without a number, an
  unknown option) fails with a clear message. DPR 1 by default.

## 4. Template (copy, rename, change the variants)

```svelte
<!-- mock: section cards: at rest vs hovered and open -->
<script>
  import { Compare, Variant, SectionCard, sampleLive } from '../kit/index.js';
  const live = sampleLive('short');
</script>

<Compare title="Section cards" note="At rest vs hovered with its widgets open" cols={2}>
  <Variant label="At rest (current)">
    <SectionCard {live} at={0} />
    <SectionCard {live} at={1} />
  </Variant>
  <Variant label="Hovered, open">
    <SectionCard {live} at={0} />
    <SectionCard {live} at={1} hover open hoverRow={0} />
  </Variant>
</Compare>
```

![The template mock](docs/template-mock.png)

## 5. Kit cheat sheet

Editor state (the preview's page with its row's active fill, a selected widget, an update
available or not, many pages): `<EditorState path="/about/" pages="many" update="available"
widget="wdg-1">{#snippet children(live)}…{/snippet}</EditorState>` (`kit/README.md`, Editor state).
Pass the fixed fixture: `<EditorState files={SAMPLE_FILES} …>` (`sample.js`). Without `files`,
`EditorState` fetches the dev server's real content: only when Eeliya asks for real data.

Import everything from `'../kit/index.js'` (from a mock). Real editor components, if you need
one the kit lacks: `'../../src/editor/svelte/<Name>.svelte'` (Button, Section, Field, Select,
Tabs, ExplorerHead, …). `{live}` is required wherever listed.

**Compare** — the mock's frame: title, note, a grid of variants.

| prop    | type       | default          | meaning                                                                  |
| ------- | ---------- | ---------------- | ------------------------------------------------------------------------ |
| `title` | string     | `''`             | one-line title                                                           |
| `note`  | string     | `''`             | a line under it                                                          |
| `cols`  | number     | `3`              | columns                                                                  |
| `width` | CSS length | `var(--panel-w)` | each column's width (a container: the editor's container queries see it) |

**Variant** — one labelled cell (label in accent, note muted, children stacked 12px apart).

| prop    | type   | default | meaning                                                        |
| ------- | ------ | ------- | -------------------------------------------------------------- |
| `label` | string | `''`    | e.g. `"Left (current)"`, `"A"`                                 |
| `note`  | string | `''`    | what it is, 1–2 lines (its 32px space is kept even when empty) |

**SectionCard** — a page section's card: the real `SectionCard.svelte` (title row: title, then the unsaved dot; its widgets always shown under the title). Its tools (+ Add widget, gear, ↑, ↓, trash, ⋯) are the tab's section toolbar (`SectionToolbar.svelte`), for the selected card.

| prop       | type         | default  | meaning                                                        |
| ---------- | ------------ | -------- | -------------------------------------------------------------- |
| `live`     | sampleLive() | required | the page state (one per mock, shared by the cards)             |
| `at`       | number       | `0`      | the section's index in that page                               |
| `selected` | bool         | `false`  | the selected card: border white 70%                            |
| `hover`    | bool         | `false`  | drawn hovered: border white 40%                                |
| `open`     | bool         | `false`  | its widgets open inside the card (the card grows)              |
| `hoverRow` | number       | `-1`     | that widget row drawn hovered (its 1px inset ring)             |
| `changed`  | bool         | `false`  | the 6px yellow unsaved dot (`--c-warning`) after the title     |
| `red`      | bool         | `false`  | its real delete confirm: over the card at its size, border red |

As built: not collapsible, no caret. Title: the section's `name`, else "Section N", one line (…), muted
when hidden. Its tools are the section toolbar, not the card: + Add widget, gear (settings), ↑ / ↓ (off at the first / last section), trash, ⋯ (Hide/Show, Duplicate).

**Ask** — the old delete confirm for an `over` snippet (old mocks). The card's `red` now shows
the real confirm.

| prop       | type   | default                  | meaning             |
| ---------- | ------ | ------------------------ | ------------------- |
| `question` | string | `'Delete this section?'` | the line at the top |

**WidgetCard** — one widget row: the real `WidgetRow.svelte` (its type, its title under it in the
link colour, eye, Duplicate, Delete; no grip, no order). Put it in a `<ul>`.

| prop     | type                       | default  | meaning                                                     |
| -------- | -------------------------- | -------- | ----------------------------------------------------------- |
| `widget` | `{id,type,title?,config?}` | required | `config.enabled === false` = hidden (eye-slash, faint name) |

**Panel** — the editor's side panel around your cards.

| prop          | type                                   | default           | meaning                                                                                                                                                                 |
| ------------- | -------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `area`        | `'pages'`\|`'areas'`\|`'theme'`\|…     | `'pages'`         | the area open: `pages` shows a page's head and tabs, others the body only                                                                                               |
| `editing`     | bool                                   | `false`           | edit (Done, undo / redo in the footer) or browse (Edit)                                                                                                                 |
| `tab`         | `'sections'`\|`'page-motion'`\|`'style'`\|`'page-settings'` | `'sections'`      | page tab (only in `pages`; Sections also holds the widgets' motion, Page motion the Scroll backdrop and Page entrance cards; Style the page's palette; Settings the SEO and Custom code cards; the old `'element-motion'` shows Sections, `'seo'` shows Settings) |
| `tabs`        | bool                                   | `true`            | `false` hides the page tabs                                                                                                                                             |
| `height`      | CSS length                             | `'844px'`         | panel height (body scrolls)                                                                                                                                             |
| `changes`     | number                                 | `0`               | unsaved count: "Unsaved changes", Publish on, Undo on                                                                                                                   |
| `unpublished` | number                                 | `0`               | saved, not published: "N changes to publish", Publish · N                                                                                                               |
| `phone`       | bool                                   | `false`           | the footer's Phone cell on (else Desktop)                                                                                                                               |
| `pending`     | string                                 | `'All published'` | the header's line when nothing is unsaved or unpublished                                                                                                                |
| `children`    | snippet                                | —                 | the scroll body                                                                                                                                                         |

**Modal** — a modal shell drawn in place (`.modal__box` + real ExplorerHead).

| prop               | type        | default                | meaning                          |
| ------------------ | ----------- | ---------------------- | -------------------------------- |
| `title`            | string      | required               | header title                     |
| `icon`             | `'fa-…'`    | `'fa-window-maximize'` | header icon                      |
| `crumbs`           | `[{label}]` | `[]`                   | header crumbs                    |
| `width` / `height` | CSS length  | `'720px'` / `'480px'`  | box size                         |
| `children`         | snippet     | —                      | body (16px padding, scrolls)     |
| `foot`             | snippet     | —                      | footer row (56px, space-between) |

**Sample data** (`sample.js`)

- `sampleLive(name | sections?)` → a fresh live editor state. `sampleLive()` = `SECTIONS`;
  `sampleLive('short' | 'full' | 'states')` = a `samplePage`; `sampleLive([...])` = your own.
- `samplePage.short`: 0 unnamed (intro) · 1 "Work" (grid "People", button)
- `samplePage.full`: 0 unnamed (intro) · 1 "Work" (grid, button) · 2 "Albums" (list) ·
  3 "Selected portrait and editorial work from the last three years" (projects, grid "Places") ·
  4 unnamed (projects, button)
- `samplePage.states`: 0 "Work" (grid, button) · 1 "Contact" hidden (button) · 2 unnamed, no widgets
- `SECTIONS`: the six-section home page · `PAGES`: the page menu items · `FILE`: `'pages/index.json'`
- `widget(id, type, title?)` builds a widget; `labelOf(widget)` its editor name. Widget types:
  `hero`, `intro` ("Statement"), `button`, `list`, …
  (`src/widgets/index.js`).

Own data: `sampleLive([{ id: 'sec-1', name: 'Work', enabled: false, widgets: [widget('wdg-1', 'grid', 'People')] }])`.

## 6. Design rules

- Real editor styles and icons only (they load inside a mock): tokens like `var(--space-2)`,
  `var(--c-card)`, `var(--c-accent)`, Font Awesome `fa-solid fa-…`, the real `Button`. No new look.
- Controls 32px (the default Button is `--size-control`), everything on a 4px grid (`--space-1` = 4px).
- At most 5 classes per element, so the markup never looks like Tailwind (no long utility-class chains; style in SCSS instead); accent **#33ccff** (`--c-accent`).
- Repeated declaration groups are SCSS mixins, not classes (`src/editor/styles/_mixins.scss`:
  `row`, `stack`, `muted`, `ellipsis`, `focus-ring`; `@use '../styles/mixins' as *;` in a
  `<style lang="scss">`). Only those five: don't add more for a mock.
- **A popup anchored to a button** is the real `Popover` (`Popover.svelte`). With a tip it sits
  under the trigger's one icon, which can start it inside a wide button: `wholeTrigger` starts it
  below the whole trigger, arrow centred. Use that option; don't add a stand-in anchor element.
- **No layout shifts, ever**: hints, markers, dots, red borders and confirms must not push or
  resize anything (overlay them, reserve their space, or use a border that already exists).
- Each mock compares **2+ variants side by side**; the current version is labelled **"(current)"**.
- Name: `<area>-<topic>.svelte` (e.g. `section-cards-noline`); first line a one-line
  `<!-- mock: what it compares -->` comment.
- Show realistic cases: unnamed, short and very long names, changed, empty (the sample pages have them).

### The current section card (decided, built)

`<SectionCard {live} at={i} />`

- Not collapsible. Title row: the title (one line), the unsaved dot after it. Its tools are
  the tab's section toolbar (`SectionToolbar.svelte`), a row under the tab line for the
  selected card: + Add widget, gear (the section's settings), ↑ / ↓, trash, ⋯ (Hide/Show
  section, Duplicate). 12px inside the card on every side.
- Its widgets are always shown under the title: 48px rows. A row opens that widget's settings,
  as a click on the widget in the preview does.
- A click on the card selects it (white 70% border, its section shown in the preview); a
  double click, or the toolbar's gear, opens its settings (one level: ← Back, Locate, the settings card).
  Hovered: a 40% white border. The title never changes colour.
- Buttons are the shared `Button` (five looks: default, primary, danger, ghost, link). They are
  not dimmed at rest; hover or press changes color and fill only. An icon with no text is a
  32×32 square in any look (24px only inside a field's label row). Only a disabled button is
  dimmed (`--o-disabled`).
- Hidden: the title muted, its widgets at 55%. Unsaved: the 6px yellow dot (`--c-warning`,
  `#ffcf7a`; the editor's one unsaved-changes dot, `unsaved-dot` in `_mixins.scss`), after the
  title, its room always kept (hidden while saved), so nothing shifts. The header's status dot is
  the same 6px dot: yellow with unsaved or unpublished changes, green when all is published.
- Delete: over the card at its size and 12px corners, opaque, red border, the question (one
  line) at the top, Delete (the shared danger Button, text “Delete”, 32px) then Cancel (a normal
  Button) at the bottom left, 8px in on every side (never scrolls). A widget's: one line over its
  48px row, its 8px corners, the question 12px in, the buttons 12px from the top, bottom and right.
- Cards: top level (section, Settings, pages list rows) `--radius-lg` 12px; nested (widget
  rows) `--radius-md` 8px. A collapsible card's caret is at its bar's right end.

![Section card states](docs/section-card-states.png)
![Delete confirm](docs/section-card-delete.png)
![The kit demo (kit-demo)](docs/kit-demo.png)

## 7. Speed

- Don't look anything up: this sheet has every prop. Write the whole mock in one go from the template.
- Use a `samplePage` instead of writing sample data.
- One push command per round (pack all files, `--rm` in the same call), no separate checks:
  `mock-push.mjs` already confirms the server lists them.
- Reply with the viewer links and one line per variant.
