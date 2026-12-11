# Add a widget

A user adds a widget to a section from the picker dialog. It appears in the panel list and the preview, and Save writes it into the page file.

## Sub-features

- `widget-picker`: `Add widget to this section` opens the picker (Text, Image, Map, Video, Embed, Button, Contact form, Hero, List, Quote).
- `widget-add`: a tile adds that widget after the picked one.
- `widget-save`: Ctrl/⌘+S writes the new widget to the page file.

## How to get to it (user POV)

- Open a page, pick a widget (its row in the panel), then the `+` in the panel's widget bar (aria-label `Add widget to this section`). Scripted.
- `Add widget` at the end of a section's list; `Add section` for a whole section. Not scripted.

## Driving it with drive.mjs

Preconditions: `doctor.mjs` says `READY`; the About page has no `map` widget.

- **Pick a widget.** `bun .cursor/skills/verify-ewcms/scripts/drive.mjs add-widget` opens About, clicks the panel row `Quote` (`button.widget-row__open`). The `Add widget to this section` button appears.
- **Open the picker.** Click it. `dialog[aria-label^="Add widget"]` lists the tiles (`.widgets-dialog__tile`).
- **Add.** Click the `Map` tile. The dialog closes; the status line reads `Unsaved changes`.
- **Save and proof.** Control+S, wait for the toast. `after-en_pages_pag-lyos.json` has one more widget than `before-…` (10 → 11 across all sections), the last one with `"type": "map"`.

## Gotchas

- `Add widget to this section` exists only while a widget is picked. Without it the click times out.
- The Quote row is in section 2, so the new widget goes there. Count widgets over all sections, not `sections[0]`.
- The tile list comes from the registered widget types; a site's own widget (the fixture has `quote`) shows up too.
- The Map widget starts empty, so the preview may show a placeholder; the JSON is the proof.
