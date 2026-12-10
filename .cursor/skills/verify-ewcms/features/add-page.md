# Add a page

A user adds a page from the Pages area with a title (the slug follows from it). The page is written to disk at once, without pressing Save.

## Sub-features

- `page-add-open`: the `Add page` dialog opens with Title, Slug and `In the menu`.
- `page-add-create`: `Add` writes `routes.json` and a new `pag-….json`, and the list shows the row.

## How to get to it (user POV)

- Areas › Pages › the `+` button in the Pages head (aria-label `Add page`). Scripted.
- A slug with a `[param]` (for example `people/[person]`) makes a page per item of a Source. Not scripted.

## Driving it with drive.mjs

Preconditions: `doctor.mjs` says `READY`; no route `/verify-page/` in `content/routes.json`.

- **Open.** `bun .cursor/skills/verify-ewcms/scripts/drive.mjs add-page` opens `Pages`, clicks `Add page`. A dialog `Add page` shows `Title`, `Slug`, `In the menu`, and a disabled `Add`.
- **Fill and add.** Fill the first textbox with `Verify page`; the Slug fills itself with `verify-page`. Click `Add` (exact name). The dialog closes.
- **Proof.** `after-routes.json` has `"/verify-page/": "pag-…"` and `en/pages/pag-….json` exists in the run's `content/`. The list shows a row `Verify page /verify-page/` (`04-page-added.png`). `before-routes.json` lacks the route.

## Gotchas

- Writes to disk immediately (`POST /__editor/pages`); there is no Save step and no "Unsaved changes".
- The dialog's inputs have no accessible name; use `getByRole('textbox').first()` for Title. The Slug input id is generated (`c4-slug`), do not select by it.
- The new page file id is random, so read it from `routes.json`.
- Home and 404 keep their slugs and cannot be deleted; not relevant here.
