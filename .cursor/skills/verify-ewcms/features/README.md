# ewcms editor verification map

The maintained list of editor features an agent can verify, one file each. Read this, then the feature file, then run its journey.

## Baseline preconditions

- Editor started by `scripts/launch.mjs` on the throwaway copy of `test/fixtures/site-b` (name "Eeliya Rasta", 9 pages, 35 images, 4 sources), `scripts/doctor.mjs` says `READY`.
- Desktop viewport 1440×900. Language `en` (`content/en/`).
- Each journey resets the copy's `content/` to the fixture first, so order does not matter.
- Never drive an editor this run did not start. Never press Publish.

## Driving conventions

- Prefer ARIA names and `aria-label`s, then `data-widget` ids in the preview, then CSS classes. No coordinates.
- After a click that loads a page in the preview, wait for the editor's ready flag again (`recheckReady` from `scripts/shot.mjs`).
- Save with Ctrl/⌘+S and wait for the Saved toast before you read the disk.
- The preview is a same-origin `iframe`; widgets in it are `[data-widget="wdg-…"]`.

## Proof and skip reporting

- Screenshot and ARIA snapshot at the action and after it, plus the content file before and after.
- Every journey reads the JSON from disk: `$VERIFY_RUN/site/content/…`.
- An entry point the journey does not script is listed as "not scripted". Do not call it verified through another path.
- A precondition missing from the seed is a FAIL with the reason in that feature's Gotchas.

## Feature entry contract

H1, one paragraph, then four H2s in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with drive.mjs`, `Gotchas`.

## Features

- [Edit text in place and save](./edit-text.md): double-click a text in the preview, type, Ctrl+S.
- [Add a page](./add-page.md): Pages area, Add page dialog, routes.json and a new page file.
- [Pick an image from Media](./pick-image.md): image popup, Media dialog, new `src` on disk.
- [Add a widget](./add-widget.md): widget picker dialog, new widget in the page file.

Not mapped yet: Header menu and Footer, Theme, Templates, Animations, Site settings, Sources, Media upload, page settings and slug, delete or duplicate a page, section ops, phone preview, undo/redo, Publish (pushes to GitHub: never drive it on a real remote).
