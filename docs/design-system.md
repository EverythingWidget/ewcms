# Editor design system

The editor's design language: how it should look and feel. Every brief and every change starts
here.

This page states the principles. It does not list components or token values.

- For each UI job, the one component: [building-blocks.md](building-blocks.md)
- The editor's colors, sizes, radii, type and motion tokens: [`src/editor/styles/_tokens.scss`](../src/editor/styles/_tokens.scss) and the shared mixins in [`_mixins.scss`](../src/editor/styles/_mixins.scss)
- The site's colors (what Theme edits; the editor chrome does not use them): [COLORS.md](COLORS.md)
- Mockups: [sandbox/MOCKUP-PROTOCOL.md](../sandbox/MOCKUP-PROTOCOL.md) and [sandbox/README.md](../sandbox/README.md)

A rule marked **not enforced yet** is agreed language that is not in the code, or has no guard
test. Open gaps (code that contradicts a rule) are at the end; this draft does not fix them.

Where this page and [building-blocks.md](building-blocks.md) disagree, this page is the *should*,
building-blocks is the *as built* (see Buttons).

## Purpose

The editor is a no-code website builder. The person using it never needs to know where content is
stored.

- No storage paths in the chrome: no `content/…` or `media/…` in labels, titles, hints, or toasts.
- A value that comes from a source list shows that file's name as a small button (`Button`
  `variant="file"`: the name as written, e.g. `people.json`). The button opens that item in
  **Sources** (`openSources`; the area label in `areas.js`).

## Principles

- **One component per job.** Before writing markup, look at [building-blocks.md](building-blocks.md).
  A second copy of a pattern means extracting it into the component first, in the same change.
- **Nothing moves.** Sudden jumps are bad. A hint, a marker or a dot that appears or changes must
  not push anything else. Reserve its room (hidden while off), or open and close with a short,
  smooth animation. A reserved 1px border that stays transparent is the same idea: the box does
  not shift.
- **Calm and dark, quiet chrome.** The editor is a dark tool (`--c-bg`, `--c-surface`, `--c-card`).
  Parts are told apart by shade, not by lines (`--c-line` is transparent). The site's theme can
  change; the editor's look stays.

## Controls

- Inputs, selects, textareas and in-field buttons are `--size-control` (32px) tall. `.tf__input`
  reaches that with `padding: var(--space-2)` and a 16px line. Use the token, not a raw `32px`.
- The one exception: an image field is a 64px card (`.image` / `.image__thumb` in `Field.svelte`).
  A palette slot (`ColorSlot`) is the same 64px card. There is no `.tf__photo` class.
- Photos are never typed paths. `Field` `type="image"` has no text input; the thumbnail or Change
  opens the Media window (`MediaModal.svelte`), which stores the image picked or uploaded there.

## Buttons

Action buttons are `Button.svelte`.

### Should

Two looks:

- **The action button** is the default size (32px, `--size-control`), filled, uppercase,
  `border-radius: var(--radius-md)` (8px). Default fill is `--field-bg`; **primary** (Publish) is
  `--c-text` with `--c-on-light` text; **danger** (Delete, Discard) is a solid `--c-danger` fill
  with `--c-on-danger` text. The panel header's Edit / Done and Publish (`.ed-head` in
  `App.svelte:190–226`) already use this 32px size. Inside panels and modals, use the same 32px
  size, not a larger one.
- **Icon-only** (close, undo, redo, replay) is a separate 32×32 look: `iconOnly`, no fill at rest,
  quiet color (`--text-quiet`), hover only brightens the icon. `square` keeps the action button's
  fill on a 32×32 square.

`--radius-pill` (999px) is a real capsule (Switch, Slider, tags, the scrollbar). Do not call an
editor action button a pill. Changing Edit / Done / Publish to a capsule would be a visible
chrome change: it needs Eeliya's OK and a kit mockup first.

Hover only slightly brightens the fill (`--field-hover`, `--c-danger-hover`, `--c-text-strong` on
primary). Nothing moves: no `translateY`, no lift, no shadow that changes the box. Keyboard focus
keeps the inset `--focus-ring`. Disabled may use `opacity: var(--o-disabled)` (0.35).

The panel footer (`.ed-foot`, `App.svelte:242–272`) is Desktop / Phone and undo / redo, not Edit /
Done / Publish.

### As built

`Button` default size is 32px (`--size-control`; comment at line 15; `height` at line 88).
`size="small"` is gone. It also has `toolbar`, `option`, `ghost`, `text`, `dashed` (40px,
line 392), `subtle`, `link`, `size="tiny"` (24px, line 383), and `file` (24px, line 170, the
name as written). A card or row delete confirm is the shared danger Button with the text
Delete, then a normal Cancel (`PagesList.svelte`; the kit's `Ask.svelte`).
[building-blocks.md](building-blocks.md) line 33 describes this as-built Button. This page
states what should be; the two-look rule and the extra looks still disagree until that rule is
agreed. `test/button-unify.test.mjs:70` pins those eight extra looks and size tiny (that test
would have to change if the two-look rule is agreed); `:81` requires the default height token
and forbids `size="small"`; `:107` requires `variant="file"` on a source-backed field; `:112`
requires a labelled danger Delete and forbids a second copy of the old `.ask-btns` button styles.

## Surfaces

- Panels, pop-ups, popovers and modals are solid, never translucent, never blurred. A modal is
  `@include surface(var(--c-card), …)` on an opaque `--c-card`; the dimmer behind it is
  `::backdrop` with `--black-a82`.
- Every control sits on a surface (`surface()` in `_mixins.scss`). Selected state is
  `--selected-bg` / `--selected-fg` from that surface (a dropdown row uses the solid
  `--c-dropdown-on`). Do not invent a selected fill. `Popover.svelte:179` and `:196` do call
  `surface()`; the unify-surfaces test does not check popovers (see How it's enforced).
- Avoid a real CSS `opacity` except `--o-disabled` (inert or disabled) and `--o-dim` (hidden or
  inactive, still readable). Mix or pre-composite tints in the tokens (`--white-a*`, `--c-text-muted`)
  instead of painting see-through text.
- Use existing editor tokens only. Raw hex and px font sizes belong in `_tokens.scss`
  (stylelint `local/no-raw-tokens`). The editor does not read the site's theme tokens.

## State markers

Unsaved changes are the yellow 6px dot: mixin `unsaved-dot` (`_mixins.scss`), size
`--size-unsaved`, color `--c-warning` (the same amber as the header's "Unsaved changes" line).

It sits after a field's label and its (i), after a card's or pane's title, after a `ListItemRow`
name (or, with a grip, in the left padding). Its room is always kept (`visibility: hidden` while
saved), so nothing jumps. A value of its own, not the default, is the reset arrow, never a dot;
when `reset` is passed, its 16px is always reserved too. Source-grep guards already assert that
reserved room (`test/unsaved-dots.test.mjs`, `test/field-reset.test.mjs`).

The header status dot (`.ed-pending__dot`) is a separate 8px mark on the "Unsaved changes" /
"to publish" line, also `--c-warning` when something is pending.

A validation error is an `ErrorRow`: it opens from height 0 with `grow` and `--dur-base`, and
takes no room when empty.

## Motion

- Short and smooth, from the `--dur-*` tokens: `--dur-fast` (0.2s) for hovers, focus and caret
  turns; `--dur-base` (0.3s) for open/close and slides; `--dur-slow` (0.5s) for the preview
  resize. Easing is `--ease-out`. A new transition uses a token, not a raw time.
- Respect `prefers-reduced-motion`: no animation, the end state is just there. Collapsible,
  ErrorRow and card `grow` already do this. **Not enforced yet** for every transition, and there
  is no guard that requires it.
- Panes slide, they do not fade. **Intended:** a list + detail explorer below 640px
  (`EXPLORER_SPLIT` in `src/editor/lib/explorer-split.js`) shows one pane at a time: the detail
  slides in from the right as a solid card (`--dur-base`, `--ease-out`), no fade and no opacity;
  the header travels with it. At 640px and above the panes stay side by side. **As built on
  main:** Sources already uses this (`ExplorerSplit.svelte`, `test/explorer-split.test.mjs`).
  Media is still two columns (`MediaModal.svelte:571`).

## Wording

- Plain words. Field labels are sentence case ("Total duration (s)", "Show the CTA button").
  Chrome — tabs, action buttons, card titles, pane headings — is uppercase in CSS.
- A `data-anim` name is shown lowercase, exactly as in the DOM, never uppercased
  (`AnimEditor.svelte` `.scope__id`: `text-transform: none`).
- A hint explains the setting in a short sentence. It is not a `Label: value` pair. Under a
  field, use `Field`'s `help` or `tip`; elsewhere, `Hint.svelte`.
- The area and its window are **Sources**, not "the Source Explorer" (`areas.js:58`;
  `SourcesModal` `aria-label` and title).

## Layout

- In the Content (Sections) tab, Arrange is always on: there is no Arrange toggle. While
  `ui.mode` is `edit`, `previewClicks()` is `'arrange'` (pick and move widgets, double-click to
  type). In browse, clicks behave as a visitor's.
- Text is edited from its field in the panel, or by a double-click on it in the preview
  (`preview-edit.js`).
- Below 900px the editor already stacks: the preview on top, the panel in the lower half
  (`App.svelte`). List + detail explorers go one pane at a time below 640px, as above.

## Mockups and review

Mockups use the sandbox kit and [MOCKUP-PROTOCOL.md](../sandbox/MOCKUP-PROTOCOL.md) only, built
from the editor's real components and tokens. Hand-made mockups are not accepted. `"mup"` means
mockup only; nothing is built in `src/` until a variant is approved.

- A phone or panel frame is **400×844** at DPR 2: the side panel is `--panel-w` (400px), and the
  kit's `Panel` defaults to 844px tall.
- A comparison sheet is **1280×844** at DPR 2, with every relevant state in one image.
- A colour mockup shows the hex codes on the swatches.

The screenshot script (`npm run mock`) captures at `deviceScaleFactor: 2` and grows its viewport
to fit; it does not itself pin 400×844 or 1280×844. Those frame sizes are a review convention.
**Not enforced yet** (no check in the script or the protocol for the 1280×844 sheet, or for hex
labels on colour mockups). `sandbox/MOCKUP-PROTOCOL.md:223` also still describes a section card's
changed mark as a 6px `#33ccff` dot; the real unsaved dot is `--c-warning`.

The protocol's section-card recipe (`:224–227`) documents today's card or row delete confirm:
Delete (the shared danger Button, text “Delete”, 32px) then Cancel (a normal Button). That
matches `PagesList.svelte` and the kit's `Ask.svelte`. `test/button-unify.test.mjs:112` stops a
copy of the old hand-written `.ask-btns` button styles.

## How it's enforced

Most of the tests below are **source greps**: they fail if a second copy of a pattern, a raw
token, or a reserved-room rule is missing from the source. That is a fair net against a
duplicate. It is not a check of what the person using the editor sees or can do. A few tests
**mount the UI** and assert what is on screen.

Existing guards (a cleanup ships one; a second copy of a pattern fails it):

| Test | Kind | What it holds |
| --- | --- | --- |
| `test/building-blocks.test.mjs` | source grep | A component three or more editor files import is named in `docs/building-blocks.md`; a named component still exists |
| `test/field-unify.test.mjs` | source grep | Only `Field.svelte` makes `.tf` / `.tf__label` |
| `test/switch-unify.test.mjs` | source grep | The one Switch |
| `test/segmented-unify.test.mjs` | source grep | The one segmented control |
| `test/dropdown-unify.test.mjs` | source grep | The one Dropdown |
| `test/button-unify.test.mjs` | source grep | Action buttons are `Button.svelte`; a raw `<button>` is only inside an allowlisted control, with a reason. Line 70 pins the eight extra looks (`toolbar`, `option`, `ghost`, `text`, `dashed`, `subtle`, `link`) and size tiny. Line 81 requires default height `--size-control` and forbids `size="small"`. Line 107 requires `variant="file"` on a source-backed field. Line 112 requires a labelled danger Delete and forbids a copy of the old `.ask-btns` button styles |
| `test/hint-unify.test.mjs` | source grep | The one Hint; no `class="hint"` copies. (`test/hint.test.mjs` mounts the component) |
| `test/info-unify.test.mjs` | source grep | The one InfoHelp |
| `test/error-row-unify.test.mjs` | source grep | The one ErrorRow; no reserved `.error-slot`. (`test/error-row.test.mjs` mounts the component) |
| `test/list-item-row-unify.test.mjs` | source grep | The one click-to-open row |
| `test/more-unify.test.mjs` | source grep | The section toolbar's ⋯ menu is one Popover |
| `test/motion-field-unify.test.mjs` | source grep | Motion controls are Fields |
| `test/settings-popup-unify.test.mjs` | source grep | The one settings window over the preview |
| `test/color-picker-popover-unify.test.mjs` | source grep | The one ColorPicker popover |
| `test/link-field.test.mjs` | mounted UI | Every link input is the one `LinkField`; also mounts it and checks what a pick or a typed address stores |
| `test/unify-surfaces.test.mjs` | source grep | The page, panel, cards and dialogs call `surface()`. It does not check popovers, though `Popover.svelte:179` and `:196` do call `surface()` |
| `test/selected-field.test.mjs` | source grep | A selected field uses the focus ring, not an accent fill |
| `test/unsaved-dots.test.mjs` | source grep | The unsaved dot's reserved room (hidden while saved, after the label or title) |
| `test/field-reset.test.mjs` | source grep | When `reset` is passed, its 16px is always reserved (hidden when off) |
| `test/dur-tokens.test.mjs` | source grep | No raw duration in a transition or animation in `src/editor` **svelte/scss only** (it does not read `.js`, so `lib/slide.js` is invisible to it) |
| `test/z-tokens.test.mjs` | source grep | Editor-wide stacking is the `--z-*` tokens |
| `test/ui-tokens.test.mjs` | source grep | The preview's injected CSS reads tokens from `_tokens.scss` |
| stylelint `local/no-raw-tokens`, `local/grid-4px`, `local/no-alpha-text-color` | lint | Hex and px font sizes only in token files; 4px grid; no see-through text colors |

`test/item-tokens.test.mjs` is not a guard for this language: it tests the site's list-item theme
tokens (`--item-radius`, pad, gap, image-ratio, and so on) in `default-site/theme`.

Rules with no guard yet (suggested only; this draft does not add tests):

- Control height is `--size-control` (except the 64px image / color card).
- Action buttons use the default 32px (`--size-control`); there is no `size="small"` (guarded in `test/button-unify.test.mjs:81`).
- A source file button uses `variant="file"` (the name as written; guarded at `:107`).
- Hover never translates or lifts a control.
- `prefers-reduced-motion` on every editor transition.
- Panes slide with `--dur-base` and `--ease-out`, they do not fade; every list + detail explorer
  splits at 640px (Sources on main already has `test/explorer-split.test.mjs`; Media does not).
- `data-anim` names stay lowercase on screen (already implemented in `AnimEditor`; no guard).
- Mockup frames are 400×844 and 1280×844 at DPR 2; colour mockups show hex codes.
- No `content/` or `media/` in user-visible editor strings (labels, `title`, hints, toasts). One
  later guard that fails on those strings; comments and code identifiers would not count.

## Open gaps

Code that contradicts a rule above, left as-is in this draft. Line numbers are against
`origin/main`.

- **Storage paths still show in the chrome** (labels, titles, hints, toasts), not only on a
  source field. A later guard should fail if `content/` or `media/` appears in those strings
  (not in comments). Today:
  - `Field.svelte:324` — tooltip `content/{source}`.
  - `SourcesModal.svelte:247` and `:271` — the (i) note and the empty state show
    `content/en/sources/<name>.json`.
  - `PagesList.svelte:87` and `:426` — a template row's visible `.prow__path` is
    `content/templates/${id}.json`; `:406` — a page-row tooltip starts with `content/${pageFile(r.id)}`.
  - `SaveFailedModal.svelte:27`, `UnsavedEditsModal.svelte:30`, `Toasts.svelte:28` —
    `content/{f}` in the message.
  - `FirstRunModal.svelte:67` — Start button title "Write them to content/site.json".
  - `TemplateActions.svelte:68` (toast) and `:83` (button title); `TemplatePanel.svelte:157`
    (hint); `src/editor/main.js:296` (toast) — `content/templates/…`.
  - `MediaModal.svelte`: hints `:54`, `:56`, `:57` and `:545` ("in media/"); Upload tooltip
    `:381`; setup copy `:400`; toast `:212` (`media/`); detail hint `:467` shows the storage
    `{key}`; delete confirm `:524` ("from media/"); missing-image hint `:537`.
    `media.svelte.js:62` (`imageLine`) can show "not in media/ or R2" on the image field and in
    Media.
  - `SiteSettingsPanel.svelte:147–149` — the Images hint says "Images in media/ keep working".
- **`Button.svelte` has more looks than the two agreed ones**, and
  `test/button-unify.test.mjs:70` pins them: `toolbar`, `option`, `ghost`, `text`, `dashed`,
  `subtle`, `link`, plus `size="tiny"` (24px). Do not add another until a mix/remove is agreed.
  The action radius is `--radius-md` (`Button.svelte:91`), not `--radius-pill`. A leftover
  comment still says "pill" (`_tokens.scss:164`).
- **Some controls are not 32px.** A fill's opacity stepper is 20px (`ColorElement.svelte:333`,
  `:698`). A compact Select in a label row is 24px (`Select.svelte:288`). Intended variant
  heights, not the default: `file` is 24px (`Button.svelte:170`), `size="tiny"` is 24px
  (`:383`), `dashed` (Add section) is 40px (`:392`).
- **A few places still set a raw mid-range `opacity`**, not `--o-disabled` or `--o-dim`:
  `WidgetRow.svelte:172` (0.4), `PagesList.svelte:804` (0.4) and `:844` (0.3),
  `Field.svelte:578` (0.7), `SegmentedControl.svelte:212` (0.8), `ColorElement.svelte:609`
  (0.7 on `.cchip__line`), `SectionIcon.svelte:42` (0.55, which should be `--o-dim`). Opacity
  0 or 1 used only as an animation start or end is a greyer area.
- **The header status dot is 8px, not `--size-unsaved`, and is omitted when the kind is `none`**
  (Checking…, Publish unavailable), so that row can shift: `App.svelte:204`, `:451–456`.
- **The pages / theme / content slide already breaks the pane-motion rule.** `lib/slide.js:20`
  uses a raw 0.35s and `power2.out` (`SLIDE`); `:21` and `:107` use a 0.08s opacity fade
  (`FADE`). `test/dur-tokens.test.mjs` only greps svelte/scss, so this JS duration is invisible
  to it.
- **`sandbox/MOCKUP-PROTOCOL.md:223`** still says a changed section card uses a 6px `#33ccff`
  dot; the implementation is the yellow `--c-warning` unsaved dot.
