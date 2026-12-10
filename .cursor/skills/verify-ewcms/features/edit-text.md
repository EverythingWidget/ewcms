# Edit text in place and save

A user double-clicks a text in the page preview, types, and saves. The change shows in the preview, the status line says "Unsaved changes", and Save writes the page's JSON file.

## Sub-features

- `text-open`: a page opens in the editor from the Pages area.
- `text-type`: typing in the preview text marks the page unsaved.
- `text-save`: Ctrl/⌘+S writes `content/en/pages/<id>.json` and shows the Saved toast.

## How to get to it (user POV)

- Areas › Pages › double-click a page row (or select it and press Enter), then double-click a text in the preview. Scripted.
- Pick a widget (preview click, or its row in the panel), then the `Edit text` button in the floating toolbar, or just start typing / press Enter. Not scripted.
- Save through the `Done` button (saves, back to the list). Not scripted.

## Driving it with drive.mjs

Preconditions: `doctor.mjs` says `READY`; the About page (`/about/`, file `en/pages/pag-lyos.json`) has the statement text `wdg-ab0h` ending "…forget the camera.".

- **Open the page.** `bun .cursor/skills/verify-ewcms/scripts/drive.mjs edit-text` clicks area `Pages`, double-clicks `About /about/`. The panel head shows `About` and the tabs `SECTIONS`, `PAGE MOTION`, `STYLE`.
- **Type.** Double-click `[data-widget="wdg-ab0h"]` in the iframe, `Control+End`, type ` VERIFY-ED`. The text shows it; the status line reads `Unsaved changes`.
- **Save.** Press Control+S. The toast "Saved About (draft, not published)" appears.
- **Proof.** `after-en_pages_pag-lyos.json` has `…forget the camera. VERIFY-ED` in widget `wdg-ab0h`; `dev-server-saves.log` has `editor saved content/en/pages/pag-lyos.json`. Screenshots: `03-typed-unsaved.png` and `04-saved.png` in the evidence folder.

## Gotchas

- The page must be opened in the panel first. Typing while the editor shows the area list just scrolls the preview.
- The toast text has line breaks inside; match `/Saved\s+\S+/`.
- Typing is committed after a short pause or on save; Save waits for it, so no sleep is needed.
- `Publish unavailable` in the status line is normal on the copy (not a git repo).
