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
problems are fixed; until then it prints the note
`note: Stage 1 of 2: …`, which is not a problem. Warnings (lines starting with `!` or `[check]`) are not problems,
but read them too.

## Start a site

A new site needs the default theme and `public/`, or its pages use fallback fonts and the
check prints the missing tokens:

1. Run `ewcms dev` once in the site folder: an empty folder becomes a new site, with
   `theme/` (tokens, fonts, `meta.json`) and `public/` (favicon, fonts) from the default site.
2. Or copy `default-site/theme/` and `default-site/public/` from the ewcms package into the
   site.

Pages live per language: `content/en/pages/` and `content/en/sources/` for `site.json`
`"lang": "en"` (the default language). A new site starts with `content/en/`. For another
default language, set `site.json` `"lang"` (for example `"nl"`) and rename `content/en/` to
`content/nl/`. A running `ewcms dev` picks up the renamed folder without a restart. While
`lang` has no folder of its own, the site uses `content/en/` and `ewcms dev`, `ewcms build`
and `ewcms check` warn `site.json lang "nl" has no content/nl/ folder: using content/en/`.

A second language is another folder, `content/en/` beside `content/nl/`, and `"languages":
["nl", "en"]` in `site.json` (`lang` is one of them). The same page file name in both folders
is one page. URLs of the other language start with `/en/`. Texts (site name and SEO, menu
labels, footer, page copy) live in that language's folder; the shared files hold the
structure. [pages-and-urls.md](pages-and-urls.md#languages).

## After the check: build and read the warnings

When `ewcms check` passes, run `ewcms build` and read the lines starting with `[links]`,
`[images]`, `[routes]` or `[layout]`: they name things the build skipped or left empty. Then
`ewcms check --links` checks the links in the built site (`dist/`).

## Where the files live

A site is its own folder. Only these parts are yours to edit:

| Path                                             | What                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `content/site.json`                              | URL, default language, `languages`, `customCode` ([custom-code.md](custom-code.md)). No text |
| `content/<lang>/site.json`                       | that language's name and SEO texts                                  |
| `content/theme.json`                             | theme values: palette, colors, typography, layout; `roleColors`, `roleColorsName` ([COLORS.md](COLORS.md)) |
| `content/header.json`                            | the menu's structure: item ids, links, `logo`, `cta` ([menu-and-footer.md](menu-and-footer.md)) |
| `content/<lang>/header.json`                     | that language's menu labels, by item id, and the CTA label          |
| `content/<lang>/footer.json`                     | that language's footer: `{ "version": 1, "sections": [...] }`       |
| `content/routes.json`                            | every URL and the page it shows, plus redirects                     |
| `content/animations.json`, `content/images.json` | animations; the image library (the editor's Media window writes it) |
| `content/en/pages/pag-<id>.json`                 | one page per file, named by its id                                  |
| `content/en/sources/<name>.json`                 | a list of items (people, projects, ...)                             |
| `content/en/sources/<name>.schema.json`          | what an item of that source has                                     |
| `content/templates/tpl-<id>.json`                | item templates of the List ([list-widget.md](list-widget.md))       |
| `media/`                                         | source images                                                       |
| `theme/`                                         | the site's SCSS and fonts                                           |

Never edit `node_modules/ewcms`. The full table is in [content.md](content.md#content-files).

## The order to build in

1. **Site**: `content/site.json` (name, url).
2. **Theme**: `content/theme.json` ([theme.md](theme.md)).
3. **Pages and URLs**: one file per page in `content/en/pages/`, and one line per URL in
   `content/routes.json` ([pages-and-urls.md](pages-and-urls.md)).
4. **Header and footer**: `content/header.json` links pages by id; labels and the footer are
   in the language folder ([menu-and-footer.md](menu-and-footer.md)).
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
  ([links.md](links.md)). A Button's link, a menu item and the CTA may add `"newTab": true`
  (always a new tab) or `false` (never); left out, only an external (`http(s)://`) link opens
  in one. The check refuses `newTab` on any other link.
- **Space below a section** is its `spaceBelow`: rows, 0 to 999, default 0, the same count on
  phones ([layout.md](layout.md#sections)). Use it, never a spacer widget (an empty or
  non-breaking-space Text); `ewcms check` warns about a spacer Text. The space above stays the site's `layout.sectionSpace`.
- **Overlap.** `ewcms check` warns when two widgets overlap (an Auto widget counts as its first
  row; a follower with a negative gap over its leader is meant). On phones it compares only
  widgets with their own phone area: overlap with the stacked ones shows only on a phone
  screenshot.
- **Layout.** A widget without `layout` is full width at row 1. `layout.base` holds `col`,
  `span`, `row`, and `rows` only for `size: "aspect"` or `"rows"`. With `size: "rows"`,
  `rows` is the height. With `size: "aspect"`, the height is the widget's width × `aspect`,
  worked out on the page; the stored `rows` is only the height used before that (and without
  JavaScript). The check requires `rows` for both but does not check that an aspect widget's
  `rows` fits its `aspect`. A widget that follows
  another stores `link: { "to": "wdg-…", "gap": 2 }` and no `row`. The grid has 120 columns
  (60 on phones). On phones, widgets without a `layout.phone` of their own stack full width
  in their desktop order: top, then left. So two desktop columns of buttons (NL beside EN)
  interleave on a phone: NL1, EN1, NL2, EN2. Fix that per site with phone layouts: give every
  widget in that section its own `layout.phone` with `col: 1`, `span: 60` (full width) and,
  in the order you want, a `link` to the widget before it (`{ "to": "wdg-…", "gap": 2 }`); the
  first gets a `row` instead of a link. Always give the area too: with a phone `link` alone a
  widget keeps half its desktop width. `ewcms check` warns about a phone `link` without a phone area. A widget with its own phone layout is outside the
  stack, so the widgets around it need one too; otherwise check a phone screenshot for overlap
  ([layout.md](layout.md#phones), and the footer example below).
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
  "url": "https://example.com",
  "lang": "en",
  "robots": "index",
  "social": [{ "label": "Instagram", "url": "https://www.instagram.com/example/" }]
}
```

`content/en/site.json`:

```json
{
  "version": 1,
  "name": "North Studio",
  "titleTemplate": "{page} | {site}",
  "description": "A small design studio."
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

Colors are a `palette` of 5 and `roleColors`: named sets (Lightest, Light, Accent, Dark,
Darkest) that give the palette slots jobs. `roleColorsName` picks the site's set (left out:
`"darkest"`); the header (in `theme.json` `header`) and a section can pick their own with `roleColorsName`.
`roleColors.<name>.templates.<id>` colors one item template's items ([COLORS.md](COLORS.md)).

### Header and footer

`content/header.json`:

```json
{
  "version": 1,
  "header": [
    { "id": "mn-home", "page": "pag-home" },
    { "id": "mn-people", "page": "pag-peop" }
  ],
  "logo": "studio/01.jpg",
  "cta": { "show": true, "page": "pag-peop" }
}
```

`content/en/header.json`:

```json
{
  "version": 1,
  "labels": { "mn-home": "Home", "mn-people": "People" },
  "cta": { "label": "Contact" }
}
```

Beside the menu: `logo` (an image path inside `media/`, shown instead of the site name), `cta` (a button of its own in the header: `show`, one link `page`, `item` or
`href`, and optional `style` `primary`, `secondary` or `tertiary`), `socialIcons` (`true`: the `site.json` `social` links as small icons after the CTA
on desktop; left out, none), `menu` (where
the menu sits), and `logoArea`, `ctaArea`, `socialArea` (where the logo, CTA and social icons sit, same shape as `menu`) ([menu-and-footer.md](menu-and-footer.md)).
The header's look, `logoSize` (in `theme.json` `header`: `"small"` 22px, `"medium"` 30px, `"large"` 40px, or a pixel
number like 48, for the logo image or the site name; left out, the theme's size, 22px unless its `tokens.scss` changes
it), `rows`, `rowsPhone` (its height in grid rows) and `roleColorsName`, is saved in `content/theme.json` `header`.
A site that still has one of those keys in `header.json` keeps its look (`theme.json` `header` wins per key), and
`ewcms check` warns about it ([theme.md](theme.md#header-look-themejson-header)).

The footer has sections and widgets like a page. Ids: `sec-` for a section, `wdg-` for a
widget, then 4 to 12 lowercase letters or digits (`sec-foot`, `wdg-copy`); pages are `pag-`
and item templates `tpl-`, the same way.

`content/en/footer.json`:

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

A footer with two desktop columns of buttons, Dutch on the left and English on the right. On
a phone they would stack NL, EN, NL, EN (desktop top, then left). Each button's own
`layout.phone` (full width, each linked to the one before it) keeps both Dutch buttons
first:

`content/en/footer.json`:

```json
{
  "version": 1,
  "sections": [
    {
      "id": "sec-foot",
      "widgets": [
        {
          "id": "wdg-nlbook",
          "type": "button",
          "label": "Afspraak maken",
          "config": { "link": { "page": "pag-peop" } },
          "layout": { "base": { "span": 50 }, "phone": { "col": 1, "span": 60, "row": 1 } }
        },
        {
          "id": "wdg-nlmail",
          "type": "button",
          "label": "Mail ons",
          "config": { "link": { "href": "mailto:hello@example.com" } },
          "layout": {
            "base": { "span": 50, "link": { "to": "wdg-nlbook", "gap": 2 } },
            "phone": { "col": 1, "span": 60, "link": { "to": "wdg-nlbook", "gap": 2 } }
          }
        },
        {
          "id": "wdg-enbook",
          "type": "button",
          "label": "Book a visit",
          "config": { "link": { "page": "pag-peop" } },
          "layout": {
            "base": { "col": 61, "span": 50 },
            "phone": { "col": 1, "span": 60, "link": { "to": "wdg-nlmail", "gap": 2 } }
          }
        },
        {
          "id": "wdg-enmail",
          "type": "button",
          "label": "Email us",
          "config": { "link": { "href": "mailto:hello@example.com" } },
          "layout": {
            "base": { "col": 61, "span": 50, "link": { "to": "wdg-enbook", "gap": 2 } },
            "phone": { "col": 1, "span": 60, "link": { "to": "wdg-enbook", "gap": 2 } }
          }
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

A page with a text and a button. The button follows the text, two rows below it.
`curtainText` is the name shown on the curtain while the page opens (left out: the page's
title; `""`: no label).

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
          "config": { "template": "preset:card", "columns": "3", "phoneColumns": "1", "gap": 2 }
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
| Form | field types: `text`, `email`, `tel`, `textarea`, `select`, `date`, `number`, `checkbox`, `radio`; optional `config.thankYouPage` | [Form](#form) |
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

A booking form with a date, a number, a radio and a consent line. A `select` (Dropdown) or `radio`
(Radio) field needs `options` (comma-separated). A consent line is a required `checkbox` whose `label` is the
consent text: write a placeholder, never made-up legal wording. A checked checkbox sends `yes`, a
radio the chosen option. To send the visitor to a thank-you page after a good send, add
`"config": {"thankYouPage": {"page": "pag-…"}}` (a page id; not `config.redirect`, which is
refused). Without it the `success` message shows. An email-link form ignores it. Details:
[contact-form.md](contact-form.md).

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
            {"name": "email", "type": "email", "label": "Email", "required": true},
            {"name": "day", "type": "date", "label": "Day", "required": true},
            {"name": "guests", "type": "number", "label": "Guests"},
            {"name": "size", "type": "radio", "label": "Size", "options": "Small, Large"},
            {"name": "consent", "type": "checkbox", "label": "Consent line (placeholder)", "required": true}
          ],
          "submit": "Book"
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

A List's `config`: `template` (a preset or `tpl-<id>`), `arrangement` (`"grid"` or
`"carousel"`), `columns` (a string `"1"` to `"6"`), `phoneColumns` (a string `"1"` to `"3"`),
`gap` (cells between items, 0 to 24), `showOnly`, `visible` / `visiblePhone` (a carousel's slides shown at once, whole numbers from 1, left out = 1), `enlarge` (`true`: Click to enlarge, a
grid's photos open large with next / previous; its items must not link: `preset:image`, or a
site template with `"clickable": false`)
and the carousel keys ([list-widget.md](list-widget.md)). A List item can show `{number}`, written `{ "property": "number" }`: its
place in the List as shown (`01`, `02` …), unless the item has its own `number`.

#### An item template

A List's own item design, `content/templates/tpl-<id>.json`: one section whose widgets show
the item's properties ([list-widget.md](list-widget.md#item-templates)).

`content/templates/tpl-pers.json`:

```json
{
  "version": 1,
  "kind": "template",
  "name": "Person card",
  "sections": [
    {
      "id": "sec-card",
      "widgets": [
        {
          "id": "wdg-tnam",
          "type": "text",
          "role": "name",
          "body": [{ "style": "heading", "text": [{ "property": "name" }] }]
        },
        {
          "id": "wdg-role",
          "type": "text",
          "role": "role",
          "body": [{ "style": "small", "text": [{ "property": "role" }] }],
          "layout": { "base": { "link": { "to": "wdg-tnam", "gap": 1 } } }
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
4. Rebuild each page's sections with widgets: text, images, buttons, lists, dividers.
5. Add old URLs that changed to `redirects` in `content/routes.json`.
6. Add alt text and credits in `content/images.json`.
7. Run `ewcms check`, then `ewcms build` and read its warning lines.

Then rebuild what each Squarespace block did:

**Booking button.** A Button that links to the contact page or the booking URL, for a booking
provider with no pop-up.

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
          "id": "wdg-book",
          "type": "button",
          "label": "Book an appointment",
          "config": { "link": { "href": "https://booking.example.com/north-studio" } }
        }
      ]
    }
  ]
}
```

**Salonized booking pop-up.** Paste the vendor's snippet (its `<div class="salonized-booking" …>`
plus its `loader.js` script, from the Salonized dashboard) into `site.json`
`customCode.bodyEnd` with `"needsConsent": false`. Then any Button whose `config.link` is
`{ "href": "#sz-booking-toggle" }`, or a header `cta` with `"href": "#sz-booking-toggle"`,
opens the booking panel (`#` links are allowed). Check it once on the live domain: on
localhost the panel stayed blank in a test ([custom-code.md](custom-code.md)).

`content/site.json`:

```json
{
  "version": 1,
  "url": "https://example.com",
  "lang": "en",
  "customCode": {
    "bodyEnd": {
      "html": "<!-- paste the Salonized booking snippet from the Salonized dashboard here -->",
      "needsConsent": false
    }
  }
}
```

**Reviews iframe.** An Embed with the review widget's iframe:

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
          "id": "wdg-revw",
          "type": "embed",
          "code": "<iframe src=\"https://reviews.example.com/north-studio\" title=\"Reviews\" width=\"600\" height=\"400\"></iframe>"
        }
      ]
    }
  ]
}
```

**Instagram.** If the provider gives an `<iframe>`, put it in an Embed widget (as for
reviews). If it gives a script, use the "widget script on one page" recipe below: a script in
an Embed is rejected, and a site-wide script in Custom code can fill a section whose `name`
is its id. If neither fits, show a few static photos (Image widgets) with a Button to the
profile. `site.json` `social` shows its first two links in the phone menu's footer; all of
them go into the site's structured data. The desktop menu shows them as small icons after
the CTA only with `header.json` `"socialIcons": true`. A page or footer section can show all
of them as icons with a Social icons widget (`"type": "social-icons"`), which stores no links
of its own.

**Tracking and other scripts.** Custom code in `content/site.json`, on every page
([custom-code.md](custom-code.md)):

`content/site.json`:

```json
{
  "version": 1,
  "url": "https://example.com",
  "lang": "en",
  "customCode": {
    "headEnd": { "html": "<script async src=\"https://analytics.example.com/t.js\"></script>", "needsConsent": true }
  }
}
```

**Gallery.** A List of a source whose items have an image, as a grid or a carousel
(`"arrangement": "carousel"`), with `"template": "preset:image"`. On a grid, `"enlarge": true`
(Click to enlarge) opens a clicked photo large, with next / previous and Escape:

`content/en/pages/pag-peop.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-peop",
  "sections": [
    {
      "id": "sec-list",
      "widgets": [
        {
          "id": "wdg-list",
          "type": "list",
          "source": { "mode": "all", "from": "people" },
          "config": { "template": "preset:image", "columns": "3", "enlarge": true }
        }
      ]
    }
  ]
}
```

**Price tables and FAQ.** A source of the rows or questions, shown by a List; `showOnly`
shows one group (here the people whose `role` is Designer):

`content/en/pages/pag-peop.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-peop",
  "sections": [
    {
      "id": "sec-list",
      "widgets": [
        {
          "id": "wdg-list",
          "type": "list",
          "source": { "mode": "all", "from": "people" },
          "config": {
            "template": "preset:card",
            "columns": "1",
            "showOnly": { "property": "role", "value": "Designer" }
          }
        }
      ]
    }
  ]
}
```

**Text over a photo.** A Text over the section's background image:

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-hero",
      "height": "full",
      "background": { "image": "studio/01.jpg", "shade": 40 },
      "widgets": [
        {
          "id": "wdg-intr",
          "type": "text",
          "body": [{ "style": "title", "text": [{ "t": "North Studio" }] }],
          "layout": { "base": { "span": 64 } }
        }
      ]
    }
  ]
}
```

**Brand font.** The simple way: in Theme › Typography, under Google Fonts, type the family
name and its weights (300 to 700, separated by commas), or write them in `content/theme.json`:

```json
{
  "version": 1,
  "typography": { "families": [{ "family": "Montserrat", "weights": [400, 700] }] }
}
```

The engine downloads the latin `.woff2` files into `.generated/fonts/` (not committed), writes
their `@font-face` rules and preloads, and the published site serves them, so visitors never
request Google. The families join `theme/meta.json` `"fonts"` in the font dropdowns. When a
family or weight leaves `typography.families`, its downloaded file is deleted; files in
`public/fonts/` stay. A build reuses downloaded files and uses the network only for a missing
one; if that fails, it names the family.

The manual way, to use the brand's font (Montserrat, Poppins, Lora and the like):

1. Put the `.woff2` files in `public/fonts/` (served as `/fonts/<file>`). Google Fonts can be
   self-hosted.
2. `theme/fonts.scss`: one `@font-face` per weight, with
   `src: url('/fonts/<file>.woff2') format('woff2')` and `font-display: swap` (copy the shape
   of the default site's file).
3. `theme/meta.json`: add `{ "family": "Montserrat", "fallback": "sans-serif" }` to
   `"fonts"`, and the main file to `"preloads"` (`"as": "font"`, `"type": "font/woff2"`,
   `"crossorigin": true`). Without the `fonts` entry the family is kept but not used.
4. `content/theme.json` `typography.fonts`: `{ "display": "Montserrat", "body": "Montserrat" }`
   (also `"nav"`). A single text style can take its own `typography.<style>.font`. A text style can also take `weight` (300 to 700, step 100), `letterSpacing` (em) and `case` (`none`, `uppercase`, `lowercase`, `capitalize`); `typography.body` takes `size`, `line`, `weight` and `letterSpacing`. `typography.buttons` sets the button text (`font`, `size`, `weight`, `letterSpacing`, `case`); `layout.radius` the site corners, and `layout.buttons` the button shape (`radius`, `paddingX`, `paddingY`, `surface` `glass` or `flat`). `typography.nav` sets the nav text (`size`, `weight`, `letterSpacing`, `case`); `layout.nav` the navigation shape (`radius`, `activeRadius`, `activeStyle` `fill` or `underline`); `layout.list` the list defaults (`radius`, `padding`, `imageRatio`) ([theme.md](theme.md)).

`content/theme.json`:

```json
{
  "version": 1,
  "typography": { "fonts": { "display": "Montserrat", "body": "Montserrat" } }
}
```

`ewcms check` only warns when the name is not in `theme/meta.json` `fonts`
(`"typography.fonts.display" "X" is not a font this theme provides`) and still passes, so
read the warnings ([theme.md](theme.md)).

**An announcement bar** (a strip shown on every page) is a synced section
([synced-sections.md](synced-sections.md)) placed first on each page.

**A widget script on one page** (Salonized reviews and the like). Custom code runs on every
page, and an Embed rejects scripts. A section's `name` is the section's HTML `id`
(`"Reviews"` becomes `id="reviews"`), so it is the mount element on that page. Put the
vendor's script in `bodyEnd`, and a small script that loads it only into that section, again
after each page change (the site moves between pages without a reload; the page fires
`router:navigated` after each):

`content/en/pages/pag-home.json`:

```json
{
  "version": 1,
  "kind": "page",
  "id": "pag-home",
  "sections": [
    {
      "id": "sec-revw",
      "name": "Reviews",
      "widgets": []
    }
  ]
}
```

The script, in `customCode.bodyEnd` of `content/site.json`: find `#reviews`; if it is
there and still empty, add the vendor's element and script to it. Run this on load and on
`router:navigated`. The `needsConsent` key is required (true or false), and leaving it out is
a check error. Set `"needsConsent": false` only if the widget sets no cookies; if it sets
cookies, set `"needsConsent": true`. Consent code runs only after the visitor accepts, which
can be after the page has loaded and after `router:navigated` has fired, so a script that
waits for either of them misses them and never runs. With **Needs consent** on, the small
script must therefore look for `#reviews` once when it starts (the page may already be
showing), not only on `router:navigated`.
The script finds its section by the id made from the section's `name`, so renaming the
section breaks it without an error: renaming "Reviews" to "Reviews & ratings" builds
`id="reviews-ratings"`, the script finds no `#reviews`, and `ewcms check` still passes. Keep
the name, or change the id in the script to match.

## Common problems and their fixes

| Message says                                                         | Fix                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| `"x" is not a theme setting (...)`                                   | remove the key, or rename it to one of the listed keys        |
| `"enabled" is the default (true): leave it out`                      | delete that key                                               |
| `"config.link" must be a link: { "page" }, { "item" } or { "href" }` | write the link as an object                                   |
| `"newTab" works only on a Button's link, a menu item and the CTA`    | remove `newTab` from that link                                |
| `"spaceBelow" must be a whole number of rows from 0 to 999 (...)`    | write a whole number, like `"spaceBelow": 6`                  |
| `"logoSize" must be one of small, medium, large or a pixel number (...)` | use one of the three steps or a pixel number above 0       |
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
