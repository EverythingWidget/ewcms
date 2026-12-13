# Agent guide: build a site by editing the JSON

Agents build and change an ewcms site by writing its content JSON files directly.
Eeliya fixes details in the editor afterwards. The JSON is the source of truth, and
`ewcms check` refuses content that breaks the rules. When the dev server runs, the editor
picks up changes made on disk.

This guide is short on purpose. Each section links to the reference doc for details.

## The one rule

**Run `ewcms check --no-lint` after every change, and fix every problem before you stop.**
A problem line names the file and the place inside it (`section 2, widget 1`, counting from
1), and usually says what to write instead. A file's problems are all shown at once. Checks
across files (routes, sources, links, properties, animations) run only once every file's own
problems are fixed; the check says so. Warnings (lines starting with `!`) are not problems,
but read them too.

## Start a site

A new site needs the default theme and `public/`, or its pages use fallback fonts and the
check prints the missing tokens:

1. Run `ewcms dev` once in the site folder: an empty folder becomes a new site, with
   `theme/` (tokens, fonts, `meta.json`) and `public/` (favicon, fonts) from the default site.
2. Or copy `default-site/theme/` and `default-site/public/` from the ewcms package into the
   site.

Pages live per language: `content/en/pages/` and `content/en/sources/` for `site.json`
`"lang": "en"`.

## After the check: build and read the warnings

When `ewcms check` passes, run `ewcms build` and read the lines starting with `[links]`,
`[images]`, `[routes]` or `[layout]`: they name things the build skipped or left empty. Then
`ewcms check --links` checks the links in the built site (`dist/`).

## Where the files live

A site is its own folder. Only these parts are yours to edit:

| Path                                             | What                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `content/site.json`                              | site name, URL, language, SEO defaults                              |
| `content/theme.json`                             | theme values: palette, colors, typography, layout                   |
| `content/header.json`                            | the menu                                                            |
| `content/footer.json`                            | the footer: `{ "version": 1, "sections": [...] }`                   |
| `content/routes.json`                            | every URL and the page it shows, plus redirects                     |
| `content/animations.json`, `content/images.json` | animations; the image library (the editor's Media window writes it) |
| `content/en/pages/pag-<id>.json`                 | one page per file, named by its id                                  |
| `content/en/sources/<name>.json`                 | a list of items (people, projects, ...)                             |
| `content/en/sources/<name>.schema.json`          | what an item of that source has                                     |
| `content/templates/tpl-<id>.json`                | item templates of the List                                          |
| `media/`                                         | source images                                                       |
| `theme/`                                         | the site's SCSS and fonts                                           |

Never edit `node_modules/ewcms`. The full table is in [content.md](content.md#content-files).

## The order to build in

1. **Site**: `content/site.json` (name, url).
2. **Theme**: `content/theme.json` ([theme.md](theme.md)).
3. **Pages and URLs**: one file per page in `content/en/pages/`, and one line per URL in
   `content/routes.json` ([pages-and-urls.md](pages-and-urls.md)).
4. **Header and footer**: `content/header.json` links pages by id
   ([menu-and-footer.md](menu-and-footer.md)).
5. **Sections and widgets**: each page's `sections`, each section's `widgets`
   ([layout.md](layout.md), [widgets.md](widgets.md)).
6. **Lists**: a source, its schema, and a List widget that shows it
   ([content.md](content.md#sources-and-schemas), [list-widget.md](list-widget.md)).

Run the check after each step.

## Rules that bite

- **Every file** is a JSON object whose first key is `"version": 1`. No comments: keys
  starting with `_` are refused. JSON has no trailing commas.
- **Unknown keys are refused.** A key a page, section, widget, text line or run, form field, hero
  image, social link, site.json, header.json, theme.json, routes.json or (with a schema file) a
  source item doesn't know (a misspelled `titel` for `title`, `rol` for `role`) is a check
  error: remove it, or rename it.
- **Values that reach the page are checked.** `site.url` is a full https:// address, `lang` a
  language code (`en`, `nl`), a link `href` starts with `/`, `#` or `?` (or is a full address),
  `row` and `rows` stay at 999 or less, an `aspect` between 1:20 and 20:1, type sizes 4 to 500 px.
- **No stored defaults.** Leave out a value that equals its default: a section's
  `enabled: true`, `width: "contained"`, `height: "auto"`; a widget's `size: "auto"` and
  `config.enabled: true`. The check reports a stored default
  ([content.md](content.md#content-shape)).
- **Ids.** Sections are `sec-`, widgets `wdg-`, pages `pag-`, item templates `tpl-`, followed
  by 4 to 12 lowercase letters or digits (`sec-hero`, `wdg-7qpa`). A page's `"id"` equals its
  file name. Ids are unique on a page and never change once given. A source item's `id` is
  lowercase words with dashes (`noor-vermeer`) and is its URL part.
- **Property, not field.** An item's property is written `{ "property": "name" }`, never
  `{ "field": ... }` or `{ "bind": ... }`.
- **Links** are objects that say what they point at: `{ "page": "pag-peop" }`,
  `{ "item": { "source": "people", "id": "noor-vermeer" } }` or
  `{ "href": "https://…" }` (also `mailto:`, a path or `#anchor`). Never a bare string
  ([links.md](links.md)).
- **Layout.** A widget without `layout` is full width at row 1. `layout.base` holds `col`,
  `span`, `row`, and `rows` only for `size: "aspect"` or `"rows"`. A widget that follows
  another stores `link: { "to": "wdg-…", "gap": 2 }` and no `row`. The grid has 120 columns
  (60 on phones) ([layout.md](layout.md)).
- **Images** are paths inside `media/` (`studio/01.jpg`, not `media/studio/01.jpg`) or R2 keys.
  An image that isn't in `media/` is a problem. Put a new photo in `media/`; `ewcms images`
  (also run by `dev` and `build`) makes its sizes. Its alt text and credit are one entry in
  `content/images.json`, keyed by that path.

## Examples

These examples are one small, complete site. They are real files in
[`test/fixtures/agent-guide/`](../test/fixtures/agent-guide), and a test runs the content
check on them, so they always pass.

### Site

`content/site.json`:

```json
{
  "version": 1,
  "name": "North Studio",
  "url": "https://example.com",
  "lang": "en",
  "titleTemplate": "{page} | {site}",
  "description": "A small design studio.",
  "robots": "index",
  "social": [{ "label": "Instagram", "url": "https://www.instagram.com/example/" }]
}
```

### Theme

`content/theme.json`:

```json
{
  "version": 1,
  "palette": ["#050505", "#101010", "#212121", "#cfc8b8", "#f2efe9"],
  "color": { "themeColor": "#050505", "scheme": "dark" },
  "layout": { "containedCols": 96 }
}
```

### Header and footer

`content/header.json`:

```json
{
  "version": 1,
  "header": [
    { "label": "Home", "page": "pag-home" },
    { "label": "People", "page": "pag-peop" }
  ]
}
```

The footer has sections and widgets like a page:

`content/footer.json`:

```json
{
  "version": 1,
  "sections": [
    {
      "id": "sec-foot",
      "widgets": [
        {
          "id": "wdg-copy",
          "type": "text",
          "body": [{ "style": "small", "text": [{ "t": "© North Studio" }] }]
        },
        {
          "id": "wdg-mail",
          "type": "button",
          "label": "Email us",
          "config": { "link": { "href": "mailto:hello@example.com" } },
          "layout": { "base": { "link": { "to": "wdg-copy", "gap": 2 } } }
        }
      ]
    }
  ]
}
```


### Pages and URLs

`content/routes.json`:

```json
{
  "version": 1,
  "routes": {
    "/": "pag-home",
    "/people/": "pag-peop",
    "/people/[person]/": { "page": "pag-pers", "source": "people" },
    "/404/": "pag-4040"
  },
  "redirects": []
}
```

A page with a text and a button. The button follows the text, two rows below it:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "curtainText": "Home",
  "meta": { "description": "North Studio, a small design studio." },
  "sections": [
    {
      "id": "sec-hero",
      "widgets": [
        {
          "id": "wdg-intr",
          "type": "text",
          "body": [
            { "style": "title", "text": [{ "t": "North Studio" }] },
            { "style": "paragraph", "text": [{ "t": "We design simple, fast websites." }] }
          ],
          "layout": { "base": { "span": 64 } }
        },
        {
          "id": "wdg-more",
          "type": "button",
          "label": "Meet the people",
          "config": { "link": { "page": "pag-peop" } },
          "layout": { "base": { "span": 30, "link": { "to": "wdg-intr", "gap": 2 } } }
        }
      ]
    }
  ]
}
```

### Lists: a source, its schema and a List widget

`content/en/sources/people.json`:

```json
{
  "version": 1,
  "items": [
    { "id": "noor-vermeer", "name": "Noor Vermeer", "role": "Designer" },
    { "id": "sam-okafor", "name": "Sam Okafor", "role": "Photographer" }
  ]
}
```

`content/en/sources/people.schema.json`:

```json
{
  "version": 1,
  "label": "People",
  "title": "name",
  "properties": [
    { "key": "name", "label": "Name", "type": "text", "required": true },
    { "key": "role", "label": "Role", "type": "text", "width": "half", "list": true }
  ]
}
```

`content/en/pages/pag-peop.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-peop",
  "curtainText": "People",
  "meta": { "title": "People", "description": "The people of North Studio." },
  "sections": [
    {
      "id": "sec-head",
      "widgets": [
        {
          "id": "wdg-titl",
          "type": "text",
          "body": [{ "style": "title", "text": [{ "t": "People" }] }]
        }
      ]
    },
    {
      "id": "sec-list",
      "widgets": [
        {
          "id": "wdg-list",
          "type": "list",
          "source": { "mode": "all", "from": "people" },
          "config": { "template": "preset:card", "columns": "3" }
        }
      ]
    }
  ]
}
```

### An item page

The route `/people/[person]/` uses this page. Its `main` widget finds the item from the URL,
and its text shows the item's properties:

`content/en/pages/pag-pers.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-pers",
  "main": "wdg-name",
  "sections": [
    {
      "id": "sec-pers",
      "widgets": [
        {
          "id": "wdg-name",
          "type": "text",
          "source": {
            "mode": "url",
            "where": { "op": "and", "rules": [{ "param": "person", "property": "id" }] }
          },
          "body": [
            { "style": "title", "text": [{ "property": "name" }] },
            { "style": "paragraph", "text": [{ "property": "role" }] }
          ]
        }
      ]
    }
  ]
}
```

### Map, hero, form, image and a filtered List

One of each common widget, each as a whole page file:

| Widget | Note | Example |
| ------ | ---- | ------- |
| Map | `address` is an address or a Google Maps link | [Map](#map) |
| Hero |  | [Hero](#hero) |
| Form | field types: `text`, `email`, `tel`, `textarea`, `select` | [Form](#form) |
| Image | `src` is a path inside `media/` | [Image](#image) |
| List, some items only | `config.showOnly` on a List with `"source": { "mode": "all", "from": "people" }` | [List, some items only](#list-some-items-only) |

#### Map

A map of an address:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-hero",
      "widgets": [
        {"id": "wdg-map1", "type": "map", "address": "Dam 1, Amsterdam"}
      ]
    }
  ]
}
```

#### Hero

A hero with a title and a small line above it:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-hero",
      "widgets": [
        {"id": "wdg-hero", "type": "hero", "title": "North Studio", "eyebrow": "Design studio"}
      ]
    }
  ]
}
```

#### Form

A form with one required email field:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-hero",
      "widgets": [
        {
          "id": "wdg-form",
          "type": "form",
          "fields": [
            {"name": "email", "type": "email", "label": "Email", "required": true}
          ],
          "submit": "Send"
        }
      ]
    }
  ]
}
```

#### Image

An image from `media/studio/01.jpg`:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-hero",
      "widgets": [
        {"id": "wdg-img1", "type": "image", "src": "studio/01.jpg"}
      ]
    }
  ]
}
```

#### List, some items only

The people page's List, showing only the people whose `role` is Designer:

`content/en/pages/pag-peop.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-peop",
  "curtainText": "People",
  "meta": {"title": "People", "description": "The people of North Studio."},
  "sections": [
    {
      "id": "sec-head",
      "widgets": [
        {
          "id": "wdg-titl",
          "type": "text",
          "body": [
            {
              "style": "title",
              "text": [
                {"t": "People"}
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "sec-list",
      "widgets": [
        {
          "id": "wdg-list",
          "type": "list",
          "source": {"mode": "all", "from": "people"},
          "config": {
            "template": "preset:card",
            "columns": "3",
            "showOnly": {"property": "role", "value": "Designer"}
          }
        }
      ]
    }
  ]
}
```

A section's background image: `"background": { "image": "studio/01.jpg" }` on the section
([layout.md](layout.md)).

### Images: alt text and credits

`content/images.json`:

```json
{
  "version": 1,
  "images": {
    "studio/01.jpg": {
      "alt": "The studio from the street",
      "credit": { "name": "A. Photographer", "license": "Unsplash License"}
    }
  }
}
```

### Page SEO

A page's `meta` can have `title`, `description`, `socialImage` (the image shown when the page
is shared), `noindex: true` (keep it out of search engines) and `canonical` (a path or URL,
when the page copies another) ([seo.md](seo.md)).

### Moving a site from Squarespace

1. Start the site (above), then set `content/site.json` (name, https url, description).
2. Save each Squarespace image into `media/`, keeping one folder per page or topic.
3. Make one page file per Squarespace page, and a route for each in `content/routes.json`.
4. Rebuild each page's sections with widgets: text, images, buttons, lists.
5. Add old URLs that changed to `redirects` in `content/routes.json`.
6. Add alt text and credits in `content/images.json`.
7. Run `ewcms check`, then `ewcms build` and read its warning lines.

## Common problems and their fixes

| Message says                                                         | Fix                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| `"x" is not a theme setting (...)`                                   | remove the key, or rename it to one of the listed keys        |
| `"enabled" is the default (true): leave it out`                      | delete that key                                               |
| `"config.link" must be a link: { "page" }, { "item" } or { "href" }` | write the link as an object                                   |
| `"id" must be a widget id like "wdg-7qpa": it is too short (3, needs 4 to 12)` | give it an id: `wdg-` and 4 to 12 lowercase letters or digits; after the colon the message says why: missing, wrong prefix, too short, too long or bad characters |
| `"name" must be a string`                                            | write the value as text in quotes                             |
| `[{ "property": "name" }] now (not { "field" })`                     | replace `field` with `property`                               |
| `"x" is not a ... setting (...): did you mean "y"?`                  | rename the key to `y`                                         |
| `"link" is not where a widget's link goes`                           | write the link as `config.link`                               |
| `"source.where" is only for "mode": "url"`                           | filter a List with `config.showOnly`                          |
| `"details" is only for an item template`                             | use `details` only in `content/templates/`                    |
| `unknown animation "x": use one of ...`                              | use one of the listed ids from `content/animations.json`      |
| `"x" is a property of an item, and this page shows none`             | give the widget a source, or use the page on a `[param]` route |
| `"enabled" is the default (true)` beside other problems              | fix all of them; the others are listed too                    |
