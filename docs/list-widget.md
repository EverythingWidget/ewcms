# List widget

A **List** (`src/widgets/list/`) shows items as the same column of widgets, from its source
(**A source** or **From URL**; **None**: no items). Each item widget is a real widget (Image, Text, Button), rendered by the same
code as on a page, so bindings and the hide rule work as anywhere.

```json
{
  "type": "list",
  "source": { "mode": "all", "from": "people" },
  "config": { "template": "preset:card", "arrangement": "grid", "columns": "3", "gap": 2 }
}
```

A List is only its items: a heading is a Text widget and a See all a Button widget placed next
to it. `ewcms check` warns about a leftover `heading`, `config.seeAll` or `config.properties`.

## Presets

`config.template`, `presets.js`: **Card** (`preset:card`: image, title, facts), **Plain**
(image, title, long text, a View button), **Panel** (a big image with its title and image count
over it), **Row** (a small image, the title, the facts on the right), **Image**
(`preset:image`: an image only). Facts are the source's `list: true` properties (`·` between
them); Panel's count is `{images}`. The presets are style values only (`PRESET_STYLES` in
`src/widgets/list/item-style.js`).

**Which properties a preset shows:** each role the property of its own name, when its type
fits: **Title** the schema's title property, **Image** `image`, **Text** `body`. Nothing is
guessed: a role the source has nothing for is left out (a source whose image is `cover` shows
Card without an image). To show other names, **Duplicate** the template and point its parts at
them (`{cover}`). Picking **Row** sets **Columns** to `"1"`; the others default to `"3"`.

## Item templates

`content/templates/tpl-<id>.json`: site-wide, used by every language.

```json
{
  "version": 1,
  "kind": "template",
  "name": "People card",
  "basedOn": "preset:card",
  "clickable": true,
  "preview": { "from": "people", "columns": 3 },
  "sections": [
    {
      "id": "sec-card",
      "widgets": [
        {
          "id": "wdg-phot",
          "type": "image",
          "role": "image",
          "src": [{ "property": "cover" }],
          "size": "aspect",
          "aspect": "4:5",
          "layout": { "base": { "col": 1, "span": 120, "row": 1, "rows": 150 } }
        }
      ]
    }
  ]
}
```

- A template is **one section**: its widgets at `/sections/0/widgets`, as a page section's, so
  every editor path a page uses works for it. That section has only `id`, `height` (`"auto"`,
  the default, or `"custom"` with `rows.min`: every item at least that many rows, on a phone
  half) and `widgets`.
- Top level: `name` (the Template picker's name), `clickable` (`false`: the item is no link to
  its page; left out: true; **Whole item clickable**), `preview` (the template editor's only:
  `from`, the sample item's source, and `columns` 1–6), `basedOn` (a note of where it came
  from) and `style` (below).
- A template's Text has one line; a second line is a Text of its own, placed on the grid.
- `role` names a widget's place in the item (`.li__<role>`); a button's `"itemLink": true`
  opens the item's page.
- A List picks one with `config.template: "tpl-<id>"` (the **Template** picker lists the
  presets, then the site's templates). A List pointing at a missing template warns and shows
  Card.
- **Duplicate** (next to the picker) copies the picked preset or template into a new `tpl-`
  file (the dev server's `POST /__editor/templates`: Save never creates files) and points the
  List at it. A copied facts line keeps `"join": " · "`: the separator goes only between facts
  with a value.

## The template grid

`src/widgets/list/item-grid.js`, `item-grid-render.js`: each item is a grid of its own, as a
page's section (`.sec.sec--item`, 120 columns, 60 on a phone), and its widgets are placed as
page widgets are, with the same keys: `id`, `layout.base` (`col`, `span`, `row`, `rows`,
`link`), `layout.phone`, `size` and `layer` (`src/client/modules/rows.js` flows it with the
page; `data-tw` names a widget).

- **Auto height**, as on a page: a text grows with its content and pushes the widgets that
  follow it down. Nothing is cut: no ellipsis.
- **On a phone**: the widget's own `layout.phone`, else its desktop layout halved.
- **Hide** leaves a widget out as on a page: the widgets that follow it move up.
- No shift: the script sets the measured rows under the page's first paint; before it, an
  item's cell is `100cqw / 120`.

## The template editor

**Templates** (an area) lists every `content/templates/tpl-*.json`; opening one works like
opening a page. **Edit template** next to a List's Template picker jumps to it. The preview
(`/__template/<id>/`, never built) shows the template as a List of one sample item (the first
of its `preview.from`, else a sample item), as wide as in a List of `preview.columns`.

- **Widgets**: a section card of its widgets. **Add widget** offers the types a template can
  hold (text, image, button, list, summary and details). A selected widget shows its two tabs:
  **Content** (its text size in the preview, under 11 px a warning; its **Role**; the type's
  fields; **Remove widget**) and **Layout** (height, Layer, Follows, content box, placement; an inner List's Arrangement, Columns and gap). The widgets are dragged,
  resized and linked on the preview grid exactly as a page's, and in the phone preview a drag
  edits the phone areas. Only in the template's own editor: on a page a List is one widget. A
  clickable item takes no pointer in arrange mode; its widgets are found by pointer position
  (`lib/template-hit.js`).
- **Template settings** (the gear at the end of the template's header, or on its Templates row): **Name**, **Whole item clickable**. **Columns** (the preview's only) sits above the preview.

Save writes the template file; every List using it shows the change.

## Built-in properties of a List item

- **{number}**: its place in the List as shown: "01", "02" … "99", then "100". An item's own
  `number` wins.
- **{back}**: the page around it, else the page of all of its source. An item's own `back`
  wins. Bind a button's link to it.
- **{credit}, {creditUrl}**: the credit of the item's first image, from `images.json`
  ("Image: Name / Unsplash") and its `source` link.

## Arrangement

Layout tab: **Grid** or **Carousel** (`config.arrangement`: `"grid"` default | `"carousel"`).

- **Grid**: `columns` `"1"`–`"6"` (2 on a tablet, 1 on a phone). Arrow keys, Home and End move
  between items.
- **Space between items** (`gap`): whole cells of the grid the List sits on, 0–24, rendered as
  `gap: calc(n * var(--cell))`; 0 (left out) puts items side by side. The item's own cell is
  `100cqw / 120`, so a template scales to any width.
- **Phone columns** (`config.phoneColumns`: `"1"` default | `"2"` | `"3"`): in the editor's
  phone view the Columns row shows **Phone columns** and sets this key; the desktop's
  `columns` stays.
- **Click to enlarge** (`config.enlarge`: `false` default | `true`; shown only with Grid):
  clicking an item's `image` opens it large in a dialog over the page, the Carousel's own
  viewer (arrows, ← →, swipe; no thumbnails); Escape or **Close** shuts it and focus goes back
  to the photo. An item without an image isn't clickable; without JavaScript it stays a plain
  grid. Checks: refused with Carousel, on an inner List, and when the template's items link
  (a site template: set `"clickable": false` in it; a preset that links: use `preset:image`)
  or open.

**Carousel** (`src/widgets/list/carousel.js`, `carousel-client.js`): the items one at a time in
a fixed slide box. Its rows show only with Carousel:

| Key          | Values (default first)                     | Row                                 |
| ------------ | ------------------------------------------ | ----------------------------------- |
| `counter`    | `true` / `false`                           | **Counter** "01 / 08"               |
| `thumbnails` | `"images"` / `"numbers"` / `"none"`        | **Thumbnails**                      |
| `arrows`     | `true` / `false`                           | **Arrows**                          |
| `credit`     | `true` / `false`                           | **Credit**                          |
| `slideRatio` | `"auto"` / `"4/5"` / `"3/2"` / `"16/9"`    | **Slide ratio** (auto: the tallest) |
| `alsoGrid`   | `false` / `true`                           | **Also as a grid**                  |
| `deepLink`   | `false` / `true`                           | **Open slide from #n**              |
| `visible`    | whole number, 1 or more (1)                | **Visible slides**                  |
| `visiblePhone` | whole number, 1 or more (1)              | **Phone visible slides**            |

With `visible` or `visiblePhone` above 1 the slides sit side by side in a track, that many
at once, with the List's `gap` between them; the arrows, keys, swipe and wheel move by one
item, and near the end the track stops at the last item. Both left out or 1: one slide at a
time, as before. The stage carries `data-car-many` and `--car-visible` /
`--car-visible-phone` only then. The Click to enlarge viewer always shows one photo.

Accessibility: `aria-roledescription="carousel"`, each slide `aria-label="3 of 8"`, hidden
slides `inert`, the current thumbnail `aria-current`, the counter `aria-live="polite"`. Keys
only while it has focus: ← →, Home / End, G the grid (with `alsoGrid`). Swipe and a sideways
wheel too. Reduced motion: no fade. Checks: carousel keys with Grid are refused; one
deep-linked List per page; no carousel inside a carousel; a template whose items open can't be
a carousel.

## Summary and details

`"type": "details"` (`src/widgets/list/details.js`, template-only): an item that opens. The
template is the **summary** (always shown); the `details` widget sits on its grid where the
+/× goes and names the **details' template**, shown below once opened, filled from the same
item.

| Key                       | Values (default first)                   | Row                        |
| ------------------------- | ---------------------------------------- | -------------------------- |
| `config.template`         | a template id (`tpl-…`)                  | **Details template**       |
| `config.several`          | `false` / `true`                         | **Several open at once**   |
| `config.icon`             | `"plus"` / `"none"`                      | **Icon**                   |
| `config.screenReaderName` | parts (left out: what the summary shows) | **Screen reader name**     |
| `config.open`             | `"none"` / `"first"`                     | **First item open**        |

Its place is a widget's (`layout`, `layer`, `size`): a Rows +/× makes every item at least that
tall. `#<id>` in the page URL opens that item. The summary is the item's button
(`role="button"`, `aria-expanded`, `aria-controls`); the details a `region`, `inert` while
closed. Click, Enter or Space toggles; Esc closes and returns focus. The details open with
their grid row (`0fr` → `1fr`) and fade in, so nothing is measured.

Rules (`ewcms check`, Save): one per template; not with Link; no button in the summary; the
details' template exists and has no Summary and details of its own; not in an inner List's
template, nor a carousel's.

## Nested Lists

A template can hold a `list` widget, an inner List filled per item (**Add list** in the
template editor). Its `source`:

| `source`                                                                                                                  | Items                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `{ "mode": "property", "property": "images" }`                                                                            | each entry of a list property of the outer item              |
| `{ "mode": "match", "from": "shoots", "where": { "op": "and", "rules": [{ "property": "person", "parent": "id" }] } }` | that source's items whose `person` is the outer item's `id` |
| `{ "mode": "all", "from": "places" }` / `{ "mode": "item", … }`                                                           | a fixed source, as on a page                                 |

Its settings are `template`, `columns` and `gap`. Its widgets reach the outer item with
`{ "property": "title", "of": "parent" }` (the chip `{parent: title}`). Two levels at most: an
inner List's template can't hold a List, and a template can't lead back to itself
(`ewcms check` and Save reject both). These source forms are for an inner List only.

## Item style

A template's `style` (template editor **Style** tab), over the theme's `--item-*` tokens. Every
key is optional; **Theme** leaves the key out. Sizes are px on the 4px grid:

| Key             | Values                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------- |
| `imageRatio`    | `"1/1"`, `"4/5"`, `"4/3"`, `"3/2"`, `"16/9"`, `"auto"`                                       |
| `imageFit`      | `"fill"` (cropped), `"fit"` (all of it)                                                     |
| `imagePlacement`| `"above"`, `"beside"`                                                                       |
| `radius`        | 0, 4, 8, 12, 16, 24                                                                         |
| `border`        | `"none"`, `"line"`, `"strong"`, `"bottom"`                                                  |
| `padding`       | 0, 8, 12, 16, 24, 32                                                                        |
| `spacing`       | 0, 4, 8, 12, 16, 24                                                                         |
| `textOverImage` | `"none"`, `"bottom"`                                                                        |
| `hoverEffect`   | `"none"`, `"accent"`, `"zoom"`, `"shift"`, `"lift"`                                         |
| `align`         | `"start"`, `"center"`, `"end"`                                                              |

A border is an inset box-shadow ring, so it never shifts the layout. An item's fill is not a
style key: it is the Background its template sets in `content/theme.json`
(`roleColors.<theme>.templates.<id>.background`). `ewcms check` and Save reject an unknown key
or value.

## When a value is missing

`config.missing` on every widget with a source: a page widget's Content tab has the **Hide when
missing** switch (on: `"hide"`, the default, omitted; off: `"show"`). Hide leaves the widget out
of the published page when every property it shows is empty and has no default; **Show empty**
keeps it empty so neighbours line up. A List's item
widgets inherit the List's choice unless they set their own (in a template: **Inherit**). The
editor dims the widget and tags it **Hidden on the page** or **Empty on the page**.

- `config.needs` (a list of property names) is still honoured where it is in content: with Hide
  the widget is also left out when one of them is empty. Not offered in the editor.
- A **button** is left out when its link or its label is empty. A property goes in the link as
  `[{ "property": "url" }]`; `{ "href": [{ "property": "url" }] }` is refused.
- For hiding, `false` is empty too.

## From a source

The Content tab's **Source** control offers **From URL**, **A source** and **None**. There is no
Custom: a List's items always come from a source, so make one in the editor (**A source** on a
List, or Sources in Areas) to add items. The order is the source's: drag its items in Sources to
change it. No items: "Nothing here yet.". A leftover `config.custom` or `config.items` is rejected
by `ewcms check`.

**Show only** some items of the source: `"config": { "showOnly": { "property": "role", "value": "Designer" } }`
keeps the items whose property has that value (one condition; `src/widgets/list/show-only.js`).
A `where` in an `all` source is refused and points here.

**Panel count and link:** a source with a `count` property shows it (with its `unit` after it)
instead of {images}. A source without a `[param]` page: an item's `link` property (type link) is
the item's link.

**Look:** items use the theme's `--item-*` tokens (`theme/tokens.scss`), so a theme restyles
every List at once.
