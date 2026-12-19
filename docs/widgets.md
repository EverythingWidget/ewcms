# Widgets

## The registry

The widget types live in **one registry**, `src/widgets/` (the definition's keys are below): the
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
| `button` | `label`; config `link` ([links](links.md), with an optional `newTab`), `icon` (`none` default / `arrow` / `caret`, after the label), `textOverflow` (`clip` default / `wrap`), `box` (`fit` / `fill`) and `place`               |
| `form`   | a contact form ([contact form](contact-form.md))                                                                                      |
| `hero`   | the home hero: `title` (one word per line), `eyebrow`, `body`, scattered `images` (`x/y/w` in %, `phone`, `depth`, `layer`)           |
| `list`   | a list of items, each with a template ([list widget](list-widget.md))                                                                 |
| `map`   | a map of `address`: an address or a Google Maps link ([embeds](embeds-and-cookie-banner.md)) |
| `video`, `embed` | [embeds](embeds-and-cookie-banner.md)                                                                                  |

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

### A widget definition

A definition is the default export of the widget's `index.js` (`src/widgets/index.js` is the
registry; `widgetProblems()` there checks a definition). Paths below are from `src/`.

| Key | Meaning |
| --- | ------- |
| `type`, `label`, `icon`, `line` | its name in the content; its name and icon (Font Awesome, no `fa-`) in the editor; one line under the name in Add widget |
| `sketch`, `drawing` | the Add widget dialog's drawing: a type's name (or another's), and the shapes themselves (`WidgetsDialog.svelte`) |
| `placement` | optional `{ axes, box, fill, place, media }`: its content box's Fit / Fill and place (`render/layout/place.js`) |
| `fitWidth` | optional true: its text lines can each fill its width (a line's `fit`, `render/text.js`) |
| `size` | optional false: no Size (Auto / Rows / Aspect) |
| `settings` | its content settings, each one field in the editor: `[{ key, label, type?, width?, list?, item?, blank?, inPlace? }]`, see below |
| `renderOnChange` | **required** `[key]`: the keys whose change needs a new render of the widget (a setting's key, or `config.<key>`); `[]` is valid. Left out, the type is not registered |
| `config` | how it works (look, on/off): `[{ key, label, type, options?, empty?, inPlace?, default?, writeConfig? }]`; every widget also has `config.enabled` |
| `inTemplate` | optional `{ missing?, join?, fields? }`: what the Template editor offers in a List's item template; plus `check`, `source`, `keys` for `ewcms check` |
| `templateOnly` | optional true: only on an item template |
| `check(widget)`, `warn(widget)`, `unfinished(widget)`, `checkBindings(…)` | optional: more problems than the settings' types; things to tell without failing; problems only `ewcms check` refuses (a half-finished widget the editor may hold while you work: a button without its label); problems that need the whole content |
| `goneIfEmpty` | optional: values ('label', 'config.link') that, bound and empty, leave the widget out (`render/layout/missing.js`) |
| `templateOf(widget)` | optional: the item template it shows its items with |
| `hint` | optional: a line the editor shows first in its Content tab |
| `defaults` | a new widget of this type (Add widget) |
| `pageTitle(widget)` | optional: the page's title from this widget (`{ title }`), or null to ask the next widget (`render/content/routes.js`) |
| `list`, `item` | a list widget shows all its source's items (All / From URL / None); `item`: it needs an item, without one it is skipped (`render/layout/source.js`) |
| `noNesting`, `onePerTemplate`, `clearsClickable` | optional true: not offered in an item template inside another List; only one per item template; adding it turns off Whole item clickable |
| `render(data, ctx, widget)` | its HTML, one root element. `data`: its values with bound settings filled in; `widget`: `{ id, file, ed, source, items, item, index, indexOf }` |

**A setting** (`settings` row): `type` is `'text'` (default), `'multiline'`, `'words'`,
`'number'` or `'image'` (`render/content/property-types.js`). `width: 'half'` shares a row with the next
half setting. `list` makes it a list: a type for values, or `{ subkey: type }` for objects (a
subkey can be `'source'`, `'boolean'` or `{ type, label, width?, options? }`); `item` is a new
item of it. `check(value):` optional, problems beyond the type. `itemDefaults: { name, values }` are
an item's values never stored (left out when equal to the default, `render/theme/defaults.js`).
`fallback: 'site.name'` is what the render shows while the setting is left out. `blank: 'keep'`:
emptied, its element stays, so the editor writes an emptied value in place too. `inPlace: { after(el, value) }` runs in the preview after a typed value was written into the element. A
text, multi-line, words or number setting typed is written into its elements in place
(`editor/layout-sync.js patchTexts`); anything else renders the widget again.

**A config entry**: `type` is `'source'`, `'select'`, `'text'` or `'boolean'`. `inPlace` says how
the preview shows a changed value in place instead of rendering again
(`editor/widget-fields.js configStep`): `{ on, var }` sets a CSS variable on the element
matching `on`, `{ on, class, when }` toggles a class; `value(config)` is the value (default
`config[key]`). `default` is the value when the key is left out. `writeConfig(config, value)`
writes the whole config when the setting changes (a List's arrangement).

**An `inTemplate` row**: `[{ key, label, type?, properties?, options?, help?, disabled?, value?,
write?, structure?, replace?, empty?, editTemplate? }]`; `key` is the path under the widget
(`'src'`, `'config/link'`), `type` is `'text'`, `'boolean'`, `'select'` or `'match'`,
`properties: true` makes a parts field, `options` is `[[value, label]]` or the name of a set the
Template editor provides. `help` and `disabled` can be functions of the widget; `value(widget)`
and `write(value)` read and store it; `structure: true` renders the preview again;
`replace: 'source'` replaces the widget's source; `empty` is a first option; `editTemplate: true`
adds Duplicate / Edit template under the picker. A row that is also a page setting or config
entry is declared there once, with `inTemplate` (`templateFields()` lists them all).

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
  line: 'A pull quote and who said it', // the Add widget dialog's description
  settings: [{ key: 'quote', label: 'Quote', type: 'multiline' }],
  renderOnChange: ['quote', 'config.size'],
  config: [{ key: 'size', label: 'Size', type: 'select', options: [['', 'Normal'], ['large', 'Large']] }],
  defaults: { quote: 'Something worth repeating.', config: {} },
  check: (w) => [], // optional: extra content problems
  warn: (w) => [], // optional: things ewcms check tells without failing
  unfinished: (w) => [], // optional: problems only ewcms check refuses (a half-finished widget)
  render: (data, ctx, widget) => html`<blockquote ${widget.ed('quote', 'multiline')}>${lines(data.quote)}</blockquote>`,
};
```

A link setting (`type: 'link'`) renders its `<a>` with `hrefOf(ctx, link, where)` and
`newTabAttrs(link, href)` from `#widget-api`; add `newTab: true` to its config entry so the check
accepts the link's `newTab` ([links](links.md)).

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
`test/cli/site-widgets.test.mjs`. After editing a widget's `index.js`, restart `bun run dev`.

## Widget sources

Which items a widget shows is its `source` (`src/render/layout/source.js`); no `source` is
**None** (the widget's own texts):

```json
{ "mode": "item", "from": "people", "id": "noor-vermeer" }
{ "mode": "all", "from": "people" }
{ "mode": "url", "where": { "op": "and", "rules": [{ "param": "person", "property": "person" }] } }
```

- **Item** (one-item widgets: text, image, …): one picked item. **A source** (List): every item, in
  the source's order.
- **From URL** (any widget, on a `[param]` page): the items of the page route's `source`
  ([pages and URLs](pages-and-urls.md)) that match the page's URL; the widget names no list
  of its own, so its editor has no Source list card. Every
  param of the slug has a row: the source property it matches (`where.rules`, `{ param,
  property }`); a param with no rule is **Any**. `id` is the item's id (its one key, the URL part); any other property
  its value slugified (`Noor Vermeer` → `noor-vermeer`); a property holding the id of the
  param's item matches too. A new row defaults to the property of the same name, else `id`.
- **One query:** `query(list, where, params)` in `src/render/content/query.js`, used by the build, the
  preview and the editor. Rules can be groups (`{ op: "and" | "or", rules }`).
- **The main widget** of a `[param]` page (`"main": "<widget id>"`) decides which pages are
  built (`src/render/content/routes.js`): one page per value of its own param's property among the
  matching items of the route's source. It must be From URL with a property for every param. If it can't decide, the
  page still saves, builds no pages and the build warns
  (`No pages are built: [year] matches no property`); the editor shows the same line.
- **Checks:** `validate.js` checks the shape; `bindingProblems()` that the source is a list (From
  URL: the route check, `ewcms check`, says when the route's source is missing).

## Properties

Any text, long text, image or link setting of a widget with a source (and a link in its config)
can show **properties** of a **source item** as **segments** (`src/render/layout/segments.js`,
`src/render/layout/bindings.js`):

```json
{
  "type": "button",
  "label": [{ "property": "role", "default": "Model" }, { "t": " in Amsterdam" }],
  "config": { "link": [{ "property": "id" }] },
  "source": { "mode": "item", "from": "people", "id": "noor-vermeer" }
}
```

- **None** (no property picked): a plain string. **Segments:** a list of `{ "t": "<text>" }` and
  `{ "property": "<name>", "format"?: "… {value} …", "default"?: <value> }` with at least one
  property.
- **Default:** a property segment's `default` (a value of its setting's type: a text, an image
  path, a link, a list of image paths) shows when the item's property is empty. A Text
  widget's lines hold the same `{ property }` runs.
- **One property alone** is the item's whole value. Its type must fit the setting's
  (`PROPERTY_FITS` in `src/render/content/property-types.js`). Only text settings mix text and properties.
- **A name** is a bare field of the item (`{title}`; a Text has no source: its item is the one its
  page shows, and a List's item widgets read the current list item), or starts with a data set (a
  source's id) and has a dot: `{people.@count}` is how many items it has ("12"; `@` marks an engine
  value, so it never clashes with a slug or a field) and `{people.noor-vermeer.title}` is a field of
  one item, named by its id (never by position, so reordering can't repoint it). A bare name is
  never a data set: `{people}` is the item's own `people` field. A name that points at nothing is an
  error. On a List (and the widgets inside its items) `{items}` is the List's own items; an item
  property `items` wins. Ids (an item's, a data set's) are lowercase words with dashes, so they
  never contain `@` or a dot.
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
  From URL, Item, None, the item selector, on From URL a row per param, and on a `[param]`
  page the **Main widget** switch. With **Source None** every field is a plain input: no
  property picker and no Hide when missing. With a source every
  field that can show a property has a picker at the end of its label row: **None**, a fitting
  property, **Count of a source**, **Text with properties**. With one property picked, the field's
  own input stays: its value is the default ("Default: used when {cover} is empty"). Every widget
  with a source ends with the **Hide when missing** switch.
