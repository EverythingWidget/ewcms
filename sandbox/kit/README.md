# Mock kit

Pieces for mocks, so a mock only writes the bit it changes. They use the real components from
`src/editor/svelte/` (Section, SectionSettings, Button, Tabs, ExplorerHead) and,
where the app's markup lives inside a component (App's toolbar and footer, SectionsList's
widget cards), that component's own styles, read from its source and compiled in the browser
(`styles.js`). Nothing is copied, so the kit follows the app.

| Piece                                       | What it draws                                                                                                                                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Panel`                                     | the side panel: status / Edit or Done / Publish, the area open: in Pages a page head (`page`) and its tabs, scroll body, Desktop \| Phone / undo, redo (`area`, `editing`, `tab`, `tabs`, `height`, `changes`, `unpublished`, `phone`)                                |
| `SectionCard`                               | a section card on the sample page: the real SectionCard.svelte (`at`, `selected`, `hover`, `open`, `hoverWidget`, `changed`, `red`)                                                                                                                                      |
| `Ask`                                       | the old delete confirm for an `over` snippet (old mocks; `red` shows the real one)                                                                                                                                                                                    |
| `WidgetCard`                                | a widget card: the real WidgetCard.svelte (`widget`)                                                                                                                                                                                                                  |
| `Dialog`                                     | a dialog shell in place: `.dialog__box` + ExplorerHead, body, `foot` snippet                                                                                                                                                                                            |
| `Compare` / `Variant`                       | a title and labelled variants side by side (`cols`, `width`; `label`, `note`: its line only when given)                                                                                                                                                               |
| `OpenPopup`                                 | a field (any trigger) with its popup open under it: a `popup` snippet in a real Popover, or `options` for a Dropdown (`label`, `width`, `align`, `tip`, `wholeTrigger`)                                                                                               |
| `sampleLive()`, `SECTIONS`, `PAGES`, `FILE` | sample data: a six-section page in a real store / live state                                                                                                                                                                                                          |
| `samplePage`, `widget`                      | ready-made pages `short`, `full`, `states`: `sampleLive('full')` (indices in `sample.js`, `../MOCKUP-PROTOCOL.md`)                                                                                                                                                    |
| `EditorState`, `editorState()`              | made-up editor and preview state on the real state modules (`state.js`): `path` (the preview's page: its card's active fill), `pages` (made-up pages: a number or `'many'`), `widget` (selected), `update` (`'available'` \| `'up-to-date'`), `panel`, `mode`, `files` |
| `siteFiles()`, `withPages()`, `hold()`      | the dev server's content (as the editor loads it), content plus N made-up pages (half linked), hold the screenshot for a promise (`ready.js`)                                                                                                                         |

## Example

```svelte
<!-- sandbox/mocks/my-idea.svelte -->
<script>
  import { Compare, Variant, SectionCard, sampleLive } from '../kit/index.js';
  const live = sampleLive();
</script>

<Compare title="My idea" cols={2}>
  <Variant label="Now"><SectionCard {live} at={2} /></Variant>
  <Variant label="A" note="Selected, its widgets open, its delete confirm below">
    <SectionCard {live} at={2} selected open />
    <SectionCard {live} at={5} red />
  </Variant>
</Compare>
```

## Editor state

The real components that read the editor's state (the pages list, the About card, the
section cards' selection) draw made-up state from `EditorState`. It sets the real `ui` and
update state (`src/editor/svelte/state/ui.svelte.js`, `update.svelte.js`) and builds the page menu
with the editor's own `src/editor/lib/page-entries.js`, so nothing is copied:

```svelte
<script>
  import { EditorState } from '../kit/index.js';
  import PagesList from '../../src/editor/svelte/content/PagesList.svelte';
  const actions = { pickTarget() {}, setPanel() {}, pagesOp: async () => ({}) };
</script>

<EditorState path="/about/" pages="many" update="available" widget="wdg-ab7l">
  {#snippet children(live)}<PagesList {live} {actions} />{/snippet}
</EditorState>
```

Without `files` it loads the dev server's content (`GET /__editor/content`, the site
`bun run mock` serves) and the screenshot waits for it. A mock that needs no real site data
passes `files={SAMPLE_FILES}`, the kit's fixed fixture, so it never fetches. `editorState({ … })` is the same as a
function (sync, `files` given) that returns the live state. `ui` is one per page: mocks stacked
on one page share it. Its props make good variants: one mock, a PNG per state
(`../MOCKUP-PROTOCOL.md`, Variants).

Then `bun run mock -- my-idea --bare` (see `../MOCKUP-PROTOCOL.md`). `kit-demo` (`demo.svelte`) shows every piece.

## Kit photos

`assets/` holds three tiny generated pictures for mockups that need photos: `portrait.webp`,
`landscape.webp`, `square.webp` (about 1-2 KB each). Nothing uses them by itself. Import one in a
mock (`import portrait from '../kit/assets/portrait.webp'`), or start the dev server with
`EWCMS_KIT_PHOTOS=1` so the real editor's missing `/media/…` images get the kit photo of the
nearest shape (`photos.js`, Node only). See `../MOCKUP-PROTOCOL.md`, "Kit photos".
