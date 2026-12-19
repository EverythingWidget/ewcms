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
  - `custom`: at least `rows.min` rows (1–999), widgets placed from the top; never shorter than
    its content. Phones can have `phone.height` of their own (editor's phone preview only);
    unset, the desktop's. A custom phone height uses `phone.rows.min`, else half the desktop
    rows, rounded up.
  - a **minimum** with the rows centred: `auto` (default: its content), `third`, `half`, `full`
    (`min-height` 33.333svh / 50svh / 100svh). Its rows run down to its lowest widget and are
    centred vertically when the section is taller.
- **Width**: `contained` (inside the side margins, `--pad`) or `full`.
- **Off**: `enabled: false`: the public page leaves it out, the editor's preview renders it
  hidden.
- **Space below** (`spaceBelow`, 0–999 grid rows, default 0): padding under the section,
  that many of its cells, the same count on phones (`--space-below`, `_layout.scss`). Use it
  for room under a coloured section or above the footer instead of a spacer widget.
- **No space above of its own**: the space between sections is the site's (below). More above
  one section is empty rows.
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
widgets overlap; `z` is refused), `size` and an optional `motion`
([animations](animations.md)).

**Size** (`size`): `auto` (default: as tall as its content), `aspect` (its width × `aspect`: a
preset from `ASPECT_PRESETS` in `src/render/layout/index.js` or any `"w:h"`; images fill it,
cropped) or `rows` (exactly `layout.base.rows`). Only `aspect` and `rows` widgets store `rows`.

**Layout** (`layout`, `src/render/layout/grid.js`): `{ "base": { col, span, row, rows?, link? },
"phone"?: { … } | null }`. `base`: first column 1–120, columns (`span`; the Layout tab calls it **Width**), first row (without a layout:
full width in row 1; a follower has none) and its `link`. `phone`: only what changes on phones; `null`: hidden on
phones.

**Show on** (bottom of the Layout tab): optional top-level `showOn` on a widget, `"desktop"` or
`"phone"`; omitted means all views. `"desktop"` (or the older `layout.phone: null`) adds
`wgt--m-hidden`, `"phone"` adds `wgt--d-hidden`; each is `display: none` on the other view. A
hidden widget takes no rows there: row flow, phone stacking and the overlap check skip it. Editing
Show on writes or clears `showOn` and drops a `layout.phone: null`.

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

Below 760px every section is a **60-column** square grid (`--cell` = width / 60). Widgets
without a phone layout of their own **stack** there, full width, in reading order (their desktop
top, then left), each following the one before with 4 rows between them (`grid.js`
`phoneStack`). A widget with its own `layout.phone` (an area or a phone link set in the phone
view) keeps it and stays out of that stack. Where that order is wrong (two desktop columns of
buttons interleave), give each widget its own full-width phone area linked to the one before
it, in the order wanted ([agents.md](agents.md#header-and-footer)).

`ewcms check` warns when two widgets overlap (`src/render/layout/overlap.js`), on phones only
between widgets with their own phone area: the stack's heights are measured.

## Text sizes

By default each line of a Text widget has its style's normal size (`_text.scss`). One thing changes
that, live (`src/client/modules/fit.js`):

- **Full-width line**, a line's `"fit": true` (`[data-fit]`): that line alone fills the widget's
  width, on one line. It starts from its style's size in cells (`--ts-<style>`).
A type opts in through its definition: `fitWidth: true` (the Text widget).
In the editor: the toolbar's **Full-width line** icon.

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
(what its type supports: Size (Rows: Auto or a fixed number, or Aspect ratio), Position, what it follows, the **Content
box**, Placement, Layer; `src/editor/lib/widget-layout.js` `layoutParts`). Settings marked
`tab: 'layout'` in a definition show in Layout (`layoutOptions()`). The Content box is
**Contain / Cover** on an image and **Fit / Fill** on a button (saved as `box`: `fit` / `fill`).

## CSS

Positions are CSS variables on the elements (`--rows --mrows` on a section; its height preset a
class `.sec--h-third`, `.sec--h-half`, `.sec--h-full`, `.sec--h-custom`; `--c --s --r --rs --z
--ar --tk` and `--mc --ms --mr --mrs` on a widget), links as `data-link` / `data-mlink`, size
as classes (`.wgt--aspect`, `.wgt--auto`), laid out by
`src/client/styles/_layout.scss`. Widgets and sections carry no outer spacing: empty rows are
the space.

## Validation

Save and the build check ids, enums, whole numbers, a widget ending by column 120 (60 on the
phone), links within their section without loops, no widget `scale` (Shrink to fit is gone) (a widget's
`fit` is refused: it is a line's), type scale min not over max, no id twice on a page, section
names, and each widget against its type. An unknown widget type logs a build warning and is
skipped. Keys that are gone (`sectionSpace` on a section, a section's `aspect` / `spacing` /
`mobile` / `rows` / `align`) are reported by `ewcms check`.

## Section divider

A section can end in a shaped bottom edge, saved on the section next to `background`:
`"divider": { "shape": "wave", "height": 3, "repeats": 6 }` (`src/render/layout/divider.js`).
`shape` is `wave`, `curve`, `slant`, `scallop`, `jagged`, `pointed`, `rounded` or `corners`;
left out, the edge stays straight. `height` is whole rows from 1 (default 3), `repeats` how many
times the shape repeats across the section on a desktop (whole number from 1, default 6). A phone
shows `max(1, round(repeats / 2))` repeats, so each keeps its desktop proportions. The repeats are
stretched so a whole number fills the width. `corners` ignores `repeats` and rounds the bottom-left
and bottom-right corners with CSS `border-radius` equal to `height` rows, so the corners stay true
circular quarter-circles at any screen width.

`height` adds that many rows below the section's content, after its `spaceBelow`, so the
divider never overlaps the content. For masked shapes, the section draws the shape itself in that
added band: its bottom band is masked so the section background forms the shape: the mask keeps
the side of the band that joins the section and leaves the other side open to what is behind. For
`corners`, CSS bottom corner radii shape the band without a stretched SVG mask. The section below
is pulled up behind the band, so its own background shows through the shape; its content stays
where it was. When nothing follows, including an empty footer, what is behind the page shows
through, so the last section shows its divider too. Colours come from the backgrounds. Defaults are
left out.

In the editor: section popup, **Divider** tab, beside Layout and Style. A **Divider** switch turns
the divider on or off (turning it off removes `divider`). When on, a 4×2 grid shows the 8 shape
tiles: Wave, Curve, Slant, Scallop, Jagged, Pointed, Rounded, Corners, followed by **Height (rows)**
and **Repeats** (**Repeats** is hidden when **Corners** is picked).
Works on page, footer and synced sections; a synced reference on a page stores no divider.
