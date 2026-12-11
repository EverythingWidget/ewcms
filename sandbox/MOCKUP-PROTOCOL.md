# Mockup protocol (for any agent or bot)

**Hard rules.** Read these, then start.

1. **One sheet, all likely variants.** Put every variant Eeliya might pick side by side in the
   first screenshot; label the current one "(current)". Show only the setting being changed.
2. **At most one crop per screenshot, no zooms** unless something looks wrong.
3. **Skip `sandbox/README.md`.** Read this file, plus only the `docs/building-blocks.md` entry of
   each component you use (`rg -n -A10 "^- \*\*.*Popover" docs/building-blocks.md`). Props are
   also in the header comment of `sandbox/kit/<Name>.svelte`.
4. **Use the kit helpers** (`import … from '../kit/index.js'`): `Compare`, `Variant`,
   `OpenPopup` (a popup open under a field), `Panel`, `SectionCard`, …. No wrapper divs to
   anchor a popup, no `surface()` wrapper: a mock page already has the
   editor's surface; the shot includes open popups by itself.
5. **Fixed mock data** (`SAMPLE_FILES`, `sampleLive(…)`, inline values), varied if needed. Real
   site data only when Eeliya asks.
6. **DPR 1** (the default); `--dpr N` only on request.
7. **"mup" = mockup only**: never build in `src/` until Eeliya approves. "jex" = explain only.
8. **Mocks are local**: `sandbox/mocks/<name>.svelte` is git-ignored; never commit them.
9. Real editor styles, tokens, icons only; 4px grid; no layout shifts. Restyling something:
   read `sandbox/docs/DESIGN.md` first.

## 1. Where to make a mock

Don't touch Eeliya's uncommitted work.

- **The box (or any computer of your own), the default for a bot: one standing clone per agent.**
  `bun run mock:copy -- <dir>` clones origin/main at your own `<dir>` (+ `bun install`) the first
  time, and reuses it later. New mockup: `bun run mock:copy -- <dir> --reset` (fetch,
  `reset --hard origin/main`, `clean -fd`; keeps `node_modules`, `sandbox/mocks/` and shots;
  `bun install` only if `bun.lock` changed). `--check` says whether origin/main moved. Push is
  disabled in the clone. Never delete or re-clone it.
- **Eeliya's PCs.** Home PC (Windows): `S:\eeliyarasta-website\sandbox\mocks\`. Work PC (WSL):
  `~/work/eeliyarasta-website/sandbox/mocks/`. Push files with §5.
- **A change to an existing editor part: use the real editor** in your standing clone. Edit the real
  components there, `bun run dev` (serves `test/fixtures/site-b`), shoot
  `bun run editor:shot -- "http://localhost:5173/?edit" --out <file.png>` (open the screen by its `at` URL, §3). Never commit or push from that clone. The sandbox kit is for brand-new UI.
- **Server.** `bun run mock` starts one if needed and writes its PID to
  `sandbox/.mock-server.pid`; for `bun run mock:serve` or `bun run dev` note the PID of the real
  Vite process (`ss -ltnp` on port 5199), not the `bun run` wrapper. Keep it through all rounds,
  then `kill <pid>` (PowerShell: `Get-NetTCPConnection -LocalPort 5199`,
  `Stop-Process -Id <pid>`). Never `pkill` / `killall`.

## 2. Recipe: a setting as variants side by side, with a popup open

Real Field (or any trigger) in a `Variant`; its popup open under it with `OpenPopup`:

```svelte
<!-- mock: Content box: segmented row vs popover list -->
<script>
  import { Compare, Variant, OpenPopup } from '../kit/index.js';
  import Field from '../../src/editor/svelte/Field.svelte';
  import SegmentedControl from '../../src/editor/svelte/SegmentedControl.svelte';
  import OptionRow from '../../src/editor/svelte/OptionRow.svelte';
  const OPTIONS = [
    { value: 'cover', label: 'Cover' },
    { value: 'fill', label: 'Fill' },
  ];
</script>

<Compare title="Image: Content box" cols={2} width="260px">
  <Variant label="Segmented row">
    <OpenPopup label="Content box" width={236}>
      <Field label="Content box" type="select" options={OPTIONS} value="cover" onvalue={() => {}} />
      {#snippet popup()}
        <SegmentedControl variant="stacked" options={OPTIONS} value="cover" onchange={() => {}}>
          {#snippet content(o)}<img src="data:…" alt="" /><span>{o.label}</span>{/snippet}
        </SegmentedControl>
      {/snippet}
    </OpenPopup>
  </Variant>
  <Variant label="Popover list">
    <OpenPopup label="Content box" width={236}>
      <Field label="Content box" type="select" options={OPTIONS} value="cover" onvalue={() => {}} />
      {#snippet popup()}
        {#each OPTIONS as o (o.value)}
          <OptionRow item={o} on={o.value === 'cover'} center>
            {#snippet option(o)}<img src="data:…" alt="" /><span>{o.label}</span>{/snippet}
          </OptionRow>
        {/each}
      {/snippet}
    </OpenPopup>
  </Variant>
</Compare>
```

- **`OpenPopup`**: the trigger is its children; `popup` snippet = what a real `Popover` holds
  (`label`, `width`, `align`, `tip`, `wholeTrigger` go to the Popover). With `options` (and
  `value`, an `option` row snippet) it opens a real `Dropdown` list instead.
- **A plain Select with its list open**: `<Select open options={…} value="cover" />`, or
  `<Field type="select" open … />`. No anchor needed.
- **Dropdown-style rows in a Popover**: `OptionRow` (`item`, `on`, `active`, `option` snippet,
  `center` to middle-align a picture and a label). Never copy its styles.
- Pictures: inline `data:image/svg+xml,…` or `sampleLive` data; nothing to fetch.
- **Kit photos** (only when a mockup needs photos): three tiny
  generated pictures in `sandbox/kit/assets/`: `portrait.webp` (240×300), `landscape.webp`
  (320×213), `square.webp` (240×240). A sandbox mock imports one:
  `import portrait from '../kit/assets/portrait.webp';` then `<img src={portrait} />`. For the
  real editor (Media window, fixture pages, whose image files aren't in git), start the dev
  server with `EWCMS_KIT_PHOTOS=1` (PowerShell: `$env:EWCMS_KIT_PHOTOS='1'`): a `/media/…` size
  missing on disk is then answered with the kit photo of the nearest shape.
- A variant with no `note` has no note line; give one only when it says something.
- A `Popover` with a tip may start inside a wide trigger: pass `wholeTrigger`.

## 3. View and screenshot

    bun run mock:serve          # Vite on port 5199 (MOCK_PORT), HMR; new mocks appear by themselves
    bun run mock -- <name> [--bare] [--width N] [--out file.png] [--variant name] [--scrollbars] [--dpr N]

- Output: `--out`, else `$MOCK_DIR/<name>.png`.
- Browser: `http://localhost:5199/sandbox/?mock=<name>` (stacked `?mock=a,b`, `&width=N`,
  `&bare=1`, `&variant=x`); the list is `/__mocks/list`. Send Eeliya those links.
- **Ready flag.** `#sandbox` (a mock) and `#editor` get `data-ready="ok"` once drawn with fonts in;
  the shot waits for it with no time limit, so a cold server is just waited for.
  `data-ready="failed"` (`data-ready-error`) means it can't be shot; a failed load is retried by
  itself (up to 4 tries), then `bun run mock` exits non-zero and saves no PNG.
- Open `Popover`/`Dropdown` popups are measured and included; a mock taller than 1200×1600 grows
  the viewport. Scrollbars are hidden (`--scrollbars`, or `export const scrollbars = true` in a
  `<script module>`).
- **Variants of one mock** (one file, several states, one PNG each): in `<script module>` export
  `variants = [{ name: 'few', props: {} }, { name: 'many', props: { pages: 'many' } }]` and take
  the props with `$props()` → `<name>-few.png`; `--variant many` shoots one.
- The real editor: `bun run editor:shot -- <url?edit> [--out f.png] [--width N] [--height N]
[--dpr N] [--click "<selector>"]... [--js "<expr>"]... [--preview-click "<widget id | selector>"]...
[--preview-dblclick "<widget id | selector>"]... [--crop x,y,w,h]`; after each step it waits for the
  ready flag again.
- **Open the screen by its URL** from the "Screens and URLs" table in `docs/editor.md`, with the
  **full `at` path** (`at=theme/typography`, not `at=theme`; a window on top is `dialog=…`).
  Never `--click` to reach a screen, no probe scripts.
- **`--crop x,y,w,h`**: that rectangle of the viewport (CSS px); outside it exits non-zero.
- **Next to each attached shot, put the exact `editor:shot` command** (URL, size, dpr, steps,
  `--crop`), so it can be redone in one run.
- `--preview-click` clicks inside the preview iframe, by widget id (`wdg-ab7l`), section id
  (`sec-…`) or a CSS selector there.
  A preview click selects only in Edit mode (`--click "[data-edit-toggle]"` first);
  `--preview-dblclick` on a widget selects it and opens its popup.
- **Chrome profile.** Shots of one mockup job share one Chrome profile (`<tmp>/ewcms-shot-job/`):
  pass `--keep-profile` on the job's first shot, later shots join it by themselves. **Last step, once the mockup is decided** and the shots are on the ticket:
  `bun run shot:clean` removes the profile, then delete that mockup's files from `sandbox/mocks/`
  (`<name>.svelte` / `.html`, its history and thumbnails). A one-off shot removes its profile when it exits.

## 4. Kit

Import everything from `'../kit/index.js'`; each piece's props are in its header comment.
`Compare` (`title`, `note`, `cols`, `width`), `Variant` (`label`, `note`), `OpenPopup`,
`Panel` (the side panel), `SectionCard`, `WidgetCard`, `Dialog`, `EditorState` (made-up editor
state; pass `files={SAMPLE_FILES}`), `sampleLive('short' | 'full' | 'states')` (ready pages),
`widget(id, type, title?)`, `hold(promise)` (hold the shot). `kit-demo` shows every piece. A real
editor component the kit lacks: `'../../src/editor/svelte/<Name>.svelte'`. Name a mock
`<area>-<topic>.svelte`.

## 5. Push to a PC

Pack the mock files as base64 and send them in one command (PowerShell mangles `$` and `"`, base64
has neither):

    tar czf - a.svelte b.svelte | base64 -w0

**Work PC**, in the ewcms checkout: `'<b64>' | bun scripts/mock-push.mjs [--rm old-a,old-b]`
(prints `wrote:`, `deleted:`, `server: all listed`). **Windows PC**: per file,
`[IO.File]::WriteAllBytes("$d\a.svelte",[Convert]::FromBase64String('<b64>'))` with
`$d='S:\eeliyarasta-website\sandbox\mocks'`. Reply with the
viewer links and one line per variant.
