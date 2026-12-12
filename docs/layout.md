# Layout

Every page is an ordered list of **sections**, `sections` in its file, and every section is a
grid of **widgets** (`src/render/layout/`):

```json
{
  "id": "sec-k3x9",
  "name": "Our people",
  "height": "half",
  "widgets": [
    {
      "id": "wdg-2fq0",
      "type": "image",
      "src": "people/noor/01.jpg",
      "size": "aspect",
      "aspect": "4:5",
      "layout": { "base": { "col": 61, "span": 60, "row": 4, "rows": 20 } },
      "layer": 1
    },
    {
      "id": "wdg-c4pt",
      "type": "text",
      "body": [{ "style": "title", "fit": true, "text": [{ "t": "Noor, Amsterdam 2026" }] }],
      "layout": {
        "base": { "col": 61, "span": 40, "link": { "to": "wdg-2fq0", "gap": 1 } },
        "phone": null
      },
      "scale": true
    }
  ]
}
```

## The grid

**120 columns** and **real rows**, all one size, `--cell`, so every cell is square, with no
gaps either way (leave empty cells between widgets for a gutter). `src/client/modules/rows.js`
measures each section's content width and sets `--cell` = width / 120 on it, floored to 1/64px,
and keeps it current (ResizeObserver, window resize). Before that runs (and without JS)
`_layout.scss` uses `calc((100vw - 2 * var(--pad)) / 120)`. No container query units: a size
container would trap fixed and fullscreen widgets. Rows never grow: a widget whose content
needs more spans more rows (see Real rows). On phones the grid has **60 columns**.

A page has no grid setting (a `grid` key is refused).

**The navbar:** a page's first section starts at the very top of the page (its background runs
behind the fixed header), but its grid starts below it: row 1 begins at the navbar's bottom
edge (`padding-top: var(--nav-h)`). `--nav-h` is the header's real height, measured by
`src/client/modules/navbar.js`; before that `--header-h` ([menu](menu-and-footer.md)).

## Sections

- **Height** (`height`):
  - `custom`: exactly `rows.min` rows (1–999), widgets placed from the top; never shorter than
    its content. Phones can have `phone.height` of their own (editor's phone preview only);
    unset, the desktop's. A custom phone height uses `phone.rows.min`, else half the desktop
    rows, rounded up.
  - a **minimum** with the rows centred: `auto` (default: its content), `third`, `half`, `full`
    (`min-height` 33.333svh / 50svh / 100svh). Its rows run down to its lowest widget and are
    centred vertically when the section is taller.
- **Width**: `contained` (inside the side margins, `--pad`) or `full`.
- **Off**: `enabled: false`: the public page leaves it out, the editor's preview renders it
  hidden.
- **No space of its own** above or below: the space between sections is the site's (below).
  More above one section is empty rows.
- **Background image** (`"background": { "image": "places/x/01.jpg", "size": "contain",
"shade": 30, "place": "left top" }`, section pop-up Style tab;
  `src/render/layout/background.js`): `size` is `cover` (default), `contain` or `repeat` (tiles
  of `tile` % of the width, 5–100, default 25). `shade` (0–100, default 50) veils it with the
  section's role Background (`color-mix`, so widgets keep full strength). `place` is one of
  nine places, default `center`. Defaults, and a background without an image, are left out.
- **Name (anchor):** optional `name`, slugified into the section's HTML `id` (`"Our People"` →
  `id="our-people"`). It lands below the fixed header (`scroll-margin-top: var(--header-h)`);
  `src/client/modules/anchors.js` keeps it in place while the layout above settles. The slug
  must start with a letter, not be one of the page's own ids (`main`, `portal`,
  `page-curtains`, `theme-vars`, `phone-menu`) and be unique on the page; a clash with another
  rendered id is a build warning (`[anchors]`).

**Space between sections** (`content/theme.json` `"layout": { "sectionSpace": 8,
"sectionSpacePhone": 4 }`, Theme › Layout, 0–999 grid rows): padding above every section, that
many cells, except the first visible one of a page; the first footer section uses it too.
Unset or 0: none. An unset `sectionSpacePhone` is the desktop count.

**Contained width** (`content/theme.json` `"layout": { "containedCols": 115 }`, Theme › Layout,
60–120): a contained section is that many columns of the full-width cell wide, centred, never
nearer the edges than `--pad`. Its content is still the 120-column grid with smaller cells, so
widgets keep their columns. Default 115. On the page it is `--contain` on `:root`, read by
`_layout.scss` (`--cpad`); `src/render/layout/contain.js`.

## Widgets

A widget has its `type` and content, `layout`, `layer` (a whole number: higher in front when
widgets overlap; `z` is refused), `size`, `scale` (Text widgets) and an optional `motion`
([animations](animations.md)).

**Size** (`size`): `auto` (default: as tall as its content), `aspect` (its width × `aspect`: a
preset from `ASPECT_PRESETS` in `src/render/layout/index.js` or any `"w:h"`; images fill it,
cropped) or `rows` (exactly `layout.base.rows`). Only `aspect` and `rows` widgets store `rows`.

**Layout** (`layout`, `src/render/layout/grid.js`): `{ "base": { col, span, row, rows?, link? },
"phone"?: { … } | null }`. `base`: first column 1–120, columns, first row (without a layout:
full width in row 1; a follower has none) and its `link`. `phone`: only what changes on phones; `null`: hidden on
phones.

## Free widgets and links

Widgets are **free**: each stays at its stored row whatever the widgets above it do, and
widgets may overlap (`layer` orders them). A widget can **follow** another widget of its
section, `layout.base.link` = `{ "to": "wdg-2fq0", "gap": 1 }`: its top is that widget's bottom
plus `gap` cells (negative: they overlap). When the leader grows or shrinks, its followers move
with it. A follower stores **only its link and gap, never a `row`** (desktop and phone alike; a
phone follower's area may omit `row` too), so moving a leader writes nothing to its followers and
a desktop edit never touches phone rows. A `row` found on a follower is ignored and dropped on the
next save. Detach (and removing a leader) saves the widget's current row at that moment, so it
doesn't move, on desktop and on phones alike, whichever view the preview shows. One leader per widget, any number of followers, chains; no loops and no links to
another section (validation rejects both).

A new widget starts out following the widget it lands flush under; with nothing flush above it,
it is free. The editor writes a gap-0 link when a widget is added, placed or resized flush under
another, never when a page is loaded (`src/render/layout/auto-follow.js`).

## Real rows

`src/render/layout/flow.js`, applied by `src/client/modules/rows.js`: every auto or aspect
widget is measured and spans the whole rows it needs. Then links are resolved, leaders before
followers: a follower's first row is its leader's last row + 1 + gap (at least row 1); free
widgets stay at their stored row. The section has the rows its lowest widget reaches. It runs
with the `--cell` pass: on mount, on resize, when a widget's content changes size and when the
editor changes a layout. It sets `--fr` / `--frs` on widgets and `--frows` on the section, over
the stored `--r` / `--rs` / `--rows`. Links reach the page as `data-link="<id> <gap>"` and
`data-mlink` (phone). Without JavaScript the same links are resolved from the stored heights
(`settledAreas` in `src/render/layout/links.js`), so the page is close before it is measured.

## Phones

Below 760px every section is a **60-column** square grid (`--cell` = width / 60). Nothing
stacks: a widget without a phone area shows its **desktop area halved** (columns and rows,
`grid.js` `halfArea`), and its desktop link comes along with the gap halved. Its own
`layout.phone` overrides that, with its own phone link. 60 is half of 120, so halving is exact.

## Text sizes

By default each line of a Text widget has its style's normal size (`_text.scss`). Two things
change that, both live (`src/client/modules/fit.js`):

- **Full-width line**, a line's `"fit": true` (`[data-fit]`): that line alone fills the widget's
  width, on one line. It starts from its style's size in cells (`--ts-<style>`).
- **Shrink to fit**, the widget's `"scale": true` (off by default; `.wgt--scale`): the whole
  text is laid out at its normal sizes, then scaled down as one to fit the widget's width and,
  with a fixed height, its height. Shrink only.

A type opts in through its definition: `fitWidth: true`, `scaleToFit: true` (the Text widget).
In the editor: the toolbar's **Full-width line** icon and the **Shrink to fit** switch
(widget pop-up, Layout tab).

**Type scale** (`content/theme.json` `typography`, Theme › **Typography**;
`src/render/layout/type.js`): each style's size grows with the window between `min` and `max`
(px; equal: fixed), with a line height `line` (× the size):
`{ "heading": { "min": 38, "max": 104, "line": 0.92 } }`. Each left out is the theme's
(`--type-<style>-min`, `-max`, `-lh` in `theme/tokens.scss`, else the engine's `_tokens.scss`).
Defaults: title 72–250 / 0.82, heading 38–104 / 0.92, subheading 22–36 / 1.15, statement
30–72 / 1.06, paragraph 16 / 1.75, label 11 / 1.55, small 12 / 1.5. On a phone (≤ 480px) Title
and Heading take `--type-title-phone` (13vw) and `--type-heading-phone` (10vw), capped at their
max. **Preview** shows the type specimen (`/__type/`, dev only).

## The widget pop-up

Two tabs, the same for every widget: **Content** (source, settings, texts) and **Layout**
(what its type supports: Size Auto / Rows / Aspect, Layer, what it follows, the **Content
box**, Placement, Shrink to fit; `src/editor/widget-layout.js` `layoutParts`). Settings marked
`tab: 'layout'` in a definition show in Layout (`layoutOptions()`). The Content box is
**Contain / Cover** on an image and **Fit / Fill** on a button (saved as `box`: `fit` / `fill`).

## CSS

Positions are CSS variables on the elements (`--rows --mrows` on a section; its height preset a
class `.sec--h-third`, `.sec--h-half`, `.sec--h-full`, `.sec--h-custom`; `--c --s --r --rs --z
--ar --tk` and `--mc --ms --mr --mrs` on a widget), links as `data-link` / `data-mlink`, size
and scaled text as classes (`.wgt--aspect`, `.wgt--auto`, `.wgt--scale`), laid out by
`src/client/styles/_layout.scss`. Widgets and sections carry no outer spacing: empty rows are
the space.

## Validation

Save and the build check ids, enums, whole numbers, a widget ending by column 120 (60 on the
phone), links within their section without loops, `scale` on Text widgets only (a widget's
`fit` is refused: it is a line's), type scale min not over max, no id twice on a page, section
names, and each widget against its type. An unknown widget type logs a build warning and is
skipped. Keys that are gone (`sectionSpace` on a section, a section's `aspect` / `spacing` /
`mobile` / `rows` / `align`) are reported by `ewcms check`.
