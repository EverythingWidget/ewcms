# Content and schemas

## Content files

Content is split by kind, so a file name never means two things:

| File                                 | What                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `content/site.json`                  | name, SEO defaults ([SEO](seo.md)), `customCode` ([custom code](custom-code.md)), `cookieBanner` ([cookie banner](embeds-and-cookie-banner.md)), `forms` ([contact form](contact-form.md)), socials, email, `jobTitle` / `country` (structured data on home) |
| `content/header.json`                | the menus: the header, its dropdowns, the phone menu ([menu](menu-and-footer.md))         |
| `content/footer.json`                | the footer: `{ version, sections }`, sections and widgets like a page's                    |
| `content/theme.json`                 | the theme's values: `color`, `typography`, `layout`, `palette`, `roleColors` ([theme](theme.md)) |
| `content/animations.json`            | every animation ([animations](animations.md))                                             |
| `content/images.json`                | the image library: every image's `alt`, `credit` (`{ name, url?, source?, license? }`) and optional `focal` (`{ x, y }`, 0–100), keyed by `media/` path or R2 key, and the sizes of R2 uploads; written by the editor's Media window |
| `content/routes.json`                | every address: `{ version, routes: { "/path/": page id }, redirects }` ([pages](pages-and-urls.md), [redirects](redirects.md)) |
| `content/templates/tpl-<id>.json`    | item templates of the List, site-wide ([list widget](list-widget.md))                     |
| `content/en/pages/pag-<id>.json`     | one page each, named by its id: `sections` of widgets, `meta`, curtain text ([pages](pages-and-urls.md)) |
| `content/en/sources/<id>.json`       | a source: `{ version, items: [...] }`                                                     |
| `content/en/synced/sy-<id>.json`     | a synced section ([synced sections](synced-sections.md))                                  |
| `content/en/strings.json`            | UI text of the templates: the menu button labels (`header.menu`, `header.close`)          |

## Content shape

Every content file is a JSON object whose first key is `"version": 1` (`VERSION` in
`src/render/files.js`; the build and Save refuse anything else). A file whose data is a list or
a map keeps it under one key next to it: a source's `"items"`, routes.json's `"routes"` and `"redirects"`,
images.json's `"images"`.

**No defaults, no comments.** A value equal to its default is left out
(`src/render/defaults.js`): a section's `enabled: true`, `width: "contained"`, `height: "auto"`;
a widget's `size: "auto"` and `config.enabled: true`. Validation reports a stored default, and
the editor's save strips them. Keys starting with `_` (comments) are refused anywhere in
content. The animation library is the exception: each animation carries every value it uses.

## Ids

Every stored id has a three-letter prefix: sections `sec-`, widgets `wdg-`, item templates
`tpl-`, source items `itm-`, pages `pag-`, synced sections `sy-`. An id is given once and kept
when it moves or changes (`src/render/layout/ids.js`). Widgets and links point at items by
their `itm-` id; an item's `slug` is only its URL and can change. The editor finds sections and
widgets in the preview by `data-sec` and `data-widget` (dev only). `dd-`, `rc-` and `x-` aren't
stored ids.

## Sources and schemas

A source is `content/en/sources/<id>.json`:

```json
{
  "version": 1,
  "items": [
    { "id": "itm-k3x9", "slug": "noor", "name": "Noor", "role": "Model" },
    { "id": "itm-7m2q", "slug": "sam", "name": "Sam" }
  ]
}
```

A source can have a schema next to it, `<id>.schema.json`: what an item has, in a small format
of its own (not JSON Schema), shaped like the widget registry's settings
(`src/render/schemas.js`):

```json
{
  "label": "People",
  "title": "name",
  "slug": "slug",
  "properties": [
    { "key": "slug", "label": "Slug", "type": "text", "required": true, "help": "The page URL" },
    { "key": "role", "label": "Role", "type": "text", "width": "half", "list": true },
    { "key": "images", "label": "Images", "type": "images" }
  ]
}
```

- `title`: the property that names an item (editor lists, page titles). `slug`: its URL slug
  (empty: the title, slugified).
- `type`: `text`, `multiline`, `number`, `image` (a `media/` path or R2 key), `images`, `link`
  (a link object: `{ "href": "/path/" }`, `{ "page" }` or `{ "item" }`; `""` for none),
  `choice` (`options: ["a", "b"]`), `boolean`, `date` (`YYYY-MM-DD`). The same names as a
  widget's setting types (`src/render/property-types.js`).
- `width: "half"`: two half properties share a row in the editor. `required`, `help` (a hint
  under the field), `list` (shown under the name in Sources' item list).
- Keys a schema doesn't name are kept as they are, not edited or checked.

**Checks.** Save and the build check every source against its schema: required values, types,
choice options, links, dates, valid unique slugs, and images that exist (in `media/` or
`content/images.json`). Save writes nothing and shows the problems
(`content/en/sources/people.json: item 1: "Name" is required`); the build stops with the list.

**No schema?** It is inferred from the items, one type per property across all of them (text
with line breaks or over ~80 characters as `multiline`, text under ~24 characters as half
width; objects and mixed values are left out). The title is `name`, else `title`, else the
first text property; the slug is `slug`.

The editor uses the schema everywhere: Sources' fields, item names and list lines, the slug
field, a new item's properties. Schema files are not sources: pickers don't list them. A new
source is a new `<id>.json` (with its schema) by hand.

**Placeholder items.** A source item with `"placeholder": true` is shown with a "Placeholder"
tag; its pages get `noindex` and are left out of `sitemap.xml`. Pages themselves are never
placeholders.
