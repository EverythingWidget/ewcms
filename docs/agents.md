# Agent guide: build a site by editing the JSON

> Builder routing and ticket style: [#199](https://github.com/EverythingWidget/ewcms/issues/199) is the canonical policy; read it before building or writing tickets.

Agents build and change an ewcms site by writing its content JSON files directly.
Eeliya fixes details in the editor afterwards. The JSON is the source of truth, and
`ewcms check` refuses content that breaks the rules. When the dev server runs, the editor
picks up changes made on disk.

Site CSS colors (palette, roles, Button modes): [COLORS.md](COLORS.md). Editor components,
Screens and URLs: [building-blocks.md](building-blocks.md).

## The one rule

**Run `ewcms check --no-lint` after every change, and fix every problem before you stop.**
A problem line names the file and the place inside it (`section 2, widget 1`, counting from
1), and usually says what to write instead. A file's problems are all shown at once. Checks
across files (routes, sources, links, properties, animations) run only once every file's own
problems are fixed; until then it prints the note
`note: Stage 1 of 2: …`, which is not a problem. Warnings (lines starting with `!` or `[check]`) are not problems,
but read them too.

**Choose existing values.** For every size, gap, padding and style, choose the closest value the CMS offers. Never invent a mechanism the CMS does not have. If no existing setting makes the match, use the closest one and record the rest as an engine gap.

## Start a site

A new site needs the default `content/` (including `content/animations.json`), `theme/`,
`media/`, `files/`, and `public/`, or its build fails on missing animations, its pages use fallback
fonts, and the check prints the missing tokens:

1. Run `ewcms dev` once in the site folder: an empty folder becomes a new site with all
   default-site files, including `content/`, `theme/` (tokens, fonts, `meta.json`),
   `media/`, `files/`, and `public/` (favicon, fonts).
2. Or copy `default-site/content/`, `default-site/theme/`, `default-site/media/`,
   `default-site/files/`, and `default-site/public/` from the ewcms package into the site.

Optional `theme/custom.css` is plain CSS (not Sass). A missing or empty file is valid.
`ewcms build` bundles it into the site CSS after the engine, layout and widget styles.
`ewcms check` accepts a site with no `theme/custom.css`.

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
structure.

## After the check: build and read the warnings

When `ewcms check` passes, run `ewcms build` and read the lines starting with `[links]`,
`[images]`, `[routes]` or `[layout]`: they name things the build skipped or left empty. Then
`ewcms check --links` checks the links in the built site (`dist/`).

## Where the files live

A site is its own folder. Only these parts are yours to edit:

| Path                                             | What                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `content/site.json`                              | URL, default language, `languages`, `customCode`, `forms`, `cookieBanner`, `mediaUrl`, `robots`, `social`. No text |
| `content/<lang>/site.json`                       | that language's name, SEO texts, `cookieBannerText`                 |
| `content/theme.json`                             | theme values: palette, colors, typography, layout; `roleColors`, `roleColorsName` ([COLORS.md](COLORS.md)) |
| `content/header.json`                            | the menu's structure: item ids, links, `logo`, `cta`                |
| `content/<lang>/header.json`                     | that language's menu labels, by item id, and the CTA label          |
| `content/<lang>/footer.json`                     | that language's footer: `{ "version": 1, "sections": [...] }`       |
| `content/routes.json`                            | every URL and the page it shows, plus redirects                     |
| `content/<lang>/routes.json`                     | a non-default language's own slugs: `{ "version": 1, "slugs": { "pag-…": "about-us" } }` |
| `content/animations.json`, `content/images.json` | animations; the image library (the editor's Media window writes it) |
| `content/files.json`                             | R2 downloadable files (the editor's Media › Files tab writes it) |
| `content/en/pages/pag-<id>.json`                 | one page per file, named by its id                                  |
| `content/en/sources/<name>.json`                 | a list of items (people, projects, ...)                             |
| `content/en/sources/<name>.schema.json`          | what an item of that source has                                     |
| `content/en/synced/sy-<id>.json`                 | a synced section shown on many pages                                |
| `content/en/strings.json`                        | UI text of the templates: `header.menu`, `header.close`             |
| `content/templates/tpl-<id>.json`                | item templates of the List                                          |
| `media/`                                         | source images                                                       |
| `files/`                                         | downloadable files (PDFs and the like), served at `/files/<name>`    |
| `theme/`                                         | the site's SCSS and fonts                                           |
| `theme/custom.css`                               | optional plain CSS, loaded last after engine, layout and widget styles |

Put structure, copy, layout, colors and other theme values in `content/`. Use `theme/tokens.scss` only for brand styling that `content/theme.json` does not set, and `theme/custom.css` only for a one-off need that neither content nor tokens cover.

Never edit `node_modules/ewcms`.

## The order to build in

1. **Site**: `content/site.json` (name, url).
2. **Theme**: `content/theme.json`.
3. **Pages and URLs**: one file per page in `content/en/pages/`, and one line per URL in
   `content/routes.json`.
4. **Header and footer**: `content/header.json` links pages by id; labels and the footer are
   in the language folder.
5. **Sections and widgets**: each page's `sections`, each section's `widgets`.
6. **Lists**: a source, its schema, and a List widget that shows it.

Run the check after each step.

## Rules that bite

- **Glossary.** Before adding or renaming any concept, check `## Glossary` in
  [building-blocks.md](building-blocks.md); when renaming a concept, update its glossary row and add the
  old name to `Retired (never use)` in the same commit.
- **Every file** is a JSON object whose first key is `"version": 1`. No comments: keys
  starting with `_` are refused. JSON has no trailing commas.
- **Unknown keys are refused.** A key a page, section, widget, text line or run, form field, social link, site.json, header.json, theme.json, routes.json or (with a schema file) a
  source item doesn't know (a misspelled `titel` for `title`, `rol` for `role`) is a check
  error: remove it, or rename it.
- **Values that reach the page are checked.** `site.url` is a full https:// address, `lang` a
  language code (`en`, `nl`), a link `href` starts with `/`, `#` or `?` (or is a full address),
  `row` and `rows` stay at 999 or less, an `aspect` between 1:20 and 20:1, type sizes 4 to 500 px.
- **No stored defaults.** Leave out a value that equals its default: a section's
  `enabled: true`, `width: "contained"`, `height: "auto"`; a widget's `size: "auto"` and
  `config.enabled: true`. The check reports a stored default.
- **Ids.** Sections are `sec-`, widgets `wdg-`, pages `pag-`, item templates `tpl-`, synced
  sections `sy-`, followed by 4 to 12 lowercase letters or digits (`sec-hero`, `wdg-7qpa`).
  A page's `"id"` equals its file name. Ids are unique on a page and never change once given.
  A source item's `id` is lowercase words with dashes (`noor-vermeer`) and is its URL part.
- **Property, not field.** An item's property is written `{ "property": "name" }`, never
  `{ "field": ... }` or `{ "bind": ... }`.
- **Links** are objects that say what they point at: `{ "page": "pag-peop" }`,
  `{ "item": { "source": "people", "id": "noor-vermeer" } }` (optionally with `"sub": "pag-…"` to open a fixed sub-page under that item's `[param]` route),
  `{ "href": "https://…" }` (also `mailto:`, a path or `#anchor`), or `{ "file": "brochure.pdf" }`.
  Never a bare string. A `"file"` is a name inside `files/` (letters, digits, dots, dashes; no
  folders or `..`). It resolves to `/files/<name>`, or to `mediaUrl` + `/files/<name>` when that
  file is in R2. A missing file is a problem in `ewcms check` and in `ewcms check --links`.
  Any link may add `"newTab": true` (always a new tab) or `false` (never); left out, only an
  external (`http(s)://`) link opens in one.
- **Space below a section** is its `spaceBelow`: rows, 0 to 999, default 0. Optional
  `phone.spaceBelow` is the phone count (same range); left out, phones use `spaceBelow`.
  `0` is an explicit phone override. Use it, never a spacer widget (an empty or
  non-breaking-space Text); `ewcms check` warns about a spacer Text. The space above stays the site's `layout.sectionSpace`. See [Grid and spacing](#grid-and-spacing).
- **Overlap.** `ewcms check` warns when two widgets overlap (an Auto widget counts as its first
  row; a follower with a negative gap over its leader is meant). On phones it compares only
  widgets with their own phone area: overlap with the stacked ones shows only on a phone
  screenshot.
- **Layout.** A widget without `layout` is full width at row 1. `layout.base` holds `col`,
  `span`, `row`, and `rows` only for `size: "aspect"` or `"rows"`. In a section with
  `"flow": "stacked"`, `row` is optional and preserved, and widgets follow list order. With `size: "rows"`,
  `rows` is the height. With `size: "aspect"`, the height is the widget's width × H / W; `aspect` is any `"W:H"` of positive numbers within the range above,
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
  (see the footer example below). Hide a widget on phone with `"showOn": "desktop"` or `layout.phone: null`, and on desktop with `"showOn": "phone"`.
- **Images** are paths inside `media/` (`studio/01.jpg`, not `media/studio/01.jpg`) or R2 keys.
  An image that isn't in `media/` is a problem. Put a new photo in `media/`; `ewcms images`
  (also run by `dev` and `build`) makes its sizes. Its alt text and credit are one entry in
  `content/images.json`, keyed by that path.
- **Files** are downloadable non-image files (PDFs, documents, archives). Put them in `files/`.
  `ewcms build` copies `files/` to `/files/` in the built site; `ewcms dev` and `ewcms preview`
  serve the same path. With R2 configured, the editor's Media › Files tab uploads there under
  `files/<name>` and records the name in `content/files.json`. Link to a file with
  `{ "file": "brochure.pdf" }`. Images stay in `media/` and are not stored in `files/`.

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

`palette`, `roleColors` and `roleColorsName` live in `content/theme.json`. Palette slots, role
colors, Button modes and CSS variables: [COLORS.md](COLORS.md).

### Header and footer

`content/header.json`:

```json
{
  "version": 1,
  "menu": [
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
on desktop; left out, none), `phoneToggle` in `content/header.json` (`mode`: `"icon"` (default) or `"text"`; `icon`: `"hamburger"` (default, three lines), `"lines"` (two horizontal lines that form an X when open), `"plus"` or `"chevron"`; `style`: `"minimal"` (default), `"square"` or `"circle"`; `icon` and `style` apply only to icon mode; example: `"phoneToggle": { "mode": "icon", "icon": "lines" }`), `menuArea` (where
the menu sits), and `logoArea`, `ctaArea`, `socialArea` (where the logo, CTA and social icons sit, same shape as `menuArea`).
The header's look, `logoSize` (in `theme.json` `header`: `"small"` 22px, `"medium"` 30px, `"large"` 40px, or a pixel
number like 48, for the logo image or the site name; left out, the theme's size, 22px unless its `tokens.scss` changes
it), `rows`, `rowsPhone` (its height in grid rows), `roleColorsName`, and `submenuStyle` (`"dropdown"` default anchored card + mobile vertical-rail submenu, or `"mega"` legacy multi-column mega-menu), is saved in `content/theme.json` `header`.
A site that still has one of those keys in `header.json` keeps its look (`theme.json` `header` wins per key), and
`ewcms check` warns about it.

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

### Map, form, image and a filtered List

One of each common widget, each as a whole page file:

| Widget | Note | Example |
| ------ | ---- | ------- |
| Map | `address` is an address or a Google Maps link | [Map](#map) |
| Form | field types: `text`, `email`, `tel`, `textarea`, `select`, `date`, `number`, `checkbox`, `radio`; optional `config.thankYouPage` | [Form](#form) |
| Image | `src` is a path inside `media/` | [Image](#image) |
| Table | `rows` of cells; `look` is `lines`, `grid` or `stripes`; `header` uses `<th>` on the first row | [Table](#table) |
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

#### Form

Server-side form delivery for `/api/contact` lives in the Cloudflare Worker under `src/worker/contact/` (configured via `src/worker/contact/wrangler.jsonc`).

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
refused). Without it the `success` message shows. An email-link form ignores it.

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

#### Table

A table of rich-text cells. `look` is `lines` (default), `grid` or `stripes`. `"header": true` renders the first row with `<th>`. Each cell is a list of runs with `t`, `marks` and `link`, the same as a rich text line. The column count comes from the cells in each row.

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
          "id": "wdg-table",
          "type": "table",
          "look": "lines",
          "header": true,
          "rows": [
            [[{ "t": "Dag" }], [{ "t": "Tijd" }]],
            [[{ "t": "Maandag", "marks": ["b"] }], [{ "t": "08:15 - 17:00" }]],
            [
              [{ "t": "Dinsdag", "marks": ["b"] }],
              [{ "t": "08:15 - 17:00", "link": { "href": "https://example.com" } }]
            ]
          ]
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
`"carousel"`), `columns` (a string `"1"` to `"12"`), `phoneColumns` (a string `"1"` to `"6"`),
`gap` (whole cells between items, 0 to 24, in the List's own `--cell`), `phoneGap` (the phone gap, same range; left out, phones use `gap`; `0` is an explicit override), `showOnly`, `visible` / `visiblePhone` (a carousel's slides shown at once, numbers of 1 or more, including fractions such as 3.5, left out = 1), `enlarge` (`true`: Click to enlarge, a
grid's photos open large with next / previous; its items must not link: `preset:image`, or a
site template with `"clickable": false`)
and the carousel keys. A List item can show `{number}`, written `{ "property": "number" }`: its
place in the List as shown (`01`, `02` …), unless the item has its own `number`.

#### An item template

A List's own item design, `content/templates/tpl-<id>.json`: one section whose widgets show
the item's properties.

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

A section's background image: `"background": { "image": "studio/01.jpg" }` on the section.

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
when the page copies another).

### Moving a site from Squarespace

Follow [Replicating a Squarespace site](#replicating-a-squarespace-site).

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
localhost the panel stayed blank in a test.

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
of its own. Its `config.style` is `"plain"` (default) or `"filled"`; Filled takes `config.shape`
`"circle"` (default), `"rounded"` (15%) or `"square"`.

**Tracking and other scripts.** Custom code in `content/site.json`, on every page:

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
   (also `"nav"`). A single text style can take its own `typography.<style>.font`. A text style can also take `weight` (300 to 700, step 100), `letterSpacing` (em) and `case` (`none`, `uppercase`, `lowercase`, `capitalize`); `typography.body` takes `size`, `line`, `weight` and `letterSpacing`. `typography.buttons` sets the button text (`font`, `size`, `weight`, `letterSpacing`, `case`); `layout.radius` the site corners, and `layout.buttons` the button shape (`radius`, `paddingX`, `paddingY`, `surface` `glass` or `flat`). `typography.nav` sets the nav text (`size`, `weight`, `letterSpacing`, `case`); `layout.nav` the navigation shape (`radius`, `activeRadius`, `activeStyle` `fill` or `underline`); `layout.list` the list defaults (`radius`, `padding`, `imageRatio`).

`content/theme.json`:

```json
{
  "version": 1,
  "typography": { "fonts": { "display": "Montserrat", "body": "Montserrat" } }
}
```

`ewcms check` only warns when the name is not in `theme/meta.json` `fonts`
(`"typography.fonts.display" "X" is not a font this theme provides`) and still passes, so
read the warnings.

**An announcement bar** (a strip shown on every page) is a synced section placed first on each page.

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

## Replicating a Squarespace site

Phases and done checks:

0. Set up: site on the latest ewcms. Done: `ewcms check` passes.
1. Import: `ewcms import squarespace <url> [--probe <paths>]`. Done: every menu link and sitemap URL is a page or a recorded redirect; `inventory.md` reviewed.
2. Content gate: `ewcms coverage`. Done: text, images, links, SEO, redirects and menu all found or explained in the site's notes.
3. Tokens review: `tokens.json` against `theme.json`. Done: fonts, palette, role colours and buttons match the computed live values.
4. Structure and templates: Lists and templates for repeated designs; see `draft-notes.md`. Done: coverage still passes.
5. Desktop layout: `ewcms spacing-check --sections-only` and `--shots` per page. Done: no difference above one cell, or recorded.
6. Phone layout: the same at phone; `layout.phone` on every sibling where order changes. Done: as phase 5.
7. Final checks: `ewcms check --links`, redirects, header at several widths (`--header-widths`).

After every engine update: `ewcms check`, `ewcms build`, `ewcms check --links`, `ewcms coverage`, `ewcms spacing-check`.

Judgement calls only: code-block price tables → List + row template; section themes → role colours; computed styles beat CSS variables; the sitemap misses menu-only pages; old redirects need a list or `--probe`; `/home/` is an alias of `/`.

The block mapping lives in `src/cli/squarespace/mapping.mjs`.

## Grid and spacing

A section is a grid of square cells. Columns and rows start at 1. Above 760px there are 120 columns; at 760px and below (phone), 60. `content/theme.json` `layout.containedCols` defaults to 115.

- Desktop contained section: `--cpad = max(--pad, (120 − containedCols) × 100vw / 240, (100vw − maxWidth) / 2)`. Leave out the last term when `layout.maxWidth` is not set.
- Phone contained section: `--cpad = --pad`.
- Contained section: `--cell = (100vw − 2 × --cpad) / columns`. Section `width: "full"`: `--cell = 100vw / columns`.
- An item template in a List has its own grid: `--cell = item width / columns`.
- A List's phone gap is `phoneGap`; see [Lists: a source, its schema and a List widget](#lists-a-source-its-schema-and-a-list-widget).

Read the actual value with `getComputedStyle(section).getPropertyValue('--cell')`; in the browser it is rounded down to 1/64 px. Use the cell of the section that contains the widget, at the viewport being measured. `N` cells are `N × cell`. The closest number of cells for a target distance is `round(target / cell)`, limited to the values that setting accepts.

**Between widgets.** Use `layout.base` for desktop and `layout.phone` for phone, each on its own grid.

- Horizontal: leave columns empty. A widget occupies `col` to `col + span − 1`. The next widget starts at `col + span + round(target / cell)`. If the reference has a gap and the closest value is at least one column, the widgets must not touch.
- Vertical: `layout.base.link` or `layout.phone.link` is `{ "to": "<widget id>", "gap": N }`, which places the widget N empty rows below that widget. Auto and aspect widgets occupy whole rows, rounded up, so the visible gap can be slightly larger.
- A stacked section (`"flow": "stacked"`) uses auto-height rows separated by `--gap`; rows and vertical links do not place its widgets.

**Sections.**

- Top padding: `content/theme.json` `layout.sectionSpace` rows; on phone `layout.sectionSpacePhone`, which falls back to `sectionSpace`. Both default to 0. The first visible section of a page instead has the header's height as top padding (0 when the header is static and not overlaid). A section whose previous visible section has a `divider` overlaps that divider and adds that divider's height to its top padding. On phone that height is the previous section's `phone.divider.height` when set, otherwise its `divider.height`.
- Distance from a section's top to a widget at `row`: top padding + `(row − 1) × cell`. To match a target, set `row = max(1, 1 + round((target − top padding) / cell))`.
- Bottom padding: `section.spaceBelow × cell`. Only a section with its own `divider` adds `divider.height` rows: `(spaceBelow + divider.height) × cell`. `divider.height` is a whole number from 1, default 3, and also sets the size of the divider shape; choose it to match the reference shape first. Optional `phone.divider.height` is the phone divider height (same range); left out, phones use the effective `divider.height`.
- Phone space below is `phone.spaceBelow`; see **Space below a section** in [Rules that bite](#rules-that-bite). On phone, bottom padding is `(phone.spaceBelow or spaceBelow + phone divider height) × cell`.
- For `target` = distance from the bottom of the last widget's grid rows to the bottom edge of its own section: `spaceBelow = max(0, round(target / cell) − divider.height)` when that section has a divider; otherwise `spaceBelow = max(0, round(target / cell))`. On phone, `phone.spaceBelow = max(0, round(target / cell) − phone divider height)` when that section has a divider, using `phone.divider.height` when set and otherwise the effective `divider.height`; otherwise `phone.spaceBelow = max(0, round(target / cell))`.
- `section.height` `"third"`, `"half"` or `"full"` (phone: `section.phone.height`) sets a minimum height and centers the grid, adding equal space above and below. A stacked section does not center. Omit `height` for uneven top and bottom spacing.
- A phone section has at least half as many rows as its desktop section (rounded up), so it can be taller than its phone widgets need.

**Widgets with fitted or fixed content.**

- Button: it is clipped when its content is taller than its grid area. If needed, set the widget's `size` to `"rows"` and set `layout.base.rows` and `layout.phone.rows`: `rows = max(1, ceil((line height × number of lines + top padding + bottom padding + vertical borders) / cell))`. The Button itself keeps its natural height within that area unless `"box": "fill"`.
- Text: `body[].fit: true` keeps that line on one line and scales its font so the line fills the width available in the widget. Change `span` to change that size.
- A widget with different fixed heights on desktop and phone uses `size: "rows"` with separate `layout.base.rows` and `layout.phone.rows`.

## Matching a reference site

1. Read this guide in the engine version the site has installed. Update only as described under "Releasing" in the engine's README.
2. Serve the reference and, after `ewcms build`, the built site with `ewcms preview`. Compare both at the same desktop viewport (1440×900) and phone viewport (390×844). Use reduced motion and scroll through each page so fonts, images and content load.
3. Before the page is done, run `ewcms spacing-check` (below). Also compare text, button padding and the header. Run `ewcms spacing-check --shots <dir>` for paired section screenshots, especially at dividers and reordered phone content.
4. Fix each difference with the closest existing value from [Grid and spacing](#grid-and-spacing) or another existing setting. Run the checks and build as described at the top of this guide.
5. Measure again at both viewports, because a setting can affect both. Repeat until every difference is fixed or recorded in the site's own notes.

`ewcms spacing-check --reference <url> [--build <url>] [--map <file>] [--json <file>] [--tolerance <px>] [--root <dir>] [--shots <dir>] [--full-page] [--jpeg-quality <1-100>] [--sections-only] [--header-widths <list>]` compares the reference with the build (`http://localhost:4173` by default) without changing either. Its mapping file pairs pages and sections when their URLs or structure differ; see `ewcms spacing-check --help`. Playwright must be available to the engine or installed in the site.

`--tolerance` defaults to one cell of the built section, minimum 1px. `--root` is the site folder (`content/routes.json`). `--jpeg-quality` is 1-100 (default 70). `--full-page` and `--jpeg-quality` need `--shots`. `--shots` saves paired section screenshots and header shots. `--header-widths` is a comma-separated list of positive integer px widths; it replaces the default `1440,1280,1024`. With `--shots`, header shots and measurements use those widths. Without `--shots`, an explicit `--header-widths` records header measurements only; without either, headers are not checked. `--sections-only` keeps the section summary plus section-level `height`, `top` and `bottom` differences and unmatched sections or footer sections.

Mapping `hide`: `{ "reference": [selectors], "build": [selectors] }` sets matching elements to `visibility:hidden` for screenshots only; measurements happen before and are unaffected.

Without `--map`, the exact `/404/` key in `content/routes.json` `routes` is skipped. A failure on one page and viewport is reported and the run continues.

Record fixes in the site's own dated notes: page, viewport, section, reference value, previous value, new value and the setting changed. Record remaining differences and why they remain; report engine gaps instead of working around them.

## Pages, URLs and redirects

Every URL is one line in `content/routes.json`: a path that starts and ends with `/`, and the
page id it shows. A `[param]` route is `{ "page": "pag-…", "source": "people" }`; the page
names its `"main"` widget. A fixed sub-page under a `[param]` route (like `/people/[person]/projects/`: `"pag-…"`)
inherits its parent's source and renders one page per item with that item in scope. Paths use a-z, 0-9, dashes, or a `[param]`. A page's slug is that
path without the outer slashes. `"ownPage": false` on a page whose slug other slugs start with
sends that URL to its first child page.

A non-default language's own slugs live in `content/<lang>/routes.json` as
`{ "version": 1, "slugs": { "pag-over": "about-us" } }`. That file has no `routes` or
`redirects`. A hand-written internal `href` in a non-default language includes its prefix
(`/en/about/`). Only the default language has a `/404/` route.

Redirects are `content/routes.json` `"redirects"`:
`[{ "from": "/old/", "to": "/about/", "status": 302 }]`. `status` 301 is the default and is
left out. `from` is a path or a `[param]` pattern; `to` is a site path or an `https://` URL.
The build writes `dist/_redirects`. `ewcms check --links` still requires internal links to
point at pages, not at redirects.

## Sources and schemas

A source is `content/<lang>/sources/<name>.json` with `"items"`. Its schema,
`<name>.schema.json`, names `label`, `title` (the property that names an item) and
`properties`. A property `type` is `text`, `multiline`, `rich`, `section`, `number`, `image`, `images`, `link`,
`choice` (`options`), `boolean` or `date`. `width: "half"`, `required`, `help` and `list` are
optional. Keys the schema does not name are refused. Without a schema file the check infers
types from the items. An item with `"placeholder": true` is shown with a Placeholder tag; its
pages get `noindex`.

A `rich` property stores the same line array as a Text widget `body`:
`[{ "style": "heading" | "paragraph" | …, "list"?: "bullet" | "number", "indent"?: 1..3, "quote"?: true, "text": [{ "t": "…", "marks"?: ["b", "i", "s"], "link"?: { "href": "…" } }] }]`.
`quote: true` is mutually exclusive with `list`; `indent` (`1..3`) is only allowed when `list` is set.
Bind a Text widget line to `{ "property": "body" }` on an item page to render headings, bold, italic,
strikethrough, links, blockquotes and nested lists as HTML.

A `section` property stores a section on each item: the same `id`, settings and `widgets` as a
page section. On a `[param]` item page, a section `{ "id": "sec-…", "from": { "property": "body" } }`
renders that item's stored section in its place in `sections`. The page holds only the reference.

A section may set `"flow": "stacked"`. Its widgets follow the `widgets` list from top to bottom
and do not need `row`. `col` and `span` still apply, so a widget can sit beside another. Any
section can use this. Without `flow`, widgets keep free placement with `row`.

**Blog or Jobs source recipe.** Add `content/<lang>/sources/posts.schema.json` (or `jobs.schema.json`)
with `title` (`text`), `date` (`date`, `width: "half"`, `list: true`), `summary` (`multiline`) and
`body` (`rich`), plus a list page and a `/blog/[post]` (or `/jobs/[job]`) detail page whose Text widget
binds `{ "property": "body" }`.

## Synced sections

A synced section is `content/<lang>/synced/sy-<id>.json`: `{ "version": 1, "kind": "synced",
"name": "…", "sections": [ { …one section… } ] }`. A page holds only a reference:
`{ "id": "sec-…", "synced": "sy-…" }`, plus `"enabled": false` to hide it on that page.
The footer cannot hold one. The same synced section twice on one page is a check error.

## Widget motion

A widget picks an animation from `content/animations.json` with
`"motion": { "animation": "fade-up" }`. Other `motion` keys are timing overrides (`duration`,
`ease`, `delay`, `stagger`, `trigger`, `start`, `end`, `scrub`). An unknown animation id is a
check error. Each animation in the library carries every value it uses.

## Contact form on the Cloudflare Worker

A form needs a field named `email` of type `email`. Where it sends is `site.json` `forms`
(`target`: `function` default, `endpoint`, or `email`). The Worker in `src/worker/contact/`
emails through the `EMAIL` binding. Set these in `src/worker/contact/wrangler.jsonc` (or as
Worker vars):

- `ALLOWED_ORIGINS` (comma-separated site origins; replace the `https://example.com` placeholder, no wildcard)
- `FORM_RECIPIENTS` (JSON map of form keys to addresses) or `CONTACT_TO`
- `FROM_EMAIL`

Optional: `TURNSTILE_SECRET_KEY`. The public Turnstile site key goes in Site settings › Forms.
The Worker rejects more than 30 fields, field values longer than 5,000 characters, and
submissions faster than 3 seconds. Redirects must be same-origin paths. In `ewcms dev` the
same Worker handler only logs the message.

## Images on Cloudflare R2

Local images live in `media/`. Local downloadable files live in `files/`. With R2 configured, the editor's Media window uploads images and files there.
Keys live in `.env.local` (git-ignored; template `.env.example`): `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Only the dev server reads them.
Then set Site settings › Images `mediaUrl` to the bucket's public custom domain. Leave the
r2.dev URL off. No CORS rule is needed.

## Cookie banner

`content/site.json` `"cookieBanner": true` turns the banner on (off by default). Look keys,
omit for the default: `cookieBannerStyle` `bar` or `pill`; `cookieBannerPlace` `bottom` or
`top`; `cookieBannerSide` `right` or `left` (pill only). The language's
`cookieBannerText` is in `content/<lang>/site.json`. With the banner on, Custom code that
needs consent waits for Accept; Google tags use Consent Mode. Map, Video and Embed are not
gated by it.

## Custom code

`content/site.json` `customCode` locations are `headEnd` and `bodyEnd`, each
`{ "html": "…", "needsConsent": true or false }`. `needsConsent` is required. Omit empty
locations, and omit the object when nothing is set. A leftover `head` key or a plain string is a
check error. Custom code is not per page.

## Common problems and their fixes

| Message says                                                         | Fix                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| `"x" is not a theme setting (...)`                                   | remove the key, or rename it to one of the listed keys        |
| `"enabled" is the default (true): leave it out`                      | delete that key                                               |
| `"config.link" must be a link: { "page" }, { "item" }, { "href" } or { "file" }` | write the link as an object                                   |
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
