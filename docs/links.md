# Links

A link in the content says what it points at; its URL is made at build time
(`src/render/hrefs.js`, `hrefOf()`), so renaming or moving a page or changing an item's id
never breaks one:

- `{ "page": "pag-k3x9" }`: a page by its id (the `"id"` in its file).
- `{ "item": { "source": "people", "id": "noor-vermeer" } }`: an item's page.
- `{ "href": "https://…" }`: a full URL, `mailto:`, `#anchor`, or a path.

Widget settings (a button's `link`), hero images, the menus and a source's `link` property use
them; the editor picks them from one list (pages, items, the widget's item properties, External
URL). Redirects stay paths: they are for URLs from outside ([redirects](redirects.md)).
