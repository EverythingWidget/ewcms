# Pick an image from Media

A user changes an Image widget's picture by choosing a file in the Media dialog. The preview shows the new picture at once; Save writes the file's new `src`.

## Sub-features

- `image-popup`: double-click an image in the preview opens its popup (`CONTENT`, `LAYOUT`) with the image field.
- `image-media-open`: the field's `Change Image` button opens the `Media` dialog with the current image marked "in use here".
- `image-pick`: a click on a tile applies that image and closes the dialog.
- `image-save`: Ctrl/⌘+S writes `src` to the page file.

## How to get to it (user POV)

- Open a page, double-click the image in the preview, then the button `Change Image: <name>` (or the small images button `Change Image in Media`). Scripted.
- Areas › Media opens the same dialog to browse, upload, edit alt text and credit, and see "Used in N places". Not scripted.
- `Upload` in the dialog (local or R2). Not scripted (R2 needs keys).

## Driving it with drive.mjs

Preconditions: `doctor.mjs` says `READY`; the About page's image `wdg-wrvr` has `src` `about/x100v.jpg`; Media holds 35 images.

- **Popup.** `bun .cursor/skills/verify-ewcms/scripts/drive.mjs pick-image` opens About, double-clicks `[data-widget="wdg-wrvr"]` in the iframe. The popup shows the thumbnail and `x100v.jpg` (`02-image-popup.png`).
- **Media.** Click `button[aria-label^="Change Image: "]`. `dialog[aria-label="Media"]` opens with tabs `ALL`, `R2`, `LOCAL`, `UPLOAD`, tiles, and a detail pane.
- **Pick.** Click the tile `button[aria-label="noor-vermeer/03.jpg"]`. The dialog closes, the preview image changes, the status line reads `Unsaved changes`.
- **Save and proof.** Control+S, wait for the toast. `after-en_pages_pag-lyos.json` has `"src": "people/noor-vermeer/03.jpg"` for `wdg-wrvr`; `before-…` has `about/x100v.jpg`.

## Gotchas

- Tiles are labelled without their first folder (`noor-vermeer/03.jpg`) but the stored key is `people/noor-vermeer/03.jpg`. Check the key on disk, not the label.
- Thumbnails in the dialog show broken-image icons: the run starts with `--no-images`, so no resized copies exist. The fixture photos are tiny placeholders anyway. The pick still works and the status line and JSON are the proof, not how the picture looks.
- When the dialog opens from an image field a tile click picks at once; `Use this image` in the detail pane is for the other path and is disabled for the image already in use.
- Alt text, credit and credit link edited in the detail pane belong to the media item (`images.json`), not the page file.
