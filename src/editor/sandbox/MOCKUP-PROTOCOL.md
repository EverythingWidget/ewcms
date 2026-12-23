# Mockup protocol (for any agent or bot)

**Hard rules.** Read first.

1. **One sheet, all likely variants.** Put every variant Eeliya might pick side by side in the
   first screenshot; label the current one "(current)". Show only the changed setting.
2. **At most one crop per screenshot, no zooms** unless something looks wrong.
3. **Skip `src/editor/sandbox/README.md`.** Read this file, plus the `docs/building-blocks.md` entry of
   each component you use (props are in the kit headers too).
4. **Use the kit helpers** (`import … from '../kit/index.js'`): `Compare`, `Variant`,
   `OpenPopup` (a popup open under a field), `Panel`, `SectionCard`, …. No wrapper divs to
   anchor a popup, no `surface()` wrapper: the shot includes open popups.
5. **Fixed mock data** (`SAMPLE_FILES`, `sampleLive(…)`, inline values), varied if needed. Real
   site data only if Eeliya asks.
6. **DPR 1** (the default); `--dpr N` only on request.
7. **"mup" = mockup only**: never build in `src/` until Eeliya approves. "jex" = explain only.
8. **Mocks are local**: `src/editor/sandbox/mocks/<name>.svelte` is git-ignored; never commit them.
9. Real editor styles, tokens, icons; 4px grid; no layout shifts. Restyling something:
   read `src/editor/sandbox/docs/DESIGN.md` first.

## 1. Where to make a mock

- **One standing clone per agent** (default for a bot). `bun run mock:copy -- <dir>` clones
  origin/main at your own `<dir>` (+ `bun install`) first, reuses it later. New
  mockup: `bun run mock:copy -- <dir> --reset` (origin/main, keeps `node_modules`,
  `src/editor/sandbox/mocks/` and shots). `--check` says if origin/main moved. Push is disabled in the
  clone; never delete or re-clone it. Don't touch Eeliya's uncommitted work.
- **Eeliya's PCs.** Home (Windows): `S:\eeliyarasta-website\sandbox\mocks\`. Work PC (WSL):
  `~/work/eeliyarasta-website/sandbox/mocks/`. Push files: §5.
- **A change to an existing editor part: use the real editor** in your standing clone. Edit the
  real components there. `bun run dev -- --port auto` starts the dev server on the first free
  port from 5300 (another server may hold 5173) and prints its URL (serves
  `test/fixtures/site-b`; run it in the clone, it needs no `--root`). Shoot
  `bun run editor:shot -- "http://localhost:<port>/?edit" --out <file.png>`, with that port
  (open it by its `at` URL, §3). Never commit or push from that clone. The sandbox kit
  is for brand-new UI.
- **Server.** `bun run mock` starts one if needed, writing its PID to `src/editor/sandbox/.mock-server.pid`;
  for `bun run mock:serve`/`bun run dev` note the real Vite process's PID
  (`ss -ltnp` on its port), not the wrapper's. Keep it through all rounds, then `kill <pid>`.
  Never `pkill`.

## 2. Recipe: a setting as variants side by side, with a popup open

Real Field (or any trigger) in a `Variant`; its popup open under it with `OpenPopup`:

```svelte
<!-- mock: Content box: segmented row vs popover list -->
<script>
  import { Compare, Variant, OpenPopup } from '../kit/index.js';
  import Field from '../../svelte/fields/Field.svelte';
  import SegmentedControl from '../../svelte/controls/SegmentedControl.svelte';
  import OptionListItem from '../../svelte/controls/OptionListItem.svelte';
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
          <OptionListItem item={o} on={o.value === 'cover'} center>
            {#snippet option(o)}<img src="data:…" alt="" /><span>{o.label}</span>{/snippet}
          </OptionListItem>
        {/each}
      {/snippet}
    </OpenPopup>
  </Variant>
</Compare>
```

- **`OpenPopup`**: the trigger is its children; its `popup` snippet is a real `Popover`'s
  content. With `options` it opens a `Dropdown` list.
- **A plain Select with its list open**: `<Select open options={…} value="cover" />`, or
  `<Field type="select" open … />`. No anchor needed.
- **Popover options**: `OptionListItem` (`item`, `on`, `active`, `option` snippet,
  `center`); never copy its styles.
- Pictures: inline `data:image/svg+xml,…` or `sampleLive` data.
- **Kit photos** (if needed): `portrait.webp`, `landscape.webp`,
  `square.webp` in `src/editor/sandbox/kit/assets/`. A sandbox mock imports one:
  `import portrait from '../kit/assets/portrait.webp';`. For the real editor (Media window,
  fixture pages), start the dev server with `EWCMS_KIT_PHOTOS=1`: a `/media/…` size missing on
  disk is then the kit photo of the nearest shape.
- A `Popover` with a tip may start inside a wide trigger: pass `wholeTrigger`.

## 3. View and screenshot

    bun run mock:serve          # Vite on port 5199 (MOCK_PORT), HMR; new mocks appear
    bun run mock -- <name> [--bare] [--width N] [--out file.png] [--variant name] [--scrollbars] [--dpr N]

- Browser: `http://localhost:5199/sandbox/?mock=<name>` (stacked `?mock=a,b`, `&variant=x`);
  send Eeliya those links.
- **Ready flag.** `#sandbox` (a mock) and `#editor` get `data-ready="ok"` once drawn with fonts;
  the shot waits for it.
  `data-ready="failed"`: `bun run mock` exits non-zero, no PNG saved.
- Open popups are included; scrollbars hidden (`--scrollbars`).
- **Variants of one mock** (several states, one PNG each): in `<script module>` export
  `variants = [{ name: 'few', props: {} }, …]`, taken with `$props()` →
  `<name>-few.png`; `--variant few` shoots one.
- The real editor: `bun run editor:shot -- <url?edit> [--out f.png] [--width N] [--height N]
[--dpr N] [--click "<selector>"]... [--js "<expr>"]... [--preview-click "<widget id | selector>"]...
[--preview-dblclick "<widget id | selector>"]... [--crop x,y,w,h]`; after each step it waits for the
  ready flag again.
- **Open the screen by its URL** from the "Screens and URLs" table in `docs/building-blocks.md`, with the
  **full `at` path** (`at=theme/typography`, not `at=theme`; a window on top is `dialog=…`).
  Never `--click` to reach a screen, no probe scripts. `editor:shot` moves the mouse off the page before
  shooting, so no hover outline shows; a popover opens with
  `--js "document.querySelector('<selector>').click()"`.
- **`--crop x,y,w,h`**: that viewport rectangle, in viewport px (1440 wide), not preview px; outside it exits non-zero.
- `--preview-click` / `--preview-dblclick` click inside the preview iframe, by widget id
  (`wdg-ab7l`), section id or selector; only in Edit mode (`--click "[data-edit-toggle]"` first).
  A double-click on a widget opens its popup.
- **Chrome profile.** Each mockup copy has its own Chrome profile (`<tmp>/ewcms-shot-job-<hash>/`,
  by its folder, or `EWCMS_SHOT_JOB`). Shots of one job share it: pass
  `--keep-profile` on the job's first shot, later shots join it. A one-off shot removes its
  profile on exit.
- **Last step, once Eeliya picks a variant:** save the mockup as a patch on the ticket, for a redo
  or the build. Save both in `/workspace/ewcms-shots/<name>/` (not the clone):
  1. `bun run mock:copy -- <dir> --patch > /workspace/ewcms-shots/<name>/mock.patch` prints the copy's full diff
     against origin/main, new files (fixture JSON) included; no binary files (fixtures use media
     already in the repo).
  2. Save each shot's exact `editor:shot` command (URL, size, dpr, steps, `--crop`) in
     `shots.txt`, one per line, with `<port>` and `<out>`: `<out>` is a path prefix, each line
     adds its suffix (`--out <out>-open.png`).
  3. Post both on the ticket, each collapsed, next to the shots:
     `<details><summary>Mockup patch</summary>` then a ```diff fence with the patch, then
     `</details>`; the same with `<summary>shots.txt</summary>` and a plain fence.
  4. **Cleanup:** `bun run shot:clean` removes your own profile, delete that mockup's files from
     `src/editor/sandbox/mocks/` (`<name>.svelte` / `.html`, history and thumbnails), run
     `bun run mock:copy -- <dir> --reset` (undoes `src/`, fixture and generated changes), and stop
     your own dev server (`kill <pid>`, §1).
- **Redo, or build from an approved mockup:** `bun run mock:copy -- <dir> --apply <patch file>`
  (save the ticket's patch to a file). It resets the copy to origin/main, then applies the patch.
  Then `bun run mock:copy -- <dir> --shots /workspace/ewcms-shots/<name>/shots.txt --port auto
  --out /workspace/ewcms-shots/<name>/<prefix>` fills `<port>` (auto: the dev server running in
  `<dir>`; or the printed number) and `<out>`, warms the server (loads the editor once), and runs
  the lines. Keep the first shots.

## 4. Kit

Import from `'../kit/index.js'`; props in each header.
`Compare`, `Variant`, `OpenPopup`, `Panel`, `SectionCard`, `WidgetCard`, `Dialog`, `EditorState`
(pass `files={SAMPLE_FILES}`), `sampleLive('short' | 'full' | 'states')`, `widget(…)`, `hold(promise)`.
`kit-demo` shows every piece. An editor component not in the kit:
`'../../svelte/<folder>/<Name>.svelte'`. Name a mock `<area>-<topic>.svelte`.

## 5. Push to a PC

Pack the mock files as base64:

    tar czf - a.svelte b.svelte | base64 -w0

**Work PC**, in the ewcms checkout: `'<b64>' | bun scripts/mock-push.mjs [--rm old-a,old-b]`
**Windows PC**: per file,
`[IO.File]::WriteAllBytes("$d\a.svelte",[Convert]::FromBase64String('<b64>'))` with
`$d='S:\eeliyarasta-website\sandbox\mocks'`. Reply with the viewer links.
