# Editor style guide (as built)

What the editor (`src/editor/`) looks like and how it is built **today**, read from the code on
10 Dec 2026 (main `237e9cc`). It describes what is there, not what should be. Where the code does
one thing in several ways, every way is listed with where it is used, marked **⚑ Variants**, and
no winner is picked. The audit of those variants comes later as separate tickets (#49).

**One place to look.** This page links to the other docs instead of repeating them:

| For | Read |
| --- | --- |
| Which component does a job, with a copyable example | [building-blocks.md](building-blocks.md) (it also holds the glossary) |
| Token values | [`src/editor/styles/_tokens.scss`](../src/editor/styles/_tokens.scss), mixins in [`_mixins.scss`](../src/editor/styles/_mixins.scss) |
| Lint rules for editor CSS | [`scripts/stylelint-editor-rules.mjs`](../scripts/stylelint-editor-rules.mjs) |
| Making a mockup | [sandbox/MOCKUP-PROTOCOL.md](../sandbox/MOCKUP-PROTOCOL.md), mock design rules in [sandbox/docs/DESIGN.md](../sandbox/docs/DESIGN.md) |
| The site's colours (not the editor's) | [COLORS.md](COLORS.md) |
| Areas, panels and what each screen does | [editor.md](editor.md) |

An earlier draft, [`docs/design-system.md`](https://github.com/EverythingWidget/ewcms/blob/docs/design-system/docs/design-system.md),
lives on the unmerged branch `docs/design-system`
(4 Dec 2026). It mixes "should" with "as built". Its agreed principles are listed under
[Principles](#principles-recorded-so-far). Its "open gaps" were re-checked against main. Those
still true are in the sections below; the others are marked as fixed under
[Draft gaps re-checked](#draft-gaps-re-checked).

Contents: [Principles](#principles-recorded-so-far) · [Tokens](#tokens) ·
[Layout and spacing](#layout-and-spacing) · [Class names](#class-names) · [Fields](#fields) ·
[Buttons](#buttons) · [Headers, tabs, cards](#headers-tabs-and-cards) ·
[Lists and rows](#lists-and-rows) · [Dialogs, popups, popovers](#dialogs-popups-and-popovers) ·
[Hints, help, errors, empty](#hints-help-errors-and-empty-states) ·
[States](#states-busy-unsaved-disabled-selected) · [Icons](#icons) · [Words](#words) ·
[Motion](#motion) · [Guards](#guards) · [Variant count](#variant-count)

---

## Principles recorded so far

From building-blocks.md, DESIGN.md, the design-system draft and Eeliya's decisions:

- **One component per job.** A second copy is extracted first ([building-blocks.md](building-blocks.md) rules 1–6).
- **Nothing jumps.** A hint, marker or dot that appears must not push anything. Reserve its room
  (hidden while off), or open it smoothly from height 0 (ErrorRow). Smooth open/close is fine.
- **Calm, dark, quiet chrome.** Parts are told apart by shade, not lines (`--c-line` is
  `transparent`). Surfaces are solid, never translucent or blurred.
- **No storage paths in the chrome** (`content/…`, `media/…`): the user never needs to know where
  content lives (draft "Purpose").
- **4px grid**, 32px controls, real tokens only (lint-enforced, see [Tokens](#tokens)).

---

## Tokens

All in `_tokens.scss` (`:root`). Hex and px font sizes appear only there (lint `local/no-raw-tokens`).

| Group | Tokens | Used for |
| --- | --- | --- |
| Raw palette | `--gray-*`, `--white-a*`, `--black-a*`, `--red-*`, `--amber-300`, `--teal-*`, `--sand-*`, `--cyan-400`… | Only to define the `--c-*` roles below |
| Surfaces | `--c-bg` (page), `--c-surface`, `--c-surface-2/3`, `--c-card`, `--c-panel-head`, `--c-panel-bar` | Panel, cards, modals |
| Tinted cards | `--c-page-card` + `--c-page-accent` (sand), `--c-widget-card` + `--c-widget-accent` (teal) | Page rows / page-tone rows; widget rows and the widget popup |
| Text | `--c-text`, `--c-text-strong`, `--c-text-dim`, `--c-text-soft`, `--c-text-muted`, `--c-text-faint` | Strongest to quietest |
| Status | `--c-accent` (#3cf), `--c-link`, `--c-danger(-hover)`, `--c-error(-strong)`, `--c-warning` (amber, unsaved), `--c-notice` (orange, warn hints), `--c-success` | |
| Surface-relative (set by `surface()` mixin) | `--field-bg`, `--field-bg-dim`, `--field-tile`, `--field-hover`, `--text-quiet`, `--selected-bg/-fg`, `--focus-ring` | Every control reads these, so a control looks right on any surface |
| Space | `--space-1…6` = 4, 8, 12, 16, 24, 32px | Gaps, padding, margins |
| Named gaps | `--gap-fields` 16, `--gap-rows` 8, `--gap-label` 8, `--gap-items` 12, `--gap-cards` 20 | See ⚑ below |
| Radius | `--radius-xs` 2, `sm` 4, `md` 8, `lg` 12, `xl` 16, `2xl` 20, `3xl` 28, `pill`, `round` | `md`: controls, nested rows. `lg`: top-level cards and rows. `2xl`: modals |
| Type | `--fs-2xs` 9 … `--fs-3xl` 26; `--f-mono` (DM Mono, the UI font), `--f-display` (modal and AnimEditor titles) | |
| Sizes | `--size-control` 32, `--size-label` 24, `--size-unsaved` 6, `--panel-w` 400 | |
| Opacity | `--o-disabled` 0.35, `--o-dim` 0.55 | The only mid opacities (guard test) |
| Layers | `--z-toolbar`, `--z-connector`, `--z-popup`, `--z-popover`, `--z-overlay(-box)` | Editor-wide stacking |
| Time | `--dur-fast` 0.2s, `--dur-base` 0.3s, `--dur-slow` 0.5s, `--ease-out` | Every transition |

**Lint (editor files only):** `local/grid-4px` (sizes and gaps in multiples of 4px; 0, 1px and
999px+ allowed), `local/no-alpha-text-color` (solid text colours only), `local/no-raw-tokens`.

**Usage today** (`var(--…)` counts in `src/editor`): `space-2` 171, `space-3` 139, `space-1` 118,
`space-4` 39, `space-5` 13, `space-6` 1. Named gaps: `gap-rows` 7, `gap-items` 6, `gap-fields` 4,
`gap-cards` 2, `gap-label` 1. Radius: `md` 52, `lg` 21, `sm` 20, `pill` 9. Type: `fs-sm` 38,
`fs-xs` 32, `fs-base` 29, `fs-2xs` 20.

- **⚑ Variants: named gap vs space token for the same job.** `--gap-*` tokens exist, but most
  gaps use `--space-*` directly (27× `gap: var(--space-2)`, 18× `space-1`, 12× `space-3`, against
  14 uses of all `--gap-*` together). Fields are spaced by `--gap-fields` in `.fields`,
  `ThemePanel`, `SectionSettings`, and by raw `--space-*` elsewhere.
- **⚑ Variants: raw px sizes next to tokens.** For example, `Tabs.svelte` `.tabs__btn`
  `height: 32px` and `.pane__head` `height: 32px`, against `--size-control`. Also row heights
  of `48px` in 11 files (`PageRow`, `ListItemRow`, `WidgetRow`, `SectionCard`, `SettingsPopup`,
  `SectionPopup`, `SourceField`…), with no token.
- **⚑ Variants: three text sizes for mono UI copy.** `--fs-sm` (labels, hints, buttons),
  `--fs-base` (inputs, row titles, card bar), `--fs-xs` (sub-labels such as `.seo__head` and
  `.page-head__label`).

---

## Layout and spacing

- **Panel:** `--panel-w` 400px on the right. Below 900px the editor stacks the preview above the
  panel (`App.svelte`). `.app__body` pads 12/12/24 with `gap: var(--gap-items)`.
- **Field lists:** `.fields` is a 2-column grid with `gap: var(--gap-fields)`. Children span both
  columns, `.is-half` takes one, and below a 308px container a half takes the full row
  (`editor.scss`).
- **Stacks and rows:** the `stack($gap)` (grid) and `row($gap)` (flex, centred) mixins.
- **Inside a field (#46, decided, not built yet):** today the field's own spacing comes from
  margins: `.field__label { margin-bottom: var(--gap-label) }`, `.field__help { margin-top:
  var(--space-1) }` (`editor.scss`), and `.field__add { margin-top: var(--space-2) }` (`Field.svelte`).
  **#46 decision:** `.field` becomes `flex column` with `gap: var(--gap-label)`; the label and help
  lose their margins, and the help follows the same gap. Outside styles that reach into
  `.field__label`: `Switch.svelte` (`.field__label > .switch`), `SiteSettingsPanel.svelte`
  (`.site-settings-panel__cookie-fields.is-disabled`), `ScrollBackdrop.svelte` (`.bd--off`), and ColorPicker's
  `.color-picker__chans .field__input`.

**⚑ Variants: gap vs margin.** There are 79 `gap` declarations and 155 `margin` declarations in
editor svelte/scss. 52 component files use a non-zero margin for spacing. Most margins are in
`PublishModal`, `ColorElement`, `ThemePanel`, `AnimEditor`, `AboutModal`, `WidgetSource`,
`MotionElements`, `EntranceCurtain` and `HeaderPart`. The common margin forms are `margin: 0`
(43, resets), `margin-left: auto` (10, pushing to the end), `margin-top: var(--space-1)` (5) and
`margin-bottom: var(--space-3/-4)` (5 each). #46 "Later" covers sweeping them.

**⚑ Variants: pushing to the end of a row.** `margin-left: auto` (`.field__label > .button`,
`.field__inherit`, `Switch`, `Field.svelte`), a spacer `<span class="section-toolbar__gap">` (`SectionToolbar`),
and `.app__foot-gap` (`App.svelte`).

---

## Class names

Class names are BEM: `block`, `block__part`, `block--modifier`, plus state classes `is-*` and `has-*`.
**Settled in #47:** the block is the component's file name in kebab-case (`BackHead.svelte` →
`.back-head`, `WidgetToolbar.svelte` → `.widget-toolbar`). Everything a component draws is a part of its
block: a modal's sub-areas are `.media-modal__detail`, `.publish-modal__row`, `.about-modal__update-btns`;
the app shell's are `.app__body`, `.app__view`, `.app__foot`. A part of a part is flattened with a hyphen
(`.color-element__role-hex`), never `a__b__c`. A SCSS `&-x` / `&__x` under a part follows the same rule.

- **Checked by stylelint** (`local/block-is-file-name`, `scripts/stylelint-editor-rules.mjs`): in
  `src/editor/svelte/*.svelte` every class selector in a `<style>` block must start with the file's own
  block. Skipped: selectors inside `:global(...)`, `@keyframes`, and the state classes `is-*`, `has-*`,
  `tone-*`. `scripts/block-allow.mjs` is the allow-list for a component that must keep a foreign block; it
  is empty.
- **Another component's class:** a scoped rule never styles a class it doesn't own. Either wrap it in
  `:global(...)`, or give the element its own class next to the shared one (`class="modal__title
  explorer-head__title"`).
- **Shared global classes** live in `styles/editor.scss` and keep their own names: `.field` (with
  `.field__label`, `.field__image-*`), `.number-field`, `.fields`, `.pane`, `.modal`, `.card`,
  `.confirm`, `.ease`, `.entrance-curtain`… The rule doesn't cover that file.
- **Not renamed:** Prism's token classes in `CodeEditor` (under `:global`), and the preview overlay's
  `.sel`, `.link.is-sel` (`overlay.js`, in a shadow DOM of its own).
- **States:** `is-selected` is the chosen item (`is-sel` is gone), `is-off`, `is-hidden`, `is-disabled` as
  before. `is-active` stays only where it does not mean "chosen": `ListItemRow` and `PageRow` (the row
  that is open or focused, next to `is-selected`), `OptionRow` and `WidgetsModal`'s tile (the keyboard
  highlight, next to `is-on` / the choice), and `EntranceCurtainTimeline`'s handle (being dragged). The
  site's own `is-active` (carousel, menu) is outside the editor.

---

## Fields

`Field.svelte` is every labelled control (see [building-blocks.md](building-blocks.md) for its
props and types).

Anatomy, top to bottom:

1. **Label row** `.field__label`, 24px (`--size-label`), muted `--text-quiet`, `--fs-sm`. In order:
   the label (sentence case), (i) `InfoHelp` from `tip`, the unsaved dot (`::after`, room always
   kept), the `ResetArrow` from `reset` (24px reserved), and `actions` at the end
   (`margin-left: auto`). Buttons in the row are 24px (`--btn-height: var(--size-label)`).
2. **Control** `.field__ctrl`. Inputs are `.field__input`: `--field-bg`, `--radius-md`, 8px padding, a
   16px line (32px tall), and the focus ring (inset 1px) on focus. An image is a 64px card
   (`.field__image`, `.field__image-thumb`), and so is the colour well (`ColorSlot`).
3. **Help** `.field__help` (one muted line, from `help`).
4. **Error** `ErrorRow` (from `error`): opens from height 0, takes no room when empty.

States: `is-unsaved` (dot visible, label brighter `--c-text`), `is-selected` and `:focus-within`
(label `--text-strong`, input ring), `view` = `read` / `inherit` (control at `--o-disabled`, inert)
/ `dim`.

**Fallback inside the field (#45).** When a field is empty and something else is used instead,
the field shows what. A text field puts the fallback in its `placeholder` (page Title, Description,
via `lib/seo-fallback.js`). An image field takes `fallbackImage` (the thumb dimmed at `--o-dim`,
with its name) and `fallbackNote` ("Using the site’s image (Site settings › SEO)").

- **⚑ Variants: the label class.** ✓ settled (#46): one `.field__label` replaces
  `.field__label` (Field), `.source-field__label` (SourceField) and `.field__image-label` (image field inside a
  Field), and the label rules in `editor.scss` now name only it. A field (`.field`) is a flex column
  with one `gap: var(--gap-label)`, so the label, control, help and error row all have the same
  space; the label and help no longer carry their own margins.
- **⚑ Variants: explaining a field.** `help` (a line under it, 17 uses), `tip` (an (i) popover, 8),
  a `<Hint>` placed after the field by the caller (for example SeoSection's Noindex line and
  SlugField's note), and placeholder text.
- **⚑ Variants: placeholder wording.** Examples as data (`e.g. Contact`, `my-page`, `5:7`,
  `https://…`); the fallback value (`Theme's`, a number, the site name, `Using the page’s heading:
  “About”`); `none` / `empty: none` / `—`; an instruction (`Pick…`, `Pick a value`, `+ Property`,
  `+ add property`, `Search items`).
- **⚑ Variants: hand-made inputs outside Field.** ✓ settled (#46): one `Input.svelte` (with
  the `.field__input` look; `as="textarea"` and `as="div"` for the other shapes) is used by Field and
  by every former bare `<input class="field__input">` (`AddPageModal`, `MakeSyncedModal`,
  `FirstRunModal`, Media, Sources, Items, Preview and Publish dialogs, ColorPicker, WidgetLayout,
  Slider, SlugField, ElementsInput). A guard test fails if anything else makes a `.field__input`
  element.
- **Slug note (#45 follow-up):** `SlugField` renders its note line only when there is an error
  or a note. It opens and closes with the shared `grow` transition (height and opacity,
  `--dur-base`), so its space is not reserved.

---

## Buttons

`Button.svelte` is every action button. A raw `<button>` is allowed only inside a control
(allowlist with reasons in `test/button-unify.test.mjs`: tabs, segments, grips, tiles, the
caret, crumbs…, 26 files).

| Look (`variant`) | Look | Where (files) |
| --- | --- | --- |
| default | `--field-bg` fill, inset highlight, uppercase `--fs-sm` 500, 0.06em | Edit/Done, Cancel, Close, OK, BackHead ←, the `.back-head` gear, Add, Use the title… |
| `primary` | `--c-text` fill, dark text | The main action of a window: Publish, Add, Make synced, Start, Restore, OK (9 files, 12 uses) |
| `danger` | `--c-danger` fill | Delete in confirms, Discard (5 files, 8 uses) |
| `ghost` | no fill at rest, sentence case `--fs-base`; hover `--field-hover` | Toolbars, row actions, × close, undo/redo, Add section (26 files, 76 uses) |
| `link` | underlined inline text | Inside hints and fields (3 files) |

- **Size:** 32px (`--size-control`), radius `--radius-md`. The only override is `--btn-height`:
  24px in a field's label row. An icon with no text is a 32×32 square in any look (`btn--solo`).
  `wide` is full width (Add section, the ⋯ menu items).
- **Hover and press:** fill changes only, nothing moves. Pressed is `--selected-bg` with a glow.
  Disabled is `--o-disabled`.
- **Button rows in a window:** `.modal__actions` is a flex row, right-aligned, 16px gap, 16px
  above. The order is secondary first, then primary (Cancel · Add; Later · Start; Discard ·
  Restore). Page settings has only Close.
- **Row buttons (#45):** ghost icon buttons, packed to the right with no empty placeholders. The
  gear is last, so delete sits next to it. Pages and Templates rows (`PagesList`) show
  Duplicate · Delete · gear. They rest faint and brighten with the row (`row-actions` mixin:
  PageRow, WidgetRow, ListItemRow, ListField, ImageList).
- **The `.back-head` gear (#45):** a plain default Button, the same look as the back arrow
  (`PageHead` → `BackHead`'s `trailing`). It opens page or template settings.
- **Section toolbar** (`SectionToolbar`, 40px row): ghost icon buttons in the order + · gear ·
  locate · eye · copy · ↓ · ↑ · trash, then ⋯ (Hide section / Show section, Duplicate, Make synced…). In the
  template editor (`addOnly`) it shows only the card name and +. (#45: an earlier comment put + and
  the gear there; the mockup feedback moved the gear to the top bar, and v3 was approved that way.)
- **Delete confirm (#63, settled):** over the row or in the window header, the question, then
  **Cancel** (default) and the danger **Delete** (with trash icon), in that order everywhere
  (`PagesList` both row confirms, `SourcesModal`, `MediaModal`). It opens with the keyboard focus
  on **Cancel**. Guard: `test/editor-controls-63.test.mjs`.
- **Delete policy (#63):** by default a delete shows an **Undo toast** (sections and widgets
  already did; ListField items, redirects, backdrop images and menu links now do too). A confirm
  is only for a delete that can't be undone or affects other pages or URLs: pages (with the
  redirect choice) and shared items (Sources items, Media in use).

- **✓ Settled (#63): back arrow.** A **panel head** back arrow is `BackHead`'s: a default
  icon-only Button, its label only as `aria-label` / `title` (`BackHead`, `ViewTop`, `AnimEditor`,
  `AnimLibrary`). A **window head** (`ExplorerHead`) and a **popover** (`ColorElement`) keep the
  ghost arrow. Guard: `test/editor-controls-63.test.mjs`.
- **⚑ Variants: the gear.** Default in the `.back-head` (PageHead); ghost on Pages rows and in the
  section toolbar (twice: group and single).
- **✓ Settled (#63): close wording.** A labelled closing button says **Close** (Page settings,
  Publish after publishing, SaveFailed). The ghost × icon in window headers (`ExplorerHead`,
  `Toasts` "Dismiss") is the icon form of the same action.
- **✓ Settled (#63): duplicate icon.** `copy` everywhere (`PagesList`, `SectionToolbar`,
  `TemplateActions`). `fa-clone` in `PagesList` is not a Duplicate button: it marks an "item
  template" row.

---

## Headers, tabs and cards

- **Panel head** `BackHead` (`.back-head`, used by PageHead, AreaHead, ThemePanel): ← back, title
  (`--fs-base` 500, `--c-text-strong`) and its sub line, then `trailing` (the gear). Min height 32px.
- **Window head** `ExplorerHead` (`.explorer-head`, used by About, Sources, Widgets, Item, Preview,
  Media): optional ghost ←, `.modal__title` (display font) with crumbs and an icon, ghost ×.
- **Small window head** `Modal`'s `<h3 class="modal__title">`: `--f-display`, `--fs-3xl`, 400
  weight. It is also used by Publish, SaveFailed, UnsavedEdits and FirstRun, which write their
  own `<dialog>`.
- **Tabs** (`Tabs.svelte`): uppercase `--fs-sm` 600, 0.06em, quiet; the active tab has a 2px
  underline. Page tabs are Sections · Page motion · Style. The Header has Menu · Elements · Style,
  the widget popup Content · Layout, a section popup its own, and Media uses Tabs as a filter
  (All · R2 · Local, `role="group"`). Since #45 there is no page Settings tab and no template
  Widgets/Settings tabs.
- **Cards:** `Card.svelte`, `--c-card`, `--radius-lg`. The bar is uppercase `--fs-base` 500,
  0.1em, `--c-text-dim`. `Collapsible` adds a chevron caret at the bar's end (19 uses).
  `SectionCard` is built on Card; its widgets are 48px rows.
- **Section label in a pane:** `.pane__head` (uppercase `--fs-sm` 500, 0.1em, 32px).

**✓ Settled (#63): small uppercase headings.** Three mixins in `_mixins.scss`:

| Mixin | Size | Tracking | Weight | Used by |
| --- | --- | --- | --- | --- |
| `heading-caps` | `--fs-sm` | 0.1em | 500 | `.pane__head`, `Card` bar, `.section-toolbar__count`, `.section-toolbar__hint`, `.pages-list__head-title`, `.media-modal__detail-title`, `.sources-modal__item-title`, `.sources-modal__list-head`, `.seo__head` |
| `label-caps` | `--fs-xs` | 0.08em | — | `.page-head__label`, `.widget-source__title`, `.widget-source__and`, `.entrance-curtain-timeline__name`, `.anim-editor__src` |
| `micro-caps` | `--fs-2xs` | 0.08em | — | `.popover__head`, `.widget-toolbar__grp`, `.widget-toolbar__style--label`, `.widget-motion__props-head`, WidgetMotion `thead th` |

Tabs, segments and buttons keep their own uppercase with 0.06em. Not headings, left as they are:
the Position picker's control (0.04em), the hex input's uppercase, and small non-uppercase
letter-spacing (0.04em, 0.02em). Guard: `test/editor-controls-63.test.mjs`.

Before #63 there were 11+ combinations:

- `.pane__head`: `fs-sm`, 0.1em, 500
- `Card` bar: `fs-base`, 0.1em, 500
- `.pages-list__head-title`: inherit, 0.1em
- `.section-toolbar__count` / `.section-toolbar__hint`: `fs-sm`, 0.1em
- `.seo__head`: `fs-xs`, 0.08em, 400 (Search result, Social card, Advanced)
- `.page-head__label`, `.widget-source__title`: `fs-xs`, 0.08em
- `.popover__head`, `.widget-toolbar__grp`, `.widget-toolbar__style--label`, `.widget-motion__props-head`: `fs-2xs`, 0.08em
- `.media-modal__detail-title`, `.sources-modal__item-title`: `fs-base`, 0.1em, 500
- Tabs and segments: 0.06em
- `.entrance-curtain-timeline__name`: `fs-xs`, 0.06em

**⚑ Variants: a group heading inside a panel.** `Collapsible` card title (SEO), `.seo__head`
`<h4>` (Advanced), `.pane__head`, and `Card` without a caret.

---

## Lists and rows

| Row | Component | Height | Radius | Fill |
| --- | --- | --- | --- | --- |
| Page / template / synced row | `PageRow` (in `PagesList`) | min 48px | `lg` | `--c-page-card` |
| Click-to-open row (areas, Sources, Media, Theme, Custom code, item and preview pickers) | `ListItemRow` (`tone` area / modal) | min 48px | `lg` | `--c-page-card` (area tone) |
| Widget row in a section card | `WidgetRow` (`.widget-row__card`) | min 48px | `md` | `--c-widget-card` |
| Value list (links, menu, items) | `ListField` | — | `md` (item card, #63; was `xl`) | — |
| Image list | `ImageList` | — | — | — |

- Drag reorder: the grip (`fa-grip-vertical`) and the `drop-line` mixin (a 2px accent line in
  the gap). Alt+↑/↓ also moves a row.
- Row actions use the `row-actions` mixin (faint at rest, `--c-text` on hover, focus or select).
- Selected: Pages rows and cards use a white ring (70% card border, 40% on hover), and a
  dropdown row the solid `--c-dropdown-on`.

- **⚑ Variants: row components.** Five components draw a row (`PageRow`, `ListItemRow`,
  `WidgetRow`, `ListField`, `ImageList`). `test/button-unify.test.mjs` says WidgetRow is "out of
  scope", and building-blocks.md says ListField "can use the same chrome later".
- **⚑ Variants: row radius.** `lg` (page and list rows) vs `md` (widget rows).
- **⚑ Variants: colour well** (building-blocks, "In progress: two systems still"). `ColorSlot`
  (a 64px card) and `ColorElement`'s compact role swatches both open `ColorPicker`. See
  [building-blocks.md, In progress](building-blocks.md#in-progress-two-systems-still-do-not-add-a-new-copy).

---

## Dialogs, popups and popovers

**Modals** (the stack in `modals.svelte.js`, mounted once in `App.svelte`, Esc closes the top one):
`<dialog class="modal__box">`, `--c-card`, `--radius-2xl`, 24px padding, `::backdrop`
`--black-a82`, fade in `--dur-base`.

| Kind | Built with | Width | Users |
| --- | --- | --- | --- |
| Small form window | `Modal.svelte` (title, children, `actions`) | 400 (Add page, Make synced), 540 (Page settings) | AddPage, MakeSynced, PageSettings |
| Small window, own `<dialog>` | `modal__box` + `.modal__title` + `.modal__actions` by hand | 400 (FirstRun), 440 max (SaveFailed, UnsavedEdits), default 520 (Publish) | Publish, SaveFailed, UnsavedEdits, FirstRun |
| Explorer window | own `<dialog>` + `ExplorerHead` (+ `ExplorerSplit`) | 1100 Sources, 1040 Media, 1000 Widgets, 520 About, 480 Item, 420 Preview | About, Sources, Widgets, Item, Preview, Media |

**Settings over the preview:** `SettingsPopup.svelte` (380px, draggable header with icon, name,
Locate and ×; `tone` widget or section; a connector line to its card). Used by WidgetPopup,
SectionPopup, HeaderPart and CustomCodeSlots.

**Popovers:** `Popover.svelte` (anchored, has a tip by default, `tone="info"` for help notes,
default width 190). `Dropdown.svelte` is a Popover without a tip. `InfoHelp` opens one.

**Page and template settings (#45):** a dialog (`PageSettingsModal`, built on `Modal`).
- **Page:** Slug, then SEO (Title, Description, Social image, then the Search result and Social
  card previews), then Advanced (Hide from search, Canonical URL).
- **Template:** Name and Whole item clickable.
- **Opened from:** the gear on a Pages or Templates row, or the gear in the `.back-head`. Settings are
  not a tab.

- **⚑ Variants: how a window is built.** `Modal.svelte` (3) vs a hand-written
  `<dialog class="modal__box">` (10 files).
- **⚑ Variants: window width.** 400, 420, 440, 480, 520, 540, 1000, 1040 and 1100. Two width formulas:
  `min(Npx, calc(100vw - 32px))` and `min(Npx, 92vw)`.
- **⚑ Variants: window header.** A display-font `.modal__title` alone (Modal, Publish, SaveFailed,
  UnsavedEdits, FirstRun) vs `ExplorerHead` with crumbs and × (six windows). The small windows
  have no ×; they close by a footer button, Esc or an outside click.

---

## Hints, help, errors and empty states

- **`Hint.svelte`:** one size (`--fs-sm`). The default is muted text with no box and a bottom
  margin of 12px; `flush` sets the margin to 0. `tone="warn"` (`--c-notice`) and `tone="error"`
  (`--c-error`) are boxed with a triangle icon. It has 78 call sites; `flush` is used 29 times,
  `warn` 3 and `error` 4.
- **Field-level:** `help`, `tip`, and `ErrorRow` (see [Fields](#fields)).
- **Toasts** (`Toasts.svelte`): bottom-left cards (`--c-card`, `--radius-lg`), kinds `error`,
  `ok` and `info`, with a × Dismiss and an optional action. About 49 `toast()` calls, most from
  `main.js`.
- **Empty states** are a plain `Hint`: "No templates yet: a List’s Duplicate makes one.", "No
  items yet. Add one on the left.", "No images here yet: upload some, or drop them on this
  window.", "No editable content here.", "Nothing found.", and "None yet: a section’s ⋯ › Make
  synced makes one."

- **⚑ Variants: empty-state wording.** "No X yet: how to make one" (Templates, Media, Synced),
  "No items yet. Add one…" (period instead of a colon), "None yet: …", "Nothing found.", "No
  editable content here."
- **⚑ Variants: a Hint's spacing.** ✓ settled (#46): a Hint has no margin of its own (default
  flush); the container's gap spaces it. `flush` is still accepted from callers and changes
  nothing. Containers without a gap are part of the #46 "Later" margin sweep.
- **⚑ Variants: a failure message.** A toast (`kind: 'error'`, 11 in main.js), a modal
  (SaveFailedModal), an `ErrorRow` (fields), and a `Hint tone="error"`.

---

## States: busy, unsaved, disabled, selected

- **Busy (#33):** `BusyIndicator.svelte` (spinner only, no text; `size` `sm` (default) or `lg`;
  `overlay` covers its parent). It is shared with the preview iframe through `_busy.scss`. Used
  in ContentPanel, AnimationsPanel, Field (an image still being sized) and MediaModal tiles.
  Actions that would fail meanwhile are disabled.
- **Unsaved:** the 6px amber dot (`unsaved-dot` mixin, `--c-warning`), after a label or title,
  its room always kept. Used by Field labels, `sc`/`image` labels, `.pane__head`, Card titles,
  ListItemRow, PageRow, ColorSlot and MotionElements. The header status dot (`.app__pending-dot`)
  uses the same mixin: amber when there are unsaved or unpublished changes, green
  (`--c-success`) when everything is published, and hidden (room kept) while checking.
- **Disabled:** `--o-disabled` (0.35). Inherited or `view="inherit"`: the control at
  `--o-disabled`. Hidden or dimmed things (a hidden section, a fallback image): `--o-dim` (0.55).
  A disabled Slider or segment uses quiet colours, not opacity.
- **Selected:** a field uses the focus ring, not a fill. A segment, tab or dropdown row uses
  `--selected-bg/-fg`, a 2px underline, or `--c-dropdown-on`. Cards use the white ring.
- **Focus:** `--focus-ring` (inset 1px, `focus-ring` mixin) everywhere.

- **⚑ Variants: busy words.** The spinner (#33) sits next to text-only waits: "Loading content…",
  "Checking…" (header line), "Saving…" / "Publishing…" (Publish button), "Updating…" /
  "Restarting dev server…" (About), and "making sizes" (Media). #33 asked for one word, busy or
  pending; the code uses both (`busy` in components, `pending` for the publish state and uploads).

---

## Icons

- Font Awesome 6, `fa-solid` only (no regular or brands). On a Button, `icon="gear"` gets the
  `fa-` prefix added; raw markup writes `<i class="fa-solid fa-…" aria-hidden="true">`.
- An icon-only button needs `aria-label` (and usually `title`).
- Common: `plus` (add), `trash` (delete), `copy` (duplicate), `gear` (settings), `arrow-left`
  (back), `xmark` (close), `rotate-left` (reset, undo), `chevron-right` (caret, open row),
  `grip-vertical` (drag), `eye` / `eye-slash`, `lock`, `location-crosshairs` (locate), `ellipsis`
  (more), `circle-info` (i).
- Six components draw inline `<svg>`: Position, PopupConnector, SectionIcon, SiteSettingsPanel,
  EasePicker and WidgetLayout.

- **⚑ Variants: how an icon name is passed.** `Button icon="plus"` (no prefix) vs `ExplorerHead`
  and `WidgetsModal` `icon="fa-database"` / `icon="fa-plus"` (with the prefix).

---

## Words

- **Labels and headings:** sentence case in the markup ("Whole item clickable", "Total duration
  (s)"). Uppercase is applied by CSS (`text-transform`, 24 places) for buttons, tabs, card bars,
  pane heads, segments and small headings.
- **Names:** "Social image" and "Social card" (#45, never "Share"). The area is "Sources". "Page
  settings" and "Template settings" are the dialog titles: "Page settings · About".
- **Paths in text:** `›` between steps ("Site settings › SEO", "⋯ › Make synced").
- **Quotes and apostrophes:** curly `’` and `“…”` in newer strings (seo-fallback, Hints); straight
  `'` in many others ("Can't check for updates", "The site's 5 colors").
- **Ellipsis:** `…` (the single character) for progress and for "opens more" ("Make synced…",
  "Saving…").
- **Glossary** (Theme, Palette, Roles, Role colors, Synced section…): end of
  [building-blocks.md](building-blocks.md#glossary).

- **⚑ Variants: wording details.** Three small splits:
  - Apostrophes and quotes: `’` (about 20 in svelte) vs `'` (about 90 in visible text and tips).
  - "Empty means" wording: "Empty: the same number of rows as desktop.", "(empty: none)", "empty:
    off", and the placeholder "empty: none".
  - Spelling: "colour" in code comments and docs; "color" in the UI ("Smart colors", "Role
    colors").

---

## Motion

- Every transition uses a `--dur-*` token (guard `test/dur-tokens.test.mjs`). Opening and closing
  uses GSAP `grow` with `--dur-base` (Collapsible, ErrorRow, cards).
- Pane changes slide (`lib/slide.js`, `--dur-base`, with a `--dur-fast` crossfade at the end).
  Lists with details (Sources) slide the detail in below 640px (`ExplorerSplit`).
- `prefers-reduced-motion` is handled in ExplorerSplit, WidgetRow, `_busy.scss` and the `grow`
  helpers. Other transitions don't check it.

---

## Guards

Tests that hold these rules (most read the source; some mount the UI): building-blocks,
field-unify, switch-unify, segmented-unify, dropdown-unify, button-unify, hint-unify,
info-unify, error-row-unify, list-item-row-unify, settings-popup-unify, unify-surfaces,
selected-field, unsaved-dots, field-reset, dur-tokens, z-tokens, opacity-tokens, plus the three
Stylelint rules. The design-system draft lists what each holds.

### Draft gaps re-checked

Gaps listed in the `docs/design-system` draft (4 Dec) that **no longer hold on main**:

- Storage paths in the chrome: none left in `src/editor`.
- Raw mid opacities: none left (guard `opacity-tokens`).
- Extra Button looks (`toolbar`, `option`, `text`, `dashed`, `subtle`, `size="tiny"`, `file`):
  gone. There are five looks, pinned by `button-unify`.
- `lib/slide.js` raw 0.35s: now `--dur-base` / `--dur-fast`.
- Header status dot 8px and omitted: now the 6px `unsaved-dot`, hidden with its room kept.

Still true: some controls are not 32px (Switch 32×20, ColorElement steppers 20px, compact
Select 24px, label-row buttons 24px, ListField grip 24px, timeline track 28px, ease preview
36/52px, SectionToolbar 40px row, media-modal__foot and widgets-modal__foot 56px).

---

## Variant count

**22 places** still do one thing in more than one way (the ⚑ items above). #63 settled four:
back arrow (by place: panel head, window head, popover), close wording, duplicate icon, and small
uppercase headings (three mixins). #46 settled three: the label class, hand-made inputs, and Hint
spacing. Item 1 (named gap vs space token) is partly settled by #46: `--gap-label` and
`--gap-fields` stay as names, but are now aliases of `--space-*` tokens.

| # | Topic | Section |
| --- | --- | --- |
| 1 | Named gap vs space token (gap tokens are aliases since #46) | Tokens |
| 2 | Raw px sizes (32px, 48px) next to tokens | Tokens |
| 3 | Three text sizes for UI copy | Tokens |
| 4 | Gap vs margin for spacing (52 files with margins) | Layout |
| 5 | Pushing to the row end (auto margin vs spacer spans) | Layout |
| 6 | Class block names: abbreviations, words, `ed-` | Class names |
| 7 | One component defining several blocks / borrowing others | Class names |
| 8 | ~~Field label class `tf` / `sc` / `image`~~ ✓ settled (#46) | Fields |
| 9 | Explaining a field: help, tip, a Hint after it, placeholder | Fields |
| 10 | Placeholder wording | Fields |
| 11 | ~~Hand-made `tf__input` in modals~~ ✓ settled (#46) | Fields |
| 12 | ~~Back arrow: default, ghost, labelled~~ ✓ settled (#63) | Buttons |
| 13 | Gear: default vs ghost | Buttons |
| 14 | ~~Close: ×, Close, OK~~ ✓ settled (#63) | Buttons |
| 15 | ~~Duplicate icon: `copy` vs `fa-clone`~~ ✓ settled (#63) | Buttons |
| 16 | ~~Small uppercase headings (11+ size/spacing combos)~~ ✓ settled (#63) | Headers |
| 17 | Group heading inside a panel | Headers |
| 18 | Five row components | Lists |
| 19 | Row radius `lg` vs `md` | Lists |
| 20 | Colour well: `ColorSlot` 64px card vs `ColorElement` compact swatches | Lists |
| 21 | Window built with Modal vs own `<dialog>` | Dialogs |
| 22 | Nine window widths, two width formulas | Dialogs |
| 23 | Window header: title only vs ExplorerHead | Dialogs |
| 24 | Empty-state wording | Hints |
| 25 | ~~Hint spacing: margin vs flush~~ ✓ settled (#46) | Hints |
| 26 | Failure message: toast, modal, ErrorRow, Hint | Hints |
| 27 | Busy: spinner vs text, "busy" vs "pending" | States |
| 28 | Icon name with or without `fa-` | Icons |
| 29 | Apostrophes, "empty means" wording, colour/color | Words |
