# Widgets

## The registry

The widget types live in **one registry**, `src/widgets/` (`index.js` explains the shape): the
build renders with it, and the editor reads it for each widget's settings and config and for
**Add widget**. Built-in types (`src/widgets/<type>/index.js`, always on): `text`, `image`,
`map`, `video`, `embed`, `button`, `form`, `hero`, `list`. `details` (Summary and details) is
template-only. A type is `{ type, label, icon, settings, config, defaults, renderOnChange,
render(data, ctx, widget) }`; `list` makes it show a list of items, `item` skips the widget
when it has no item. A widget's content sits next to its type; how it works sits under
`config` (`enabled: false` leaves it out of the public page, the editor's preview keeps it
hidden).

| Type     | What                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `text`   | rich text: `body` lines (below); `place` top to bottom (`top` / `center` / `bottom`)                                                    |
| `image`  | one image (`src`) with an optional `caption`; in an Aspect or Rows widget its `box` (`fill` / `fit`) and `place` (one of nine)          |
| `button` | `label`; config `link` ([links](links.md)), `textOverflow` (`clip` default / `wrap`), `box` (`fit` / `fill`) and `place`               |
| `form`   | a contact form ([contact form](contact-form.md))                                                                                      |
| `hero`   | the home hero: `title` (one word per line), `eyebrow`, `body`, scattered `images` (`x/y/w` in %, `phone`, `depth`, `layer`)           |
| `list`   | a list of items, each with a template ([list widget](list-widget.md))                                                                 |
| `map`, `video`, `embed` | [embeds](embeds-and-cookie-banner.md)                                                                                  |

**Text widget** (`src/render/text.js`): `body` is a list of lines `{ style, list?, text: [runs] }`;
a style (title, heading, subheading, statement, paragraph, label, small) is a whole line's.
Runs: `{ t, marks?: ["b","i"], link? }` text, `{ property, format? }` an item's property. The
page's title is its first Text widget's title line. A line with `"list": "bullet" | "number"` is
a list item: a run of items with the same list is one `<ul>` / `<ol class="ts-list">`. Edited
only in the preview (double-click): the toolbar's style, Fit, list buttons, B, I, link and
+ Property act on the caret's line or the selection. Typing `- `, `* ` or `1. ` at a line's
start makes it an item; Enter continues the list, Enter on an empty item ends it. Pasted HTML
lists become list lines.

**Animations:** a widget's `motion` picks its animation; a new widget gets its type's default
from the registry (text `lines-up`, image `image-reveal`). See [animations](animations.md).

**A new built-in type:** add it to a file in `src/widgets/` and to `BUILTIN_WIDGETS` in
`index.js`, with its styles.

## Custom widgets

A site can add its own widgets: a folder with an `index.js`, listed in `ewcms.config.mjs`:

```js
export default { widgets: ['./widgets/quote'] };
```

```
widgets/quote/
  index.js     the definition (default export), required
  style.scss   its look, optional: bundled with the site's CSS
  client.js    optional: `export default (el) => cleanup?`, run on each `.wgt--quote` on a page
```

```js
import { html, esc, lines } from '#widget-api'; // the core's render helpers

export default {
  type: 'quote', // a-z, 0-9, -; not a built-in's
  label: 'Quote',
  icon: 'quote-left', // Font Awesome name
  line: 'A pull quote and who said it', // the Add widget modal's description
  settings: [{ key: 'quote', label: 'Quote', type: 'multiline' }],
  renderOnChange: ['quote', 'config.size'],
  config: [{ key: 'size', label: 'Size', type: 'select', options: [['', 'Normal'], ['large', 'Large']] }],
  defaults: { quote: 'Something worth repeating.', config: {} },
  check: (w) => [], // optional: extra content problems
  warn: (w) => [], // optional: things ewcms check tells without failing
  render: (data, ctx, widget) => html`<blockquote ${widget.ed('quote', 'multiline')}>${lines(data.quote)}</blockquote>`,
};
```

The registry (`registerWidgets` in `src/widgets/index.js`) adds it next to the built-ins for the
prerender, validation and, through `virtual:site-widgets`, the editor.

**`renderOnChange` is required:** the keys whose change needs new HTML (a setting's key, or
`config.<key>`); the editor then renders the section itself, in the browser, so a widget's
`render` must not need Node (no `node:fs`). `[]` is valid: nothing re-renders. A type with no list is not registered: it
is not in Add widget, and the console warns. An instance already on a page is skipped when the
site is built, like an unknown type.

`widget.ed(key)` marks the element that shows a field: the preview shows it as it is typed, and a
double click there opens that field. Only a Text widget's body is edited in place
(`widget.ed('body', 'rich', { inline: true })`). `widget.top` is true in the page's first
section (load its images at once: `img(ctx, src, { priority: widget.top })`). A bad definition
or a built-in's type stops the build and dev server. Example and tests: `test/fixtures/site-b`,
`test/site-widgets.test.mjs`. After editing a widget's `index.js`, restart `bun run dev`.

## Widget sources

Which items a widget shows is its `source` (`src/render/layout/source.js`); no `source` is
**None** (the widget's own texts):

```json
{ "mode": "item", "from": "people", "id": "noor-vermeer" }
{ "mode": "all", "from": "people" }
{ "mode": "url", "where": { "op": "and", "rules": [{ "param": "person", "property": "person" }] } }
```

- **Item** (one-item widgets: text, image, …): one picked item. **All** (List): every item, in
  the source's order.
- **From URL** (any widget, on a `[param]` page): the items of the page route's `source`
  ([pages and URLs](pages-and-urls.md)) that match the page's URL; the widget names no list
  of its own, so its editor has no Source list card. Every
  param of the slug has a row: the source property it matches (`where.rules`, `{ param,
  property }`); a param with no rule is **Any**. `id` is the item's id (its one key, the URL part); any other property
  its value slugified (`Noor Vermeer` → `noor-vermeer`); a property holding the id of the
  param's item matches too. A new row defaults to the property of the same name, else `id`.
- **One query:** `query(list, where, params)` in `src/render/query.js`, used by the build, the
  preview and the editor. Rules can be groups (`{ op: "and" | "or", rules }`).
- **The main widget** of a `[param]` page (`"main": "<widget id>"`) decides which pages are
  built (`src/render/routes.js`): one page per value of its own param's property among the
  matching items of the route's source. It must be From URL with a property for every param. If it can't decide, the
  page still saves, builds no pages and the build warns
  (`No pages are built: [year] matches no property`); the editor shows the same line.
- **Checks:** `validate.js` checks the shape; `bindingProblems()` that the source is a list (From
  URL: the route check, `ewcms check`, says when the route's source is missing).

## Properties

Any text, long text, image or link setting of a widget with a source (and a link in its config)
can show **properties** of a **source item** as **elements** (`src/render/layout/elements.js`,
`src/render/layout/bindings.js`):

```json
{
  "type": "button",
  "label": [{ "property": "role", "default": "Model" }, { "t": " in Amsterdam" }],
  "config": { "link": [{ "property": "id" }] },
  "source": { "mode": "item", "from": "people", "id": "noor-vermeer" }
}
```

- **None** (no property picked): a plain string. **Elements:** a list of `{ "t": "<text>" }` and
  `{ "property": "<name>", "format"?: "… {value} …", "default"?: <value> }` with at least one
  property.
- **Default:** a property element's `default` (a value of its setting's type: a text, an image
  path, a link, a list of image paths) shows when the item's property is empty. A Text
  widget's lines hold the same `{ property }` runs.
- **One property alone** is the item's whole value. Its type must fit the setting's
  (`PROPERTY_FITS` in `src/render/property-types.js`). Only text settings mix text and properties.
- **A name** is a property of the item (when the schema has it, never a source of the same
  name); a name that isn't one but is a source's id is that source's list, shown as its length
  (`{people}`: "12"). A name that is neither is an error. On a List (and the widgets inside its
  items) `{items}` is the List's own items; an item property `items` wins, then a source
  `items`.
- **`{value}`** is only the placeholder of a `format`. **Typed:** `{name}` is a property, `{{`
  a literal `{` and `}}` a literal `}`.
- **The item:** the first item of the widget's source: the one picked, or the first matching
  the page's URL.
- **Empty:** a property the item doesn't have or has empty (`null`, `""`; `0` and `[]` are
  values) shows its default; with no default its element is empty. When every property element
  of a widget is empty and has no default, **Hide when missing** (on by default; off is
  `"config": { "missing": "show" }`) leaves it out of the site; off keeps it. The editor shows it
  dimmed with a tag.
- **Rendering:** one resolver, `resolveWidget()` (`src/render/layout/index.js`), swaps the
  values in before every widget renders.
- **Checks:** Save and the build check the shape (old `{ "bind" }`, `{ "field" }` and Text
  `{ "count" }` shapes are errors that say what to write), and `bindingProblems()` checks
  names, types and sources. An item that isn't in its source is a build warning.
- **In the editor:** property values aren't typed in the preview; a click selects them and opens
  their widget. The widget's Content tab starts with its **Source** (`WidgetSource.svelte`):
  From URL, Item / All, None, the item selector, on From URL a row per param, and on a `[param]`
  page the **Main widget** switch. With **Source None** every field is a plain input: no
  property picker and no Hide when missing. With a source (or a Custom List's own items) every
  field that can show a property has a picker at the end of its label row: **None**, a fitting
  property, **Count of a source**, **Text with properties**. With one property picked, the field's
  own input stays: its value is the default ("Default: used when {cover} is empty"). Every widget
  with a source ends with the **Hide when missing** switch.
