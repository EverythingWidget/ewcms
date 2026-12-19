# Visual editor (`?edit`, dev only)

A WYSIWYG editor for text, layout and animations (`src/editor/`). It exists only while
`bun run dev` runs: `dist/` has no editor page, code or endpoints (the code that connects the
site to the editor sits behind `import.meta.env.DEV`).

**Open it:** add `?edit` to any page of the dev site (`http://localhost:5173/?edit`). The URL's
path is the page in the preview and follows it as you browse; other editor params come after it
(`/about/?edit&at=page&form=pag-lyos/motion`). **Ctrl/⌘ + Shift + E** on a dev-site page opens that page in the
editor, and from the editor goes back to the page. The dev server serves the editor for `?edit`
only to a top-level page, so the preview iframe (which loads pages with `?draft=…`) never
opens the editor inside itself (`src/editor/lib/editor-url.js`).

**Layout:** the real site in a same-origin iframe, with a side panel.

## Areas

The editor opens on one list of areas (`src/editor/areas.js`, `AreaList.svelte`), a card per
part of the site, under three headings (`GROUPS`): **Theme** (**Color**, **Typography**,
**Layout**, **Animations**), **Structure** (**Pages**, **Header**, **Footer**, **Templates**) and
**Site** (**Site settings**, **Media** and **Sources**, three dialog cards), with **History** and
**About** below them, under no heading. A heading is only a label: it can't be clicked or
focused, and its group (`role="group"`) is labelled by it. Color, Typography and Layout open the
Theme panel on that element (`at=theme&form=color`); Theme has no screen of its own. Every row but Media,
Sources, History and About opens in the panel, under a head with ← **Back to areas**; **Header** and **Footer** open the part itself for editing (the Header's
tabs are Menu, Elements and Style, the Footer's its sections), so the menu is one click from
the list; **Done** saves and goes back to the list. Their places are `header` and `footer`
(`?edit&at=header`). Media, Sources and About open a dialog over the editor. History is disabled (**Coming soon**). About shows ewcms's
version for the site or its update.

## Page head

The page (or site part) being edited is named over its page tabs (`PageHead.svelte`): its name, then its slug as a path. A page
has no ← arrow: **Done** is the way out of edit mode. The ← stays for a site part (**Back to areas**),
a template and a synced section. A `[param]` page has a **Preview** line under it
(`Preview noor-vermeer / 2018 ▾`) that opens the item selector (`PreviewDialog.svelte`), one
step per param, each listing only the values under the ones picked before it. The page shown
is remembered per page (`ui.previewAt`, editor state only). When its main widget can't decide
its pages, a warning line follows; a click opens the main widget on that param's row. In the
editor such a page still has `unbuilt` routes to edit it on. The pages list and a page's view
swap with a slide (`src/editor/lib/slide.js`).

A page's tabs: **Sections**, **Page motion**, **Style**. Its settings (Slug, then SEO) open in a dialog from the gear on its Pages row and at the end of its header (`PageSettingsDialog.svelte`); a template's (Name, Whole item clickable) from its Templates row and its header the same way.

## Pages list

The Pages area (`PagesList.svelte`, `src/editor/lib/pages.js`) is a flat list: one row per
page, in routes.json's order, each showing its slug (`/about/`, `/people/anna/`, a `[param]`
page's pattern `/people/[person]/` with its count of pages, "per item · 4"; 0 is amber). No
tree: the menu (Header › Menu) is the only one. Its header: ← **Back to areas**, **Pages** and
**+** (Add page). Pages holds only pages (its subtitle is the page count); under the list are
**Synced sections**. Header and Footer are areas of their own.

The editor knows a page by its id (`pag-…`): selection, session, menu links and the pages op
(`pagesOp` takes and returns ids). The slug is only the visible URL and the Slug field in page
settings, saved with the tick ("Change slug"); renaming it changes nothing else.

The grip drags a row to another place in the list (`pages` op `order`: routes.json's order,
never a URL). A click selects a row and shows it in the preview; a double click (or Enter)
opens the page. A row's end is fixed slots `copy | trash` (Duplicate, Delete). A dot after a
title: unsaved changes; an eye: hidden from search.

**+** opens **Add page**: a title and its **Slug** (from the title; slashes are fine,
`work/2024`), In the menu. A slug with a `[param]` (`people/[person]`) makes a page per item
of its **Source**, picked next to it. **Delete** asks where visitors and links should go when
the page is in the menu or linked to. The slug (and a `[param]` page's source) is changed in
the page's settings › SEO (**Slug**, `PageSlug.svelte`; both use `SlugField.svelte`). Adding,
changing a slug, ordering and deleting write to disk right away (`POST /__editor/pages`), one
at a time; changing or deleting a page with unsaved edits asks for Save first. Home and 404
keep their slugs and can't be deleted.

## Sections and widgets in the panel

Every **section** of the page is a box: ↑ / ↓, **Duplicate**, **Delete** (asks first), on/off,
and a caret to fold it. Under its bar: its section settings (**Name** with the `#anchor` it
makes, **Height**, **Width**) and its **widgets**, each with ↑ / ↓, Duplicate, Delete and
on/off. **Add widget** adds one below the others, **Add section** a section. Clicking a widget
opens the **widget popup** with **Content** and **Layout** tabs; a list field has its
items with ↑ / ↓ / Remove and **Add**. Each is one undo step; typing in a field is one undo
step until you leave it, press Enter or pause for a second.

## The layout canvas

While the **Sections** tab is open the preview is a layout canvas:

- A **click** picks a widget; a **click on empty space** or **Esc** drops the selection.
- **Dragging** moves it; the **handles** on its edges and corners resize it, snapping to the
  columns and real rows. Esc cancels; a drag is one undo step. A drag also stores where the
  section's other widgets are now (their real rows), so what you see is what is stored. An
  aspect or auto widget's rows follow its width: only its sides resize.
- A widget added from the editor is Rows, 40 × 6; a Text Auto, 80 wide; a List Auto, all 120; a
  Hero the section's full width × 68 rows (a type's `added: { span, rows }`;
  `added.lang.<lang>`: its texts on a site in that language).
- A **double click** on a text edits it in place; on an image or a bound value it opens its
  field in the panel. Links, buttons and forms in the preview don't act on clicks (Alt+click
  follows a link).
- **Links:** the selected and hovered widgets show a circle above their top edge and one below
  their bottom edge. Drag a widget's **top circle onto another widget's bottom circle** to make
  it follow that one (it stays where it is; the gap is the rows between them). Leave a widget
  flush under another and it follows at gap 0 (a solid bar on the joined edge, with
  **Detach**). A line joins each leader to its followers; click it and press **Delete** to
  remove it. Ctrl/Cmd+click or a box on the empty grid selects several and moves them together;
  the arrow keys nudge.
- **The grid** shows only while a widget is selected, dragged or resized, for that widget's
  section: faint white lines. The canvas lives in the preview's own layer (`src/editor/overlay/overlay.js`,
  a Shadow DOM).
- In the **phone preview** a drag edits the widget's phone area on the 60-column grid, and links
  are the phone's.

The **Layout** tab holds only what can't be dragged, for the layout the preview shows: its **Position** (Column and Row, typed: typing a row on a widget that follows
another unlinks it and puts it there) and its link, then **Size** (Auto |
Aspect | Rows), Layer, and in the phone preview **Reset phone height**.

## Preview updates

The preview follows section and widget settings, places and on/off right away (classes and CSS
variables, `src/editor/overlay/layout-sync.js`). **A render is opt-in.** By default an edit renders
nothing: texts, a Button's link, a List's gap, a deleted widget and the header's labels are
written into the preview itself. A widget type lists the keys whose change needs new HTML in
`renderOnChange`. A change to a listed key (or a widget or section added or copied) renders
just the touched sections **in the editor itself**, with the same `renderSection` the dev
server's pages use (`src/editor/preview/preview-render.js`, `src/render/preview-sections.js`), and the
preview swaps them in: no request to the dev server, no reload. The editor renders from its
own copy of the content, the media manifest and `images.json`, so the HTML is the server's
(`test/editor/preview-parity.test.mjs`). An item template or a source edited: the sections whose
Lists use it are rendered again (`src/widgets/list/template-uses.js`).

A **new local image** shows at once: the upload answers as soon as the file is in `media/`, and
the preview's `<img>` shows the upload's own copy. Its section is swapped only once its sizes
exist (`POST /__editor/media/sizes` answers when they are made), so the preview then has the
`srcset`. An R2 upload has its sizes when it answers.

The preview loads again only for an edit that changes the routes or the menu
(`src/editor/lib/needs-reload.js`). Other pages render from the unsaved edits too: the editor
sends them to the dev server (`POST /__editor/draft`, cleared on Save).

## Header, Sources, Media

**Header** (an area) edits `header.json` and the header's labels (`strings.json` `header`) in
three tabs: **Menu**, **Elements** (title, logo, CTA button, labels) and **Style** (Height
(rows) and Height (phone)).

**Menu** shows the menu as a tree of compact Pages rows (`PageRow.svelte`), the site's only
tree: each link with its page's URL under it (links hold a page id; the URL is the page's slug,
so moving a link never changes a URL), a house on the `/` link, dropdown links under their item with elbow lines
(one level, as `header.js`). Drag a row's grip to reorder it among its siblings; **+** on a top
row adds a link inside it, the unlink button takes a link out, **Add link** adds one at the end.
Double-click a row (or Enter) for its settings pop-up, in the Pages rows' warm colours: Label,
Link, "Dropdown: the items of", the end-of-dropdown link, and **Set as home page** for a link
to a page that isn't home. That points the `/` route in `routes.json` at the page, its old
URL redirects to `/`, and the old home page moves to `/old-home/` (`pages` op `home`). Not
offered for 404 or a [param] page; pages whose slugs start with its own keep theirs.

**Sources** opens a dialog on `content/en/sources/`: click one to edit its items. The order is
the source's: drag an item's grip (or Alt+↑/↓) and Save writes the new order; every List of
that source shows that order. **New source** asks only for a name and writes the source's two
files at once (`POST /__editor/sources`): items, and a schema that starts with a Title and an
Image property. The same form is the last row of a List's source picker. A source has two tabs,
**Items** and **Properties**. An item's **Id** is its one key and its URL part: made from its
title when the item is added, never following it afterwards; editing it checks it is free and
URL-safe, and every link to the item (links, widgets showing it, other sources' matching
values) follows in the same edit. **Properties** lists what every item has (grip to reorder,
label, type) with **Add** (a label and a type; the key is made from the label and shown before
it is fixed). A property's key never changes after it is added: templates use it. **Remove**
asks first when items hold a value ("N items have a X. Remove it and its values?", focus on
Cancel) and takes the values with it.

**Media dialog** (the images button in the toolbar, or an image field): every image, R2 and
local, filtered All / R2 / Local, with Upload ([images](images.md)). The selected image shows
its sizes, where the content uses it and its alt text; **Use this image** puts it in the field.
**Delete** is offered only for images nothing uses.

Fields come in rows: two `half` fields share one; a panel under ~340px shows one column. The
panel footer sums up what's left in one line (`Unsaved changes`, `2 changes to publish`,
`All published`).

## Refresh and URLs

The URL says where the editor is, so a copied link opens the same screen. The page is the URL's
path; params say the rest (`src/editor/svelte/state/at.js`):

- `at` is where you are: an area (and a sub-place that is no form: a source list, a library
  animation). No `at` is the Areas list.
- `form` is the open form, down to its tab (always, the default one too) and field: Theme's
  `color`, `typography`, `layout`; the Header's `header/menu|elements|style`; a page's
  `pag-<id>/style` and `pag-<id>/motion` (inline, under `at=page`) and its settings `pag-<id>`
  (a dialog). A loaded `form` wins: an inline one moves `at` to the screen that draws it (#174).
- `dialog` is a dialog open on top that is no form (only the top one).

Old links still open the same screen and are written back the new way: `at=theme/color` is
`at=theme&form=color`, `at=header/elements` is `at=header&form=header/elements`, `at=page/style`
is `at=page&form=pag-<id>/style`, `dialog=page-settings` is `form=pag-<id>` (the page in the path),
`dialog=about` is `form=about`.

| `at` | Opens |
|---|---|
| (none) | Areas list |
| `pages` | Pages list |
| `page` | the page at the URL path, edit mode, on Sections (`form=pag-<id>/motion` or `/style`: Page motion or Style). An item template (`/__template/<id>/`) or a synced section (`/__synced/<id>/`) has no tabs |
| `header` | Header (`form=header/menu`, `header/elements`, `header/style`: its tab) |
| `footer` | Footer |
| `theme` | with `form=color`, `typography` or `layout`: Color, Typography or Layout (Typography's preview is the path `/__type/`); alone the Areas list (Theme is a heading there, not a screen) |
| `templates` | that area |
| `site-settings` | an old link: the Areas list, with Site settings open over it (`form=site-settings/general`) |
| `animations` | Animations (with `form=animation/<name>`: that library animation, inline, with the Motion section opened; old `animations/<name>` links still open it) |

| `dialog` | Opens |
|---|---|
| `sources`, `sources/<source>`, `sources/<source>/<item>`, `sources/<source>/<item>/<property>` | the Sources dialog, down to the property |
| `media`, `media/<key>` | the Media dialog at that folder or image (the key keeps its slashes) |
| `about` | old links only: About (written as `form=about`) |
| `page-settings` | old links only: the settings of the page in the path (written as `form=pag-<id>`) |
| `widgets`, `preview` | named in the URL, but not reopened from a link: they need the code that opened them |

Add page, Publish and About are named forms: `form=add-page`, `form=publish`, `form=about`.
Dialogs that confirm or run a half-done action (Make synced, Unsaved edits, Save failed, First run,
a delete) get no URL, so a reload never reopens them. Closing a dialog leaves `at` alone, so you are back where it was opened.
An unknown `at` or `dialog` opens the Areas list or nothing, with an error toast naming it. Old
`?tab=`, `?view=`, `?pages=`, `source=`, `media=` links open the Areas list.

Each area declares its names and sub-places in `areas.js` (`at`), each dialog its own in
`dialogs.svelte.js` (`URL_DIALOGS`); the router names neither. The URL beats the session. The
session (sessionStorage, `src/editor/svelte/state/persist.js`) keeps only small in-place state: scroll
positions, the selected field, the open sections and the Media filter.

## Screens and URLs

One row per screen or dialog: its name as the editor labels it, the URL that opens it (after the
page path, e.g. `/about/?edit&at=page&form=pag-lyos/motion`), and its main component files. Open a screen by
its URL; `--click` in `editor:shot` is only for things with no URL (a popup, a button). The rows
were checked against the running editor on `test/fixtures/site-b`, except the item template and
synced section editors: that fixture has no templates or synced sections.

| Screen (UI label) | URL (after `/<page>/?edit`) | Main files |
|---|---|---|
| Areas list | (none) | `src/editor/areas.js`, `src/editor/svelte/shell/AreaList.svelte` |
| Pages list | `&at=pages` | `src/editor/svelte/content/ContentPanel.svelte`, `src/editor/svelte/content/PagesList.svelte`, `src/editor/svelte/content/PageRow.svelte` |
| Page › Sections | `&at=page` | `src/editor/svelte/content/PageHead.svelte`, `src/editor/svelte/sections/SectionToolbar.svelte`, `src/editor/svelte/sections/SectionsList.svelte`, `src/editor/svelte/sections/SectionCard.svelte`, `src/editor/svelte/widgets/WidgetRow.svelte` |
| Page › Page motion | `&at=page&form=pag-lyos/motion` | `src/editor/svelte/content/PageMotionPanel.svelte` |
| Page › Style | `&at=page&form=pag-lyos/style` | `src/editor/svelte/content/PageStylePanel.svelte` |
| Header › Menu / Elements / Style | `&at=header&form=header/menu`, `&at=header&form=header/elements`, `&at=header&form=header/style` | `src/editor/svelte/content/HeaderPart.svelte`, `src/editor/svelte/content/ContentPanel.svelte` |
| Footer | `&at=footer` | `src/editor/svelte/content/ContentPanel.svelte`, `src/editor/svelte/sections/SectionsList.svelte` |
| Theme (a main menu heading, not a screen: `theme` alone opens the Areas list) | none | `src/editor/svelte/theme/ThemePanel.svelte` |
| Color | `&at=theme&form=color` | `src/editor/forms/color.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte`, `src/editor/svelte/fields/ColorElement.svelte` |
| Typography | `&at=theme&form=typography` | `src/editor/forms/typography.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte` |
| Layout | `&at=theme&form=layout` | `src/editor/forms/layout.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte` |
| Typography › Preview | path `/__type/?edit&at=theme&form=typography` | `src/editor/svelte/theme/ThemePanel.svelte`, `src/render/layout/type-specimen.js` |
| Templates | `&at=templates` | `src/editor/svelte/templates/TemplatesPanel.svelte`, `src/editor/svelte/content/PagesList.svelte` |
| Item template editor | path `/__template/<tpl-id>/?edit&at=page` | `src/editor/svelte/templates/TemplatePanel.svelte`, `src/editor/svelte/templates/TemplateWidgetFields.svelte`, `src/widgets/list/template-preview.js` |
| Synced section editor | path `/__synced/<sy-id>/?edit&at=page` | `src/editor/svelte/content/ContentPanel.svelte`, `src/render/synced-preview.js` |
| Animations | `&at=animations` | `src/editor/svelte/animations/AnimationsPanel.svelte`, `src/editor/svelte/animations/MotionSettings.svelte`, `src/editor/svelte/animations/EntranceCard.svelte` |
| Animations › library animation | `&at=animations&form=animation/fade-up` (`animation/<name>`; old `&at=animations/<name>` links still open it) | `src/editor/forms/animation.form.schema.json`, `src/editor/svelte/animations/AnimLibrary.svelte`, `src/editor/svelte/animations/MotionGroups.svelte` |
| Site settings dialog | `&form=site-settings/general`, `&form=site-settings/<tab>` (tabs `general`, `seo`, `forms`, `redirects`, `images`, `cookies`, `custom-code`; it opens over the place, so `at` stays the place under it; old `&at=site-settings` links still open it) | `src/editor/forms/site-settings.form.schema.json`, `src/editor/svelte/site-settings/SiteSettingsPanel.svelte`, `src/editor/svelte/site-settings/RedirectSettings.svelte`, `src/editor/svelte/site-settings/CustomCodeSlots.svelte` |
| Media dialog | `&at=media`, `&at=media&form=media/<key>` (old `&dialog=media…` links still open it; the Media picker is not in the URL) | `src/editor/svelte/dialogs/MediaDialog.svelte`, `src/editor/svelte/state/media.svelte.js` |
| Sources dialog | `&at=sources`, `&at=sources/<source>` (a source with no item open; old `&dialog=sources…` links still open it) | `src/editor/svelte/dialogs/SourcesDialog.svelte`, `src/editor/svelte/dialogs/ExplorerSplit.svelte` |
| Sources › item, › property | `&at=sources&form=source/<source>/items/<item>`, `&at=sources&form=source/<source>/items/<item>/<property>` (old `source/<source>/<item>` and `sources/…` links still open the item) | `src/editor/svelte/dialogs/SourcesDialog.svelte` |
| Sources › Properties tab | `&at=sources&form=source/<source>/properties`; New source has no URL (transient, in Sources and in the source picker) | `src/editor/svelte/sources/SourceProperties.svelte`, `src/editor/svelte/sources/NewSourceForm.svelte` |
| About dialog | `&form=about` (old `&dialog=about` links still open it) | `src/editor/svelte/dialogs/AboutDialog.svelte` |
| Page settings | `&at=page&form=pag-lyos` (any page's id; old `&dialog=page-settings` links open the page in the path's) | `src/editor/svelte/dialogs/PageSettingsDialog.svelte` |
| Your new site (first run) | opens by itself on a site with no name (`default-site`) | `src/editor/svelte/dialogs/FirstRunDialog.svelte` |
| Publish to GitHub | `&form=publish` | `src/editor/svelte/dialogs/PublishDialog.svelte`, `src/editor/svelte/dialogs/PubFiles.svelte` |
| Widget types (Add widget), Preview item | `&dialog=widgets`, `&dialog=preview` stay in the URL while open, but a link does not reopen them; open them by their action | `src/editor/svelte/dialogs/WidgetsDialog.svelte`, `src/editor/svelte/dialogs/PreviewDialog.svelte` |
| Add page | `&form=add-page` | `src/editor/svelte/dialogs/AddPageDialog.svelte` |
| Make synced, Item, Not saved, Unsaved edits | no URL; opened by an action | `src/editor/svelte/dialogs/MakeSyncedDialog.svelte`, `src/editor/svelte/dialogs/ItemDialog.svelte`, `src/editor/svelte/dialogs/SaveFailedDialog.svelte`, `src/editor/svelte/dialogs/UnsavedEditsDialog.svelte` |
| Widget popup (Content / Layout) | no URL yet; `--preview-dblclick <widget id>` in Edit mode | `src/editor/svelte/widgets/WidgetPopup.svelte`, `src/editor/svelte/widgets/WidgetInspector.svelte`, `src/editor/svelte/widgets/WidgetLayout.svelte` |
| Section popup (Layout / Style) | no URL yet | `src/editor/svelte/sections/SectionPopup.svelte`, `src/editor/svelte/sections/SectionSettings.svelte`, `src/editor/svelte/sections/SectionStyle.svelte` |
| Phone preview | no URL yet (not in #89) | `src/editor/svelte/shell/App.svelte` |
| History | disabled (Coming soon) | none |

## How text maps to JSON

Templates mark text with the `ed()` helper, e.g.
`<h2${ed('pages/pag-lyos.json', ['sections', 0, 'widgets', 0, 'headline'])}>` (in a widget
type: `widget.ed('headline')`), which renders
`data-edit="pages/pag-lyos.json#/sections/0/widgets/0/headline"` (a JSON Pointer).
`ed(file, path, 'multiline')` for multi-line text (`\n` ⇄ `<br>`), `'number'` for numbers and
`'words'` for text rendered one `<span>` per word.

The editor only writes existing JSON files in the content folders (`src/render/content/files.js`); only
the pages list (and Slug) creates or deletes page files and changes routes.json, and the template and synced
section operations their own files. The editor markers (`data-edit`, `data-edit-type`,
`data-edit-inline`, `data-sec`, `data-widget`, `data-curtain-edit`) are rendered only by the
dev server (`renderRoute(route, content, { editable })`).

## Editor forms (#170)

The decided inventory of the editor's forms, in the vocabulary of #169. A **form** is a set of
fields that edits one thing and saves it to content. It is drawn as `inline` (no window of its
own, in the screen already open), a `popup` (a small floating window beside the preview that
does not block) or a `dialog` (a window that blocks the editor). These three say how a form is
drawn; they are not URL params. `form` in the URL is the open form, down to a tab and a field.
This is the decided plan (#171–#176 build it); the tables above say what the editor does today.

The language comes from the page path prefix (`/nl/about/?edit&at=page&form=pag-lyos`), never a
separate `lang` param. The editor resolves `wdg-`, `sec-` and `pag-` ids within that language.

A named form opens by a fixed name:

| Form | `form` | Tabs | Shown as (decided) |
|---|---|---|---|
| Color | `color` | | |
| Typography | `typography` | | |
| Layout | `layout` | | |
| Site settings | `site-settings` | `general`, `seo`, `forms`, `redirects`, `images`, `cookies`, `custom-code` | `dialog` (large, left tab rail), moved out of the sidebar |
| Animations | `animations` | | |
| Add page | `add-page` | | `dialog` |
| Publish | `publish` | | `dialog` |
| About | `about` | | `dialog` |
| Header | `header` | Menu, Elements, Style | `inline` |

If the thing has an id, its form uses that id. Source items and media images are the exception.

| Form | `form` | Shown as (decided) |
|---|---|---|
| Widget | `wdg-ab7l/content` (Content is the default tab) | |
| Section | `sec-ud3l/layout` (Layout is the default tab) | |
| Page settings | `pag-lyos` (not `page-settings`) | `dialog` |
| Page style | `pag-lyos/style` | `inline` |
| Page motion | `pag-lyos/motion` | `inline` |
| Menu item | `mn-about` (an old item with no id has none until it is first edited) | `popup` |
| Template settings | `tpl-pers` | `dialog` |
| Synced section settings (reserved: no such dialog yet; it gets its own ticket) | `sy-…` | `dialog` |
| Source item | `source/people/items/noor-vermeer` (not the item id alone) | `inline` |
| Library animation | `animation/fade-up` (by its name in `animations.json`) | `inline`, inside Animations |
| Media image | `media/<key>` | |

Opening Media itself stays `at=media`.

Not forms: the Pages list, the Templates list, the Sections list, the Footer, Media and Sources
(Media and Sources are areas, so they open under `at`).

The Templates list stays `inline` in the right sidebar. Source properties and New source are
`dialog`s; one library animation is `inline` inside Animations; Custom code stays inside the Site
settings dialog.

**URL rule:** a screen gets a `form=` URL when it is a safe, standalone destination: editing
content, or a repeatable destination that is safe to reload or share (`add-page`, `publish`,
`about`). Transient UI stays out of the URL: destructive confirmations (Delete page), one-time
wizards (First run) and context-bound pickers and actions (Add widget, Make synced, the Item
picker, the Media picker).

## Save and Publish

- **Content checks** (`src/render/check/validate.js`): broken JSON stops the build and the dev server
  with the file, line and column. Save checks the shape of every file first and writes nothing
  when one is wrong; files are written to a temporary file and renamed.
- **Save** (**Ctrl/⌘+S**) writes the changed files to disk. That's a draft: nothing leaves your
  machine. The editor keeps its tab, scroll, selection and undo history.
- **Edits outside the editor** (an IDE, `git checkout`) are picked up: the preview reloads, and
  the editor takes the files on disk with your unsaved edits on top ("Changed on disk").
- **Publish** commits **every saved change in the site folder in one commit** and pushes it.
  The dialog lists the changed files grouped, `+/-` lines, earlier commits not pushed, and asks
  for a commit message; with unsaved edits it offers to save them first.
  - It refuses, with nothing staged, for a file that looks like a secret (`.env*`,
    `.dev.vars`, `*.pem`, `*.key`, `id_rsa*`, `*.p12`), a file over 95 MB, a detached HEAD, a
    rebase, merge or cherry-pick in progress, or no git name and email.
  - It runs `git add -A -- .` and `git commit -- .` (the site folder only; hooks run), then
    `git fetch` and, when the remote has new commits, `git rebase origin/<branch>`. A conflict
    aborts the rebase and the dialog lists the files; resolve it in the terminal.
  - Then `git push`. If the push fails, the commit stays local and **Retry push** pushes it
    later.
  - It never forces a push, skips hooks, stashes, resets or resolves a conflict.

**Shortcuts:** **Ctrl/⌘+S** saves, **Ctrl/⌘+Z** / **Shift+Ctrl/⌘+Z** undo/redo, **Esc**
deselects (a dialog first, then the selected link, then the widget), **Ctrl/⌘ + Shift + E**
goes back to the page.

The endpoints live in `src/editor/server/editor-server.mjs` (`/__editor/content`, `/save`,
`/draft`, `/status`, `/upload`, `/media`, `/media/sizes`, `/pages`, `/publish`, `/update`). Load,
save, status and publish go through the **data layer**: `createLocalDataLayer()` in
`src/editor/data/` in the editor and `src/editor/server/local-data-layer.mjs` on the dev
server. They accept **only requests from this machine** (loopback address, localhost `Host`,
same-origin `Origin`). Git runs without a shell and never prompts, so pushing needs a working
git login for GitHub (`gh auth login`, then `gh auth setup-git`).

All JSON is written by the same formatter (`src/editor/lib/json-format.js`), so saves only
change the lines that changed.
