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

## Purpose

The editor is a no-code website builder. The person using it never needs to know where content is
stored.

- No file-location pills, and no path such as `content/en/…` in the chrome.
- A value that comes from a source list shows that file's name as a small button (`Button`
  `variant="file"`: the name as written, e.g. `people.json`). The button opens that item in the
  Source Explorer (`openSources`).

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

Action buttons are `Button.svelte`. There are two looks:

- **The action button** is the footer's Edit / Done and Publish: `size="small"` (32px), filled,
  uppercase, `border-radius: var(--radius-md)` (8px). Comments and tokens still call this a
  "pill"; the radius is not `--radius-pill`. Default fill is `--field-bg`; **primary** (Publish)
  is `--c-text` with `--c-on-light` text; **danger** (Delete, Discard) is a solid `--c-danger`
  fill with `--c-on-danger` text. Inside panels and modals, use this same 32px size, not a larger
  one.
- **Icon-only** (close, undo, redo, replay) is a separate 32×32 look: `iconOnly`, no fill at rest,
  quiet color (`--text-quiet`), hover only brightens the icon. `square` keeps the action button's
  fill on a 32×32 square.

Hover only slightly brightens the fill (`--field-hover`, `--c-danger-hover`, `--c-text-strong` on
primary). Nothing moves: no `translateY`, no lift, no shadow that changes the box. Keyboard focus
keeps the inset `--focus-ring`. Disabled may use `opacity: var(--o-disabled)` (0.35).

## Surfaces

- Panels, pop-ups, popovers and modals are solid, never translucent, never blurred. A modal is
  `@include surface(var(--c-card), …)` on an opaque `--c-card`; the dimmer behind it is
  `::backdrop` with `--black-a82`.
- Every control sits on a surface (`surface()` in `_mixins.scss`). Selected state is
  `--selected-bg` / `--selected-fg` from that surface (a dropdown row uses the solid
  `--c-dropdown-on`). Do not invent a selected fill.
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
when `reset` is passed, its 16px is always reserved too.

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
- Panes slide, they do not fade. A list + detail explorer below 640px shows one pane at a time:
  the detail slides in from the right as a solid card (`--dur-base`, `--ease-out`), no fade and
  no opacity; the header travels with it. At 640px and above the panes stay side by side. This is
  the Sources phone layout. **Not enforced yet** on main (it is landing; Media does not use it).

## Wording

- Plain words. Field labels are sentence case ("Total duration (s)", "Show the CTA button").
  Chrome — tabs, action buttons, card titles, pane headings — is uppercase in CSS.
- A `data-anim` name is shown lowercase, exactly as in the DOM, never uppercased
  (`AnimEditor.svelte` `.scope__id`: `text-transform: none`).
- A hint explains the setting in a short sentence. It is not a `Label: value` pair. Under a
  field, use `Field`'s `help` or `tip`; elsewhere, `Hint.svelte`.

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
labels on colour mockups). `sandbox/MOCKUP-PROTOCOL.md` also still describes a section card's
changed mark as a 6px `#33ccff` dot; the real unsaved dot is `--c-warning`.

## How it's enforced

Existing guards (a cleanup ships one; a second copy of a pattern fails it):

| Test | What it holds |
| --- | --- |
| `test/building-blocks.test.mjs` | A component three or more editor files import is named in `docs/building-blocks.md`; a named component still exists |
| `test/field-unify.test.mjs` | Only `Field.svelte` makes `.tf` / `.tf__label` |
| `test/switch-unify.test.mjs` | The one Switch |
| `test/segmented-unify.test.mjs` | The one segmented control |
| `test/dropdown-unify.test.mjs` | The one Dropdown |
| `test/button-unify.test.mjs` | Action buttons are `Button.svelte`; a raw `<button>` is only inside an allowlisted control, with a reason |
| `test/hint-unify.test.mjs` | The one Hint; no `class="hint"` copies |
| `test/info-unify.test.mjs` | The one InfoHelp |
| `test/error-row-unify.test.mjs` | The one ErrorRow; no reserved `.error-slot` |
| `test/list-item-row-unify.test.mjs` | The one click-to-open row |
| `test/more-unify.test.mjs` | The section toolbar's ⋯ menu is one Popover |
| `test/motion-field-unify.test.mjs` | Motion controls are Fields |
| `test/settings-popup-unify.test.mjs` | The one settings window over the preview |
| `test/color-picker-popover-unify.test.mjs` | The one ColorPicker popover |
| `test/link-field.test.mjs` | Every link input is the one `LinkField` |
| `test/unify-surfaces.test.mjs` | The page, panel, cards, dialogs and popovers call `surface()` |
| `test/selected-field.test.mjs` | A selected field uses the focus ring, not an accent fill |
| `test/dur-tokens.test.mjs` | No raw duration in a transition or animation |
| `test/z-tokens.test.mjs` | Editor-wide stacking is the `--z-*` tokens |
| `test/ui-tokens.test.mjs` | The preview's injected CSS reads tokens from `_tokens.scss` |
| `test/item-tokens.test.mjs` | Item typography tokens |
| stylelint `local/no-raw-tokens`, `local/grid-4px`, `local/no-alpha-text-color` | Hex and px font sizes only in token files; 4px grid; no see-through text colors |

Rules with no guard yet (suggested only; this draft does not add tests):

- Control height is `--size-control` (except the 64px image / color card).
- Action buttons in panels and modals are `size="small"` (32px).
- A source file button uses `variant="file"` (the name as written).
- Hover never translates or lifts a control.
- Reserved room for the unsaved dot and the reset arrow.
- `prefers-reduced-motion` on every editor transition.
- Panes slide, they do not fade; explorers split at 640px.
- `data-anim` names stay lowercase on screen.
- Mockup frames are 400×844 and 1280×844 at DPR 2; colour mockups show hex codes.

## Open gaps

Code that contradicts a rule above, left as-is in this draft:

- **Default buttons are 40px, and modal footers use that size**, so they are taller than the 32px
  footer Publish control, the opposite of "smaller inside panels and modals".
  `Button.svelte` documents `size` default as 40px (comment at line 15; padding at lines 88–98).
  Call sites with no `size="small"` include `PublishModal.svelte:231` and `:235` (Cancel / Publish),
  `AddPageModal.svelte:256` (Cancel and the confirm), `SaveFailedModal.svelte:31`.
- **`Button.svelte` has more looks than the two agreed ones**: `toolbar`, `option`, `ghost`,
  `text`, `dashed`, `subtle`, `link`, plus `size="tiny"` (24px). Do not add another. The action
  radius is `--radius-md` (line 90), not `--radius-pill`, though comments still say "pill"
  (`editor.scss:419`, `_tokens.scss:164`).
- **A source-backed field's file button is not `variant="file"`**, so the name is uppercased like
  an action button: `Field.svelte:323–326` (`size="small"` only). The tooltip also includes a
  storage path (`content/{source}`). The Sources empty state and its (i) note still show
  `content/en/sources/<name>.json` (`SourcesModal.svelte`).
- **A delete confirm over a card or row is not a solid red text pill.** It is a 24px icon-only
  red trash, then Cancel, both with 8px corners: `editor.scss:418–438` (`.ask-btns`).
- **Some controls are not 32px.** A fill's opacity stepper is 20px (`ColorElement.svelte:333`,
  `:698`). `Button` default is 40px (above). A compact Select in a label row is 24px
  (`Select.svelte:288`).
- **A few places still set a raw `opacity`**, not `--o-disabled` or `--o-dim`:
  `WidgetRow.svelte:172` (0.4), `PagesList.svelte:804` (0.4) and `:844` (0.3),
  `Field.svelte:578` (0.7), `SegmentedControl.svelte:212` (0.8).
- **The header status dot is 8px, not `--size-unsaved`, and is omitted when the kind is `none`**
  (Checking…, Publish unavailable), so that row can shift: `App.svelte:204`, `:451–456`.
- **`sandbox/MOCKUP-PROTOCOL.md:223`** still says a changed section card uses a 6px `#33ccff`
  dot; the implementation is the yellow `--c-warning` unsaved dot.
