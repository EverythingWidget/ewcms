# Links

A link in the content says what it points at; its URL is made at build time
(`src/render/hrefs.js`, `hrefOf()`), so renaming or moving a page or changing an item's id
never breaks one:

- `{ "page": "pag-k3x9" }`: a page by its id (the `"id"` in its file).
- `{ "item": { "source": "people", "id": "noor-vermeer" } }`: an item's page.
- `{ "href": "https://…" }`: a full URL, `mailto:`, `#anchor`, or a path.

**A new tab** (`"newTab"`, `newTabAttrs()` in `src/render/hrefs.js`): left out, only an
external link (`http://` or `https://`) opens in a new tab, as always. `true` opens any link
in a new tab (`target="_blank" rel="noopener"`), `false` never, external too. Only a Button's
`config.link`, a menu item and the header's `cta` read it (and a site's own widget whose link
config entry has `newTab: true`, [widgets](widgets.md)); `ewcms check` refuses it on any other
link (a text link, a List item's link, a source's `link` property, a hero image):
`"newTab" works only on a Button's link, a menu item and the CTA`. The editor has no control
for it yet, and keeps it when the link is changed there.

```json
{ "page": "pag-k3x9", "newTab": true }
```

Widget settings (a button's `link`), hero images, the menus and a source's `link` property use
them; the editor picks them from one list (pages, items, the widget's item properties, External
URL). Redirects stay paths: they are for URLs from outside ([redirects](redirects.md)).
