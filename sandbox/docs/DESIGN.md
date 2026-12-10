# Mock design rules and the current section card

How the real editor looks today (tokens, fields, buttons, dialogs, wording): [editor-style-guide.md](../../docs/editor-style-guide.md). This page only adds the mockup rules.

Read only when a mock restyles something: the rules every mock follows, and how the section card was decided and built.

## Design rules

- Real editor styles and icons only (they load inside a mock): tokens like `var(--space-2)`,
  `var(--c-card)`, `var(--c-accent)`, Font Awesome `fa-solid fa-…`, the real `Button`. No new look.
- Controls 32px (the default Button is `--size-control`), everything on a 4px grid (`--space-1` = 4px).
- At most 5 classes per element, so the markup never looks like Tailwind (no long utility-class chains; style in SCSS instead); accent **#33ccff** (`--c-accent`).
- Repeated declaration groups are SCSS mixins, not classes (`src/editor/styles/_mixins.scss`:
  `row`, `stack`, `muted`, `ellipsis`, `focus-ring`; `@use '../styles/mixins' as *;` in a
  `<style lang="scss">`). Only those five: don't add more for a mock.
- **A popup anchored to a button or field** is the real `Popover`, shown open with the kit's `OpenPopup` (protocol recipe). With a tip it sits under the trigger's one icon, which can start it inside a wide button: `wholeTrigger` starts it below the whole trigger, arrow centred.
- **No layout shifts, ever**: hints, markers, dots, red borders and confirms must not push or
  resize anything (overlay them, reserve their space, or use a border that already exists).
- Each mock compares **2+ variants side by side**; the current version is labelled **"(current)"**.
- Name: `<area>-<topic>.svelte` (e.g. `section-cards-noline`); first line a one-line
  `<!-- mock: what it compares -->` comment.
- Show realistic cases: unnamed, short and very long names, changed, empty (the sample pages have them).

## The current section card (decided, built)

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

![Section card states](section-card-states.png)
![Delete confirm](section-card-delete.png)
