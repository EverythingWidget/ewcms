# Changelog

Releases are tagged `vX.Y.Z` on main; a site pins one in its `package.json`
(`"ewcms": "github:EverythingWidget/ewcms#vX.Y.Z"`). Breaking changes are marked **Breaking** and
say what a site must do before it bumps its pin.

## Unreleased

### Breaking: what a site must do before bumping to the next release

- **Breaking: the social image keys are `socialImage` (#45).** Before: `site.json` `"ogImage"` and
  a page's `"meta": { "image": … }`. After: `"socialImage"` and `"meta": { "socialImage": … }`
  (same values). Rename both keys in the site's content; the old ones are no longer read.
  The editor calls it Social image / Social card (was Share image / Share card).

- **Breaking: fields follow the widget's source (#32).**
  - **From URL reads the route's list.** Before: `"source": { "mode": "url", "from": "people",
    "where": {…} }`. After: `"source": { "mode": "url", "where": {…} }`; the list is the page
    route's `source` in `routes.json` (`"/people/:person/": { "page": "pag-gk6t", "source":
    "people" }`). A `from` on a From URL source is now a shape error: delete it from every From
    URL widget (the route already names the same source). The editor hides the Source list card
    and its "N items match" line in From URL mode.
  - **A property can have a default.** New, optional: `{ "property": "cover", "default":
    "media/x.jpg" }`. The default shows when the item's property is empty; it must be a value
    of the setting's type (text, image path, link, list of image paths). Content without one is
    unchanged.
  - **Hide when missing** (`config.missing`, unchanged keys: `"hide"` default, `"show"`) hides a
    widget only when every property it shows is empty **and** has no default. In the editor it
    is a switch, shown only on a widget with a source.
  - **Editor:** with Source None a field has no property picker (and no Hide when missing); with
    a source the picker's first choice is **None** (was Custom) and a picked property keeps the
    field's own input as its default.
  - **Widget definitions** (a site's own widgets too): `inTemplate: { binds: true }` is now
    `inTemplate: { properties: true }`; the property types' `binds` list is `fits`
    (`PROPERTY_FITS`, was `BIND_TYPES`); `bindTypeOf` is `propertyTypeOf`.

- **Breaking: URLs live in one `content/routes.json`, page files are flat by id (#26).** A
  page no longer gets its URL from its folder. Before: `content/en/pages/index.json` (home),
  `pages/about/index.json`, `pages/people/[person]/index.json`, and `content/redirects.json`
  `{ "version": 1, "redirects": [...] }`. After: one `content/routes.json`
  `{ "version": 1, "routes": { "/": "pag-boha", "/about/": "pag-lyos",
  "/people/:person/": { "page": "pag-gk6t", "source": "people" } }, "redirects": [...] }`
  and every page in `content/en/pages/<its id>.json` (the file name must equal its `"id"`).
  Pattern routes (`:param`) name the source their pages come from; fixed routes beat them.
  `content/redirects.json` is gone: its list moves into routes.json. In the site: move each
  `pages/**/index.json` to `pages/<its id>.json`, write routes.json with one line per old
  folder (home `/`, `[param]` folders as `:param` with `source`, 404 as `/404/`), and move the
  redirects in. `ewcms check`, the build and Save report a route to a missing page, a page on
  two routes, a pattern route whose source isn't there or two pattern routes at one place; a
  page with no route is a warning (not on the site). Renaming, moving or deleting a page in the
  editor now edits routes.json and moves no files.

- **Breaking: ewcms runs on Bun, not Node or npm (#29).** Install Bun (1.4 or newer) wherever a
  site runs: the `ewcms` command starts with `#!/usr/bin/env bun`. In the site: run `bun install`,
  delete `package-lock.json` first, then run `bun install`, commit the new `bun.lock`; in `package.json` replace the
  `engines` entry `node` with `"bun": ">=1.4.0"`; use `bun run dev|build|check` where you ran
  `npm run …`. Cloudflare Pages: set `SKIP_DEPENDENCY_INSTALL=1` and the build command
  `bun install --frozen-lockfile && bun run build` (Pages does not detect `bun.lock` yet). The
  content format is unchanged. A site's own `widgets/` or `functions/` code that relied on Node
  only (not on `node:` modules, which Bun has) needs nothing. The error for broken content JSON
  now comes from ewcms, not the runtime: same file, line and column, its own wording; the media
  manifest (`.generated/media.json`) lists photos sorted by path on every machine.

- **Breaking: a widget type must declare `renderOnChange` (#15).** Every widget type, built-in
  or a site's own, lists the keys whose change needs a server render (`renderOnChange`: `"src"`,
  `"config.template"`). An empty list `[]` is valid: nothing re-renders for that type (a Button,
  or a widget whose values the editor writes in place). A type that leaves the list out is not
  registered: it is not in Add widget, the console warns (`ewcms.config.mjs widgets: widget
  "quote" has no renderOnChange: it is not registered. Add renderOnChange: [] if nothing needs a
  re-render, or list the keys that do.`), and an instance already on a page is skipped when the
  site is built, like an unknown type. Migration: add `renderOnChange` to each of the site's
  widgets (`widgets/*/index.js`); use `[]` when nothing needs a render.

- **Breaking: the header no longer shows a clock.** The local-time clock at the right of the
  header (`header__clock`, `src/client/ui/clock.js`) is removed, and so are its Clock label
  (strings.json `header.clock`) and the Time zone field (site.json `timezone`). A leftover
  is a gone key: the content still loads, the renderer ignores it, and `ewcms check` warns:
  `"timezone" is gone: the header no longer shows a clock. Remove "timezone" from site.json.`
  and `"header.clock" is gone: the header no longer shows a clock. Remove "clock" from
  strings.json "header".` Migration: remove `timezone` from `content/site.json` and `clock`
  from `content/*/strings.json` `header`.

- **Breaking: "image", not "photo" (#19).** Rename in a site's content: the widget type
  `"photo"` → `"image"` (its class `photowidget` → `imagewidget`); `content/photos.json` →
  `content/images.json`, its `"photos"` key → `"images"`; source property types and keys
  `photo` / `photos` → `image` / `images` (schemas, items, `{ "bind": … }`, the Hero's and the
  scroll backdrop's `photos` → `images`); `preset:photo` → `preset:image`; a list style's
  `photoRatio`, `photoFit`, `photoPlacement` → `imageRatio`, `imageFit`, `imagePlacement`;
  `settings/site.json` `ogPhoto` → `ogImage`; the animation `photo-reveal` → `image-reveal` and
  the target `place.card.photo` → `place.card.image`. Nothing reads the old names. `ewcms check`
  refuses a leftover `"photo"` widget (`Photo ("photo") is gone: it is the image widget
  ("image") now. Rename "type" to "image".`) and a Hero's leftover `"photos"` key (`"photos" is
  gone: it is "images" now. Rename "photos" to "images".`). The CLI is `ewcms images` and
  `--no-images` (was `photos` / `--no-photos`); the engine
  exports `buildImages` (was `buildPhotos`). The editor says Image / Images. Kept: R2 object
  keys stay `photos/<name>-<hash>-<width>.webp` (objects already in buckets, and content points
  at them), and a site's own words (alt texts, its schema labels, "photography" pages).

- **Breaking: every stored id has a three-letter prefix (#19).** Sections are `sec-…` (was `s-`),
  widgets `wdg-…` (was `w-`), item templates `tpl-…` (was `t-`; files
  `content/templates/tpl-….json`), source items `itm-…` (was `p-`) and pages `pag-…` (was `pg-`).
  Rename every stored id and every reference to it (widget links `"to"`, `config.template`,
  `main`, `{ "page": … }` and `{ "item": { "id": … } }` links, `roleColors.<theme>.templates.<id>`)
  or `ewcms check` refuses them (`"id" must be a widget id like "wdg-7qpa"`). A template's color
  class stays `tpl-<id>` (one prefix). Not ids, so unchanged: the header dropdown's `dd-` DOM ids,
  the `rc-` role-color classes and the `x-` site widget types. Migration:
  `node node_modules/ewcms/scripts/migrate-id-prefixes.mjs` (a dry run), then `--write`. It also
  rewrites the other breaking content names since then (image, not photo; `photos.json` →
  `images.json`; footer `"kind": "part"`; the clock's `timezone` and `header.clock`; theme `*.scss` `--item-photo-ratio` / `--item-photo-fit` → `--item-image-ratio` / `--item-image-fit`). It edits the
  JSON text in place, so compact objects stay compact, and `--exclude <path>` leaves a file alone.
  Source link texts stay `scripts/wrap-source-links.mjs`.

- **Breaking: a section's content height is `"auto"`, not `"fit"` (#19).** `height` and
  `phone.height` are `custom | auto | third | half | full`; `auto` is the default and is left
  out on save, so it is rarely stored. A stored `"height": "fit"` is refused by `ewcms check`:
  write `"auto"` or leave it out. The Height choice reads **Auto: as tall as its widgets**; the
  phone class is `sec--mh-auto`. A text line's `"fit"` and a content box's `box: "fit" | "fill"`
  are other settings and stay. Image placement words: the section background's `fit` is
  `cover | contain | repeat`, the only stored image placement.

- **Breaking: the scroll backdrop's `transition` is `effect` (#19).** A page's `backdrop` stores
  `"effect": "scroll" | "fade"` (default `scroll`, left out on save); rename a stored
  `"transition"` there, or `ewcms check` refuses it (`"transition" is not a backdrop setting`).
  The Scroll backdrop card's choice reads **Effect**. A page's own `"transition"` (`{ "curtain":
  "off" }`) and `animations.json` `transitions` are the page change and stay. In the editor, the
  dialogs' `closeOnBackdrop` is `closeOnOutsideClick` (code only).

- **Breaking: the footer has no "kind" (#19).** `content/footer.json` is `{ "version": 1,
  "sections": [...] }`: remove its `"kind": "part"` line, or `ewcms check` refuses it (`"kind" must
  be left out: the footer has only "sections"`). "Part" now only means the site shell (the Header
  and Footer). In code, an item's properties in a value are **elements**
  (`src/render/layout/elements.js`: `isElements`, `elementText`, ...; was `parts.js`), and so are
  the Theme area's Color, Typography and Layout screens (`ColorElement.svelte`, `ui.themeElement`).
  An error message for an old bound value now reads "must be elements now".

- **Breaking: a section's own space above it is gone (Space above this section).** A section's
  `sectionSpace` / `sectionSpacePhone` and the section popup's **Space above this section** field
  are removed: the space between sections is the site's, the same for every section (Theme ›
  Layout's **Space between sections**, `content/theme.json` `layout.sectionSpace` /
  `layout.sectionSpacePhone`, unchanged: not on the first visible section of a page, on the first
  footer section). For more above one section, leave empty rows above its widgets. A leftover is a
  gone key: the content still loads, the renderer ignores it (no `--sspace` / `--msspace`), and
  `ewcms check` warns: `section 2: "sectionSpace" is gone: the space between sections is the
site's, Space between sections in Theme › Layout ("layout.sectionSpace" in content/theme.json);
for more above one section, leave empty rows above its widgets. Remove "sectionSpace" (it was
8)`. Migration: remove the keys (to keep the space, add that many empty rows above the
  section's widgets, or set the site's).
- **Breaking: an item template's `style.background` and `style.hoverBackground` are gone: one
  fill, the role colors'.** An item's fill (on hover too) is the Background its template sets in
  `content/theme.json` (`roleColors.<name>.templates.<id>.background`; left out or
  `"transparent"`: no fill, the section shows through). The presets lost theirs too (Plain and
  Photo were `transparent`, which is now simply the default). `ewcms check` warns about a leftover
  (a warning: the content still loads and the render ignores the key):
  `"style.background" is gone: … Remove "style.background" (it was "transparent")`. Migration: drop
  the key from each `content/templates/t-*.json`; where a role colors gives that template a
  Background and the item should stay see-through, set it to `"transparent"` there. The editor
  never showed these keys (the dead `item-style-rows.js` is removed), and contrast reads
  `theme.json` only (no "see-through templates" list). eeliyarasta: `content/templates/t-prow.json`
  `"style": { "border": "bottom", "background": "transparent" }` becomes
  `"style": { "border": "bottom" }` (its `theme.json` has no `roleColors`, so nothing to add there).

- **Breaking: `theme/meta.json` `colorScheme` moves to `content/theme.json` `color.scheme`.** The
  color-scheme meta is written from `color.scheme` (`dark`, `light`, `light dark`, and the other
  usual values; left out: none), the same way `color.themeColor` already is. No migration:
  `ewcms check` warns about a leftover `colorScheme` in `theme/meta.json` (ignored). In the
  commit that bumps the pin, move it into `content/theme.json` and drop it from `theme/meta.json`.

- **Breaking: the engine's chrome and widgets read the palette's roles, not the theme's color
  tokens.** Colors come from `content/theme.json` `palette` and `roleColors` (the engine's
  defaults are today's default-site look). A theme's `tokens.scss` color tokens (`--bg`,
  `--fg`, `--muted`, `--brand`, `--line`, `--header-fill`, …) no longer color the engine: they
  are aliases of the roles for a site's own CSS only. Until a site sets a palette, its
  `color.brand` is slot 4 (Accent). In the commit that bumps the pin: put the site's colors in
  `content/theme.json` `"palette"` (slot 1 the background end) and drop the color literals from
  `theme/tokens.scss` (keep the shades, `--error` and `--hero-*`). The text over a photo
  (`--hero-fg`, `--hero-muted`), the shades (`--shade-*`) and `--error` stay tokens.

- **Breaking: the color tokens that could override a role are gone:** `--btn-bg`, `--btn-fg`,
  `--btn-hover-bg`, `--btn-hover-fg`, `--nav-active-bg`, `--nav-active-fg`, `--menu-active-fg`,
  `--selection-bg`, `--selection-fg`, `--skip-link-bg`, `--skip-link-fg` and
  `--tag-border-color`. Each color has one source, the role colors (the button: its Button role,
  glass by default; the current nav item: Text and Background; the phone menu's: Accent; selection: the
  smart Selection; the skip link: Text and Background; a tag's border: the smart Disabled). The
  button's shape, type and blur tokens (`--btn-radius`, `--btn-backdrop`, …) stay. In the commit
  that bumps the pin: drop them from `theme/tokens.scss`.

- **Breaking: a list item's fill is no token any more: `--item-bg` and `--item-bg-hover` in
  `theme/tokens.scss` are not read.** Each item sets its own fill (its style's Surface or Transparent,
  else the Background its own template sets in the role colors, else transparent), so an item inside
  another never takes the outer one's; hover keeps its own fill unless its style sets one.
  `ewcms check` names them. In the commit that bumps the pin: drop them from `theme/tokens.scss`.

- **Breaking: the text styles' color tokens `--type-<style>-color` are gone.** A text style's
  color is its sub-role in `content/theme.json` `roleColors.<name>.textStyles.<text style>`.
  Paragraph, Label and Small now follow Text instead of the faded color, and a List's facts
  and count follow Label. In the commit that bumps the pin: move any `--type-<style>-color`
  from `theme/tokens.scss` into the site theme's `textStyles` (a palette slot or `#hex`).

- **Breaking: the color value `"none"` is `"transparent"`.** A fill with no color of its own is
  `"transparent"` everywhere: a role colors' roles and template entries in `content/theme.json`
  (Background, Button, Line, Header; Button's mode is Glass / Color / Transparent) and an item
  template's `style.background` / `style.hoverBackground` (`content/templates/t-….json`; the
  presets Plain and Photo say it too). `"none"` is no longer read: a role falls back to the
  engine's default and an item style fill to the theme's. `ewcms check` names a leftover `"none"`
  and says to use `"transparent"`. Other `"none"` values (border, shadow, text over photo, hover
  effect, motion, sources) are unchanged. In the commit that bumps the pin: change
  `"background": "none"` / `"hoverBackground": "none"` in `content/templates/*.json` (and any
  color role set to `"none"` in `content/theme.json`) to `"transparent"`.

- **A source's `link` property stores a link object, not a text (#5).** In
  `content/*/sources/<id>.json` a `link` property is `{ "href": "/about/" }` (or `{ "page" }` /
  `{ "item" }`, as every other link; `""` for no link), and the Sources editor edits it with the
  same Page / Phone / Email / URL field as a Button. A Button bound to it (`[{ "property": "url" }]`),
  a header menu's `linkOut` and a text element showing it read the object; a text still works (it
  reads as `{ "href": text }`), so nothing breaks before the migration. `ewcms check` checks the
  value as a link (`tel:`, `mailto:`, `#anchor` and paths pass; `javascript:` fails) and warns about
  each text left: `content/en/sources/projects.json: item 1 (Grok Observatory): "Url" is a text, a link
  is an object: write {"href":"https://…"}`. Migration, in the commit that bumps the pin: run
  `node node_modules/ewcms/scripts/wrap-source-links.mjs` (it lists what it would wrap), then
  again with `--write`: it wraps the text values of every `link` property in `{ "href": … }` in
  each language folder and leaves `""` and objects as they are. A page link `{ "page": "pag-…" }`
  works in a source too, once the site's ids are `pag-` / `itm-` ids.

- **An unknown widget type in an item template only warns.** As on a page and in the footer, the
  template's widget of a type nobody registered is skipped when rendered, and `ewcms check` says so
  (`"carousel" is not a widget type, so it is not shown (…)`) instead of failing. No migration.

### Engine

- **`enginePin` ignores a hook's `GIT_DIR`.** Asking whether a folder is a git checkout of the
  engine (`git -C <dir>`) no longer follows `GIT_DIR` / `GIT_WORK_TREE` inherited from a
  pre-push hook, so a non-checkout (an npm install) still pins `vX.Y.Z`, not HEAD of the repo
  being pushed. Same `repoEnv` the editor's git already uses.

- **The header clock is gone.** The header's right side is only the phone Menu button. The
  client no longer ticks `[data-clock]`; `src/client/ui/clock.js` and the clock styles
  (including the pulse) are removed.

- **A Navigation font role, `typography.fonts.nav` (#21).** Next to `display` and `body`; left
  out it is **Same as Label** (the Label style's font, else Body). It becomes `--f-nav`, and the
  desktop nav, the phone Menu button and the phone menu's large links use it (the `--nav-size`,
  `-weight`, `-tracking` and `-case` tokens stay). Visible change for a site that never sets it:
  the phone menu's large links were the Display font and now follow Label (set `fonts.nav` to
  the Display font to keep them). The Typography panel shows it after Display and Body.

- **Where the header's menu sits, `header.json` `menu` (#21).** `"menu": { "col": 21, "span": 60,
  "row": 2, "rows": 4 }` is the nav's area on the header's own grid (120 columns, as many rows
  as the header has; `src/render/header-menu.js`). Every key is optional and a default is left
  out: col 1, span 120, row 1, and no `rows` (down to the header's bottom edge). The items sit
  in the middle of it, across and down. Without `menu` the published header is the markup it
  always was; with one the nav is inside `<div class="header__grid">`. Desktop only. `ewcms
  check` refuses anything but whole numbers inside the grid.

- **Each widget type declares its own checks (#19).** `validate.js`, `layout/bindings.js`,
  `layout/missing.js` and the editor's `template-origin.js` no longer name a widget type; they
  ask its definition: `inTemplate.check`, `inTemplate.source`, `inTemplate.keys` with
  `templateOnly`, `ownItems`, `checkBindings`, `goneIfEmpty` and `templateOf` (the format: the
  top of `src/widgets/index.js`). A site's own widget can declare the same. The retired template
  widgets (`sideBySide`, `toggle`) are `RETIRED_TEMPLATE_WIDGETS`. The list of types in "is not a
  widget type" now names every type a template takes (the List too).

- **A section's background image (new).** A section can have `background` `{ image, fit, shade,
  place, tile }`: an image under its widgets, `fit` `cover` (default), `contain` or `repeat`
  (tiles `tile`% of the section's width, 5–100, default 25), a `shade` veil of the role
  Background over it (0–100, default 50; `color-mix`, not opacity) and a `place` (default
  `center`). Defaults are left out on save; `ewcms check` checks it. Sections without one are
  unchanged.

- **Role colors (new).** The mappings in `content/theme.json` are `roleColors`; the site, a
  section, the header and the footer pick one with `roleColorsName`. The class is `rc-<name>`;
  the page's stylesheet is `<style id="role-colors">`. Theme.json `color` (`brand`,
  `themeColor`, `scheme`) is unchanged. The editor labels are **Role colors** and **Site role
  colors** (Theme › Color). Left out, the engine's defaults apply. `ewcms check` reports a
  leftover `colorThemes` / `colorTheme` and names the new keys. Per-text-style colors live in
  `textStyles` (not `typography`, which stays the sizes and fonts). Heading is a text style, not
  a role: the 11 roles do not include `heading`; a leftover `heading` key belongs under
  `textStyles`. A fill with no color of its own is `"transparent"` (not `"none"`). No site had
  these keys saved, so there is no pin migration for them.

- **Fixed: `$` in Custom code is left as written.** Filling the page shell no longer treats `$'`, `$&` or `$$` in a snippet (or in the rendered head and body) as `String.replace` commands.

- **Map, Video and Embed.** Three widget types on one shared frame (`src/widgets/embed/`): Map
  (an address or a Google Maps link), Video (YouTube or Vimeo; YouTube via
  `youtube-nocookie.com`), Embed (an iframe or a page URL; a bare `<script>` is rejected).
  Content is the value field plus an ErrorRow if it is invalid; the ratio is Layout Size
  (Video and Map default to Aspect 16:9, Embed to Auto). They load regardless of the cookie
  banner. Empty or invalid widgets are left out of the published page. The stored keys are Map
  `address`, Video `url` (not `link`: that name is reserved for layout), Embed `code`. A pasted
  Google Maps embed iframe uses its `src` as written; other HTML on a Map is an error. Video
  keeps `#t=` start times, a Vimeo privacy hash, and `list=` when `v=` is present; it accepts a
  bare host, a pasted iframe, and `vimeo.com/channels/…/ID`; a playlist or channel/handle gets a
  specific error. Embed rejects `http:` links, clamps extreme aspect ratios to 1:8…8:1, and
  says scripts belong in Custom code (it runs on every page). The Video field is labelled a
  YouTube or Vimeo URL. Typing in these fields commits after 600 ms, or on blur / Enter / when
  the popup closes, so the preview does not reload the iframe on every keystroke.

- **Cookie banner.** Site setting `cookieBanner` (optional `cookieBannerText`), off by default.
  Accept / Decline only; the choice is `localStorage['ewcms:consent']`. When the banner is on,
  a Cookie settings link in the site footer reopens it (always in the flow, so nothing jumps
  after a choice). Declining after an earlier Accept reloads the page so already-injected
  snippets stop; a first Decline does not (and nothing reloads in `?edit`). The labels, the
  default text, and iframe titles (Map, Video, Embed) use the engine's per-language strings
  (`t(ctx, …)`); Dutch is built in (`lang: "nl"`). `cookieBannerText` still overrides the
  default text. Role colors, hidden in the `?edit` preview. Does not gate Map, Video or Embed.

- **Custom code Needs consent.** Each slot is stored as `{ html, needsConsent }` (`true` or
  `false`; never a plain string). Gated snippets are stored in a JSON blob and injected after
  Accept (and on later visits with `accept`); they never run when the banner is off. The row
  meta appends ` · Needs consent`. Ordinary snippets still prerender as before. `ewcms check`
  rejects a leftover string and names `{ html, needsConsent }`.

- **Custom code.** Site-wide HTML/JS snippets (`customCode` on `site.json`: `{ headEnd, bodyEnd }`,
  each `{ html, needsConsent }`). Inserted raw, omitted in the `?edit` preview. Site
  code lives outside `<main>` and runs once per visit. Custom code is not per page:
  `ewcms check` rejects a `customCode` key on a page. Empty keys are omitted; a leftover
  `head` key is a check error (rename it to `headEnd`).

- **Fixed: the page no longer shakes when the window is resized to some widths.** Two loops, both
  with a classic scrollbar (not the overlay one of a trackpad). (1) The body had
  `overflow-x: hidden`, which made it a scroller of its own: where something poked out below its
  last row (a list item's text, seen at 320-360px wide on the home page) it got a scrollbar
  inside the page, 15px narrower, every cell and height changed, the overflow went and the
  scrollbar with it, and so on every frame. The body now clips with `overflow-x: clip` (the html
  already did), so it is never a scroller. (2) A page about as tall as the window did the same
  with the window's own scrollbar (its height follows its width). When the page's width flips
  with no resize in between, the html now keeps the scrollbar's room (`scrollbar-gutter: stable`,
  set from `modules/gutter.js`) until the window has moved on by two scrollbars; a page that
  doesn't loop never has it, so a short page keeps its full width. Nothing else changes.

- **A removed or retired key is a warning, not an error.** Old content loads again in the dev
  server and the editor (`assertContent` no longer throws for it; the editor's error overlay
  stayed up on a leftover `style.background`), and `ewcms check` lists it under warnings; the
  renderer ignores the key. This covers an item template's `style.background` /
  `style.hoverBackground` and the style keys the template grid took over (`padding`, `spacing`,
  `photoRatio`, `photoFit`, `photoPlacement`, `textOverPhoto`, `align`, `titleSize`: a site
  template's are no longer rendered), a template's `opens` / `photoFirst`, a template widget's
  `details`, `grow` and a photo's `config.width`, a widget's `z`, `header.json` and
  `strings.json` `footer`, and a [param] page's `template`. Real problems stay errors: a wrong
  value, a retired widget type (Photo grid, Side by side, the toggle …), an old shape the
  renderer can't read (`field` / `bind` parts, a `where` rule's `field`).

- **Off counts nowhere in the published output.** A widget that is off (`config.enabled: false`),
  or one in a section that is off, no longer names its page (`<title>`, the curtain), and a
  [param] page whose main widget is off (or sits in a section that is off) builds no item pages:
  `ewcms check` says "No pages are built: the main widget is hidden (or its section is): show
  it". The editor still gets those pages to edit on (unbuilt, noindex), as before.

- **A widget that is off is left out of the published page.** `config.enabled: false` on a page's
  or footer's widget now drops it from the built HTML, as a section that is off (it used to be
  there with `hidden`). A template's widgets were already left out. The editor's preview still
  renders it hidden, so it can be switched on live. The key stays `config.enabled`.

- **One role colors check and one class helper for every kind.** `theme.json` `roleColorsName`, a
  section's and `header.json`'s are checked by one function (`roleColorsProblems`, colors.js) and
  get their `rc-<name>` class from one (`withRoleColors`). The message is now the same everywhere:
  `"roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "blue"`
  (a section's still starts with its name).

- **One grid check for every widget (`gridProblems`).** A template's widgets and the Summary and details widget
  are checked as a page's are: layout, `size`, `aspect`, `layer`, `box`, `place`, `scale` and
  `config.enabled`. A bad `box`, `place` or `scale` in a template used to pass `ewcms check` and
  render anyway; it is now a problem. A template's messages read as a page's
  (`sections.0.widgets.2: "size" must be …`).

- **The header's height in grid rows: `header.json` `rows` and `rowsPhone`.** Whole numbers from 1
  to 30 (`ewcms check`); a row is a contained section's square cell (`--grid-row`), so the header
  grows with the window as the sections' rows do. An unset `rowsPhone` is the same number of rows
  as `rows`. Site-wide, no per-page value. They set `--header-h` in the head, over the theme's
  `tokens.scss`. Not breaking: without them the theme's `--header-h` is the height, as before.
  **A site can drop its `tokens.scss` `--header-h` (and its phone value) once it sets `rows`.**
- **A page's own palette: the page file's `palette`.** 5 entries, slot 1 first, each `"#rrggbb"`
  or `null` (that slot is the site's); left out, the site's palette (`ewcms check` validates it).
  Its slots go on `:root` for that page (the head, then the view's `data-palette` on `<html>` on
  each page change, instantly for now). Nothing is rendered for a page without one.

- **Palette and role colors (step 1 of the color plan, no UI yet).** `content/theme.json` can set
  `palette` (5 × `#rrggbb`, slot 1 the calm, background end), `roleColors` (Lightest, Light,
  Accent, Dark, Darkest: each of the 11 roles a palette slot 1-5, a custom `#rgb`/`#rrggbb`, or
  `"transparent"` on fills: Background, Button, Line, Header) and `roleColorsName` (the site role colors,
  default `darkest`). Left out, the engine's defaults apply. The page head gets one static
  `<style id="role-colors">`: `--palette-1…5`, each role colors' `--color-*` roles on `.rc-<name>`
  (the site role colors on `:root` too) and the smart colors (`--smart-*`, worked out with
  `color-mix`). A palette set in theme.json is on `:root:root`; until a site has one,
  `color.brand` stands in for slot 4. `ewcms check` validates the shape and warns about text
  under WCAG contrast against its nearest real background. Nothing reads the roles yet.
- **Sections, the header and the phone menu pick a role colors (step 2).** A section (page or
  footer) and `content/header.json` take `"roleColorsName": "<name>"`, rendered as class
  `rc-<name>`; left out, they follow the site role colors. A section that picks one paints its
  background edge to edge (contained or not) and sets its text color. `ewcms check` flags an
  unknown name.
- **Chrome and widgets read roles and smart colors only (step 3).** Text, backgrounds, lines,
  the header (Header, Header text; its bar is the smart Header glass), the phone menu, the
  curtain (Curtain, Curtain text), glass (Background a step toward Text, tinted by Button),
  links in text (Link, Link hover), focus rings, selection and form fields follow the color
  theme of the section, header or page they are in. The default site's `tokens.scss` drops its
  color literals and its `theme.json` gets the palette that draws the same look. A guard test
  allows no hex, `rgb()` or `hsl()` in the client, the widgets or the default theme but the
  named shades, scrims, the error color and text over a photo.
- **Sub-roles: text styles and templates (step 4).** A role colors can set each text style's
  color (`roleColors.<name>.textStyles.<text style>`, `--color-type-<text style>`); unset, every
  text style follows Text (Paragraph, Label and Small: not a faded color any more). It can set a template's roles too
  (`roleColors.<name>.templates."<template id>"`, e.g. `"preset:card"` or `"t-ab12"`:
  Background, Text, Link, Button, Button text, Line and its text styles), for its items
  only (class `tpl-<id>`). A template is its own thing: one made from a preset or another
  template (Duplicate) gets a copy of its parent's sub-roles in `content/theme.json`, once (the
  editor copies them from its theme.json, unsaved edits too, as one undo step; theme.json is then
  unsaved until Save); `basedOn` stays a note and is never followed (a template with no entry of its own uses the
  section's roles). A Background a template sets paints its items when the item style's fill
  is left empty; Transparent is always see-through, Surface a surface of it. `ewcms check` reads a
  template's text against what renders under it: with fill Transparent (Plain, Photo, a site template
  whose style says Transparent) the section's background, not the template's Background. `ewcms check` checks a template's text against its own Background.
- **The editor's preview follows theme.json's role colors in place:** a palette, role or
  sub-role edit rewrites the page's `<style id="color-themes">` (no reload), as it already does
  the theme's CSS variables.
- **`ewcms check` names color tokens a site's `tokens.scss` still sets** (the old aliases
  `--bg`, `--fg`, `--muted`, `--brand`, …, the retired `--btn-bg`, `--nav-active-bg`, … and
  `--type-<style>-color`): they color nothing of the engine, so it says to put the colors in
  `content/theme.json` `palette` / `roleColors` and drop them.

- **Buttons take a mode from the role colors' Button role: a color, glass or transparent.** Button (a
  theme's or a template's) is a palette slot or `#hex` (a solid fill), `"glass"` (the glass pill,
  the default in every theme, so a site that sets nothing looks as before) or `"transparent"` (text
  only). The Button widget, the Form's Send and the header's CTA read it; Button text applies in
  all modes (its defaults are each theme's Text, as the pill's text was); hover and pressed are
  the smart Button hover / Button pressed, with their own rule for glass (the glass a step and two
  lighter) and transparent (Text at 10% / 18%), so hover always shows. The glass is tinted by Accent now,
  not Button (the same slot in Accent, Dark and Darkest; Lightest and Light move from slot 1 to
  their Accent). A template that sets Text but no Button text: its glass or no-fill button's text
  follows its Text. Only once some Button is not glass does the color-themes style write the
  `.btn` fill per theme. `ewcms check` takes `"glass"` on Button only; the contrast check reads
  Button text on the button color, or on the section's Background for glass and transparent. The
  chrome (a header with no role colors of its own) works its smart colors out with the site
  theme's modes. No per-button setting and no editor field yet (the Color card is step 5).

- **docs/COLORS.md: the colors a site's CSS may use.** The palette (`--palette-1…5`), the 11
  roles (`--color-*`) and the text-style sub-roles, the smart colors (`--smart-*`) and the Button
  modes (glass, transparent, slot, hex), with the code's names (a test keeps them in step). Prefer roles
  over palette slots, so a section's role colors keeps working; overriding a color is the
  exception. The default site's `theme/tokens.scss` points to it.

### Editor

- **The "Outside the widgets" card is gone from the Sections tab (#27).** Animated elements
  outside the sections (such as `page.title`) are no longer listed in the editor; their settings
  in `content/animations.json` are unchanged and still play. Animations get reworked later.

- **Header › Menu is a tree (#25).** The menu shows as compact Pages rows (one shared
  `PageRow.svelte` for the Pages list and the menu), dropdown links nested under their item;
  drag to reorder among siblings, **+** adds a link inside a top item. Double-click a row for
  its settings pop-up (`SettingsPopup` tone `page`, the rows' warm colours). The "Dropdown
  links" list is gone from the pop-up: the tree shows them. **Set as home page** in a page
  link's pop-up points the `/` route at that page (new `pages` op `home`): its old address
  redirects to `/`, the old home page moves to `/old-home/`. No content format change.
  The list drop line is one `drop-line` mixin (ListField, ListItemRow, ImageList, WidgetRow,
  PageRow).

- **The preview renders sections in the editor (#15).** A change that needs new HTML (a key in
  `renderOnChange`, a widget or section added or copied, the page backdrop) is rendered in the
  browser with the same `renderSection` as the dev server's pages
  (`src/editor/preview-render.js`, `src/render/preview-sections.js`), from the editor's copy of
  the content, the full media manifest and `images.json`: no request, no wait.
  `POST /__editor/render` is gone. `test/preview-parity.test.mjs` checks that every section of
  the fixture sites, the default site and a page with every widget type is the server's HTML.
- **A new local image shows at once (#15).** An upload to `media/` answers once the file is
  saved; its sizes are made after it, and `POST /__editor/media/sizes` answers when they exist.
  Until then the preview's `<img>` shows the upload itself; the section is swapped, with its
  `srcset`, once the sizes are there. Writing the sizes no longer reloads the preview.

- **Screenshots on Playwright, waiting for a ready flag (#30).** `bun run mock` and
  `bun run editor:shot` share one screenshot module (`scripts/shot.mjs`) that drives the
  installed Chrome through the Playwright library; the hand-written DevTools-protocol client
  (`scripts/chrome-cdp.mjs`) is gone. The sandbox and the editor set `data-ready` on their root
  once drawn with the fonts in (`src/editor/lib/page-ready.js`), and the shot waits for it with
  no time limit, so a cold dev server no longer times out after 30 s. After a `--click` /
  `--js` step the flag is checked again (fonts, running animations and slides). Bad
  `--width` / `--height` / `--dpr` values fail with a clear message. Same flags as before,
  DPR 1 by default.

- **Pages list: row buttons and the drag grip rest at `--c-text-faint`, not opacity 0.3.** The
  action buttons and the grip no longer use `opacity`. At rest they are `--c-text-faint`
  (`#4f4f4d`). When the row is hovered, focused, selected or dragged, the buttons go to
  `--c-text` (`#f2efe9`) and the grip goes to `--c-text-muted` (`#868582`), the grip's usual
  color. The page-row entry is gone from the allowlist in `test/opacity-tokens.test.mjs`.

- **One reset arrow: `ResetArrow.svelte`.** The field label's reset and the color fill's reset were two copies of the same quiet rotate-left. They are now one component, and the motion element row's reset uses it too. Its size is context: 16px on a theme card's bar, 24px (`--size-label`) in a field's label, where it is a ghost hit area. The reserved slot uses the same size, so nothing jumps. `test/reset-arrow.test.mjs` fails on a hand-written reset copy.

- **The header's status dot is the shared 6px unsaved dot, and its slot is always kept.** It was
  8px and left out of the page while the editor was checking, so the status line moved when it
  showed. It now uses the `unsaved-dot` mixin (`--size-unsaved`, 6px), like every field, card and
  row dot, and stays in place hidden while checking. Its colors stay: yellow with unsaved or
  unpublished changes, green when all is published. `test/unsaved-dots.test.mjs` fails on a dot
  sized by hand.

- **The editor's sideways slide uses the editor chrome motion tokens.** `lib/slide.js` had its own
  0.35s and a 0.08s end crossfade. The slide is now `--dur-base` (0.3s) with the open / close ease
  of `grow.js` (`power2.out`), and the crossfade `--dur-fast` (0.2s). These are editor tokens in
  `styles/_tokens.scss`; the website's Animations area (animations.json) does not set them.
  `test/dur-tokens.test.mjs` fails on a raw duration in the editor's JS motion code.

- **MOCKUP-PROTOCOL.md: the section card's dot is the yellow unsaved dot.** It still described a
  6px accent (`#33ccff`) "changed" dot before the title; it is the yellow unsaved dot after the
  title, its room kept. The "buttons rest at 30%" note and the 24px icon buttons are updated to the
  shared Button (not dimmed at rest, icon-only 32×32).

- **Buttons in a field's label row are 24px (`--size-label`).** The label row is exactly that
  height, so a 32px button no longer stretches it. The label sets `--btn-height` to
  `--size-label`; Button reads it for its height and its icon-only width, and stays 32px
  outside a label. No size prop. The reset arrow is a 24×24 ghost hit area (no fill at rest,
  `--field-hover` on hover; the glyph stays small) and its reserved slot is 24px, so nothing
  jumps when it appears. The source link keeps its underlined 16px text in a 24px-tall box.
  The fill opacity stepper grows from 20px to 24px. The compact Select stays 24px. Unchanged:
  the (i) at 16px, the unsaved dot at 6px, and the Switch at 20px.

- **The editor's Button has five looks: default, primary, danger, ghost, link.** The earlier
  extra looks and props (the filled icon square, the bare icon utility, the toolbar, menu-row,
  text, dashed and subtle looks, the file-name button and the size prop) are gone; nothing used
  the size prop any more. An icon and no visible text is
  automatically a 32×32 square, in any look; its accessible name is `aria-label`. Ghost has no
  fill at rest and the normal text color (`--c-text`); on hover it gets `--field-hover` and white
  text, 32px, 8px radius, and works labelled or icon-only. The bare icon utilities, the preview
  widget toolbar and the old text / tiny buttons are ghost. New `wide` (a boolean, separate from
  the look) is full width: the empty section's Add widget, SectionsList Add section and Popover
  menu rows (left-aligned with `role="menuitem"`). A source-backed field's source button is
  `variant="link"`, as written (`people.json`). The PagesList Add page + stays a filled default
  32×32. `test/button-unify.test.mjs` guards the five looks, forbids the removed names, and
  stops hand-written button looks outside Button.

- **Editor chrome opacities use `--o-disabled` and `--o-dim`.** Raw mid-values are gone:
  a blocked widget row uses `--o-disabled`, a bound field image and a section-setting
  icon use `--o-dim`, a segmented-control icon inherits the button color, and a role
  chip's line is `color-mix` of `--tx` at 70%. The Pages list Not in the menu filter
  (`All` / `This folder`) is a `SegmentedControl` (the 24px hand-written pill is gone).
  `test/opacity-tokens.test.mjs` fails on any other `opacity:` in `src/editor` svelte/scss,
  with an allowlist for the page-row button reveal (still being decided). The button
  guard also catches a hand-written `button {` look.


- **The default action button is 32px, the same as a field.** `Button.svelte` uses
  `--size-control` at rest; `size="small"` is gone (only `size="tiny"` remains, for the 24px
  “+ Add widget” text button). A source-backed field's file button uses `variant="file"`, so
  the name stays as written (`people.json`, not uppercase). A page-row delete confirm is a
  labelled danger Delete and a normal Cancel, not a hand-written icon-only trash. `test/button-unify.test.mjs`
  guards the height, forbids `size="small"`, and stops a copy of the old `.ask-btns` button styles.

- **Sources on a narrow window is one pane at a time (#5).** Below 640px (the window's
  own width) the item list fills the window; opening an item slides its fields in from the
  right with the header (an opaque card, no fade). Back on the item returns to the list,
  Back on the list to the files. At 640px and above the list and the fields sit side by
  side, as before. The same shell is `ExplorerSplit.svelte`, for Media later.

- **A widget type with no `renderOnChange` is not registered (#15).** The registry
  (`registerType` in `src/widgets/index.js`, used by the built-ins and by `registerWidgets`)
  is the one place that requires the list. An empty list is valid. A Button now declares
  `renderOnChange: []`. The Quote example widget and docs/widgets.md say so.
  `test/render-on-change.test.mjs` guards it: a type with no list is not in Add widget and the
  console warns.

- **The preview renders on the server only when a widget says so (#15, phase 1).** Typing a
  Button's URL (or anything else that only changes a link, text or CSS value) no longer calls
  `/__editor/render` and no longer rebuilds the page's animations. A widget type lists the keys
  that do need new HTML in `renderOnChange` (`"src"`, `"config.template"`; a site's own widget
  must declare its own, or `[]` if nothing re-renders), a section its background image and
  fit; the type, source and `config.missing` of every widget, and a value bound to an item's
  property, always do (`renderKeyOf`, `src/widgets/index.js`). A Button's link is set on its
  element in place (`inPlace: { on, href: true }`, a span becomes a link and back), a deleted
  widget's element is removed and the editor markers of the others follow their new index, the
  header's labels (nav, "all" links, CTA) and the site name are written in place and no longer
  reload the preview. `test/render-on-change.test.mjs` guards it.

- **The header has no Clock label, and Site settings has no Time zone field.** The Labels
  card keeps the phone Menu and Close texts. The preview no longer pauses a clock pulse
  (there is none).

- **The header's menu is selected, moved and resized in the preview like a widget (#21).** With
  the Header open, a click on the menu picks it: the widgets' handles, size tag (`60×4 · 2×21`,
  no Auto toggle) and grid, a drag, the arrow keys and Undo, one step each. It is written to
  `header.json` `menu` (defaults left out; the whole header again removes it), applied in the
  preview at once, no reload. It never opens a pop-up. The overlay's scope for it is `hdrOpen`
  (`overlay.js`), its module `src/editor/header-menu.js`.

- **The section pop-up has Layout and Style tabs; a shared Slider field.** Style holds Role
  colors and Background image, then, once an image is set, Fit (Cover / Contain / Repeat; Repeat
  adds Tile), Shade and Place. The last tab is kept, as in the widget pop-up. `Field
  type="slider"` (`Slider.svelte`) is the editor's one range control: a full row, a 4-character
  number box with the unit outside; a test keeps hand-written range inputs out.

- **Widgets left flush under another follow it automatically (gap 0).** Drop or resize a widget
  so its top sits on another widget's bottom (their columns overlapping) and the editor writes
  the usual link `{ to, gap: 0 }` on the layout being edited (desktop or phone). A solid accent
  bar marks the joined edge; **Detach** there and in the Layout tab unlinks and leaves the
  widget where it is. Existing pages are not rewritten on load. A follow with a gap (the
  circles) still works as before; moving a gap-0 follow off the edge unlinks it. Detach sits
  along the bar, off the mid-line, so the centre handle and the follow circles do not cover
  it (on a narrow join, just below the bar).

- **A duplicated group keeps the follow links between its members.** If B follows A and both
  are copied, B' follows A' with the same gap, on the desktop and phone layouts. A follow of a
  widget left outside the group is still dropped. Auto-follow is not run on the copies, so a
  flush pair is not linked twice.

- **A duplicated widget lands slightly offset from the original (F45).** The copy is two cells
  right and two down (two left when it would pass the section's right edge), so it is a
  visible separate copy you can pick up and move. Other widgets stay where they are: no
  automatic re-layout. The same for a group, which keeps its shape. The copy is selected
  afterwards.

- **A template Button's Link picker (and every template field's "its value" picker) opens again (F17).**
  Its option list had two groups with no name (Custom, Text with properties), which the list used as
  the same key and refused to draw. Groups are always keyed by position, so two groups with
  the same name do not clash either.

- **A new Text widget no longer keeps "Some text." in front of what you type (F36).** It stores no
  text now: "Some text." is a grey placeholder the editor draws while the line is empty (never saved,
  never on the published page). A Text widget made before, still holding exactly "Some text.", has
  all of it selected when you start editing, so typing replaces it.

- **The widget toolbar size badge uses × for the place too.** The readout is still the
  size and the place (`60×34 · 39×1`: span×rows, then row×column). The colon between
  row and column is gone, so both parts use the same ×.

- **Fixed: the line from a widget or section row to its settings pop-up stays on the row's
  left and is drawn under the pop-up.** On a narrow editor the pages panel sits under the
  pop-up; the line used to attach to the covered row's right, so it ran diagonally across
  the pop-up (z-index above the panel) and looked like it ended on the right of a Content
  field. It now only considers the row's left edge, and `--z-connector` sits below `--z-popup`.

- **Field errors grow in.** A validation error under a field is `ErrorRow` (a Hint that opens from height 0 with the shared `grow` transition, nothing reserved when there is no error). `Field` takes `error={message}`; GroupFields, the widget source “property missing” note, and the preview toolbar’s unsafe-link note use it.

- **Add widget has no search field.** With the built-ins there are only a handful of types;
  arrow keys still move between tiles.

- **The page's SEO tab is Settings.** The tab id is `page-settings` (never `settings`: that is the Site settings area). A saved `pageTab` or `pagetab:*` value `seo` opens Settings. Inside: a Collapsible card, SEO (the fields, search result and share card), key `page-settings:<file>:seo`. Custom code is site-wide (Site settings), not on the page.

- **Custom code in Site settings.** Each slot is a `ListItemRow`
  (always a meta line: `Empty` or `GA4 · 8 lines`); a click opens a `SettingsPopup`
  (section tone, no Locate) with a `prism-code-editor` (HTML and embedded script),
  connected by the existing `PopupConnector` line. The open row uses `--c-lirow-sel`;
  the rest fill is `--c-code-row` (`--gray-2a`). The unsaved dot sits after the slot
  name in reserved room (and on ListItemRow icon rows with no grip generally).

- **Card and Collapsible are separate jobs.** `Card.svelte` is a titled box that never closes (title bar, optional `bar` snippet, body, optional `foot`; selected, off, unsaved, click to select, double-click to enter). `Collapsible.svelte` is a Card that opens and closes (caret, `ui.sections` key, GSAP grow). `SectionCard.svelte` is built on Card, not on Collapsible's old always-open `onenter` mode, which is gone.

- **One shared Button for editor actions.** WidgetToolbar, the About update buttons, SettingsPopup
  Locate / Close, ViewTop Back, SectionsList “Add section”, an empty section’s “Add widget”,
  SectionToolbar’s template “Add widget” and its ⋯ menu items, and the inline text links
  (Page entrance settings, Customize timing) all use `Button.svelte`. New looks on Button:
  `variant` toolbar, option, ghost, text, dashed, subtle, link, and `size="tiny"` (with
  `text`). A raw `<button>` is only for the inside of another control; `test/button-unify.test.mjs`
  holds the allowlist. Dead one-off button styles (and the global `.link` rule) are gone.
  The controls look as they did, except About’s Later / Update (and Done / Copy log / Retry),
  which take the stock small Button (radius, inset ring, letter-spacing, default color).

- **Three editor durations: `--dur-fast` 0.2s, `--dur-base` 0.3s, `--dur-slow` 0.5s.** Hovers,
  focus, chevron/caret rotations, timeline bars and the Position arrow use `--dur-fast`; card
  and widget-card open/close (`grow`, Collapsible), fades and the selected slide use
  `--dur-base`; the App preview resize and the AboutModal bar use `--dur-slow` (the bar's ease
  is `--ease-out`). GSAP reads `--dur-base` in seconds through `T`. Timeline nudge steps, the
  Select type-ahead window, and reduced-motion handling are unchanged.

- **One ordered list of editor-wide layers: `--z-*` in `_tokens.scss`.** WidgetToolbar, SettingsPopup,
  PopupConnector, Popover, and the preview overlay (and its box) use today's values as tokens
  (`--z-toolbar` 20, `--z-popup` 40, `--z-connector` 41, `--z-popover`, `--z-overlay`,
  `--z-overlay-box`). The overlay's injected CSS reads them through `T`, the same way it reads
  colors. Local 1–3 stacking inside a component is unchanged. The layers look as they did.

- **One color-picker popover: ColorPickerPopover.** ColorSlot and Theme › Color's Custom
  (ColorPart) open `ColorPicker` only through this 288px `Popover`. While it is open it holds
  one undo step (`holdKey`); closing, unmounting, or switching the key (another role's Custom)
  releases and, if still open, holds the new key. ColorPart's back bar (arrow and the role
  name) is its `head` snippet. The pickers look as they did.

- **One click-to-open row: ListItemRow.** `ExplorerRow`, `AreaCard` and the Sources items'
  hand-built `.srow` are the one `ListItemRow` now (`tone` `area` or `modal`). The grip, the
  main click, edit and remove sit inside the same box as sibling buttons; the › is last, and
  only when the row opens a panel or jumps to a place. Keyboard focus rings the whole box. A
  grip's Alt+↑/↓ moves the row (Sources items gain it from the same component; rows without a
  grip are not reorderable). Drag by the grip is as it was.

- **One field system: motion fields use Field.** `MotionField` is a thin caller of `Field` (number,
  text, a segmented row, an ease, or a duration + ease pair). The `.f` chrome is gone. Every motion
  number is a Field number (with − / + and a unit); the range sliders on motion numbers, Scroll and
  Shade are gone (the curtain timeline and the color picker keep their sliders). The duration +
  ease pair is a grid (`1fr 2fr`, 8px gap) of a Field number and a compact `EasePicker`. The ease
  picker's corners use the same radius as a Field input (`--radius-md`). A Field gains `view`
  (`edit`, `read`, `inherit`, `dim`), `unit`, `suggestions`, and a `reset` slot that always keeps
  its 16px (hidden when off, so nothing shifts). Motion labels are Field's 11px muted 24px row
  (the Animation editor grows 4px per field). The “Curtain” headings on the Page entrance
  panels are the same 11px as the field labels, medium weight, muted, title case (no uppercase
  or letter-spacing), on a 24px row; “Page fade” and “Backdrop” stay as they were.

- **One settings pop-up.** A widget's and a section's settings windows are the one `SettingsPopup`
  now; the copy (`SectionPopup` as `WidgetPopup`'s twin: its own drag, placement, header, Locate,
  ×, Esc and class names) is gone, and the line to the card is drawn by it. The widget's keeps
  its card color and accent, the section's its grey; both are 380px wide (the section's already
  was, only a comment said 360) and look exactly as before. The CSS classes are `.spop` /
  `.spop--widget` / `.spop--section` now (one `.wpop` / `.spop` pair before).

- **One dropdown: Select and the Style list use Dropdown.** The option list is a `Dropdown` on the `Popover` shell (no tip, 4px gap, `width="fit"`: at least the trigger, as wide as the content, at most the pane minus 16px). Select keeps its combobox, type-ahead, search and groups; a compact Select's list is `align="end"`. The widget toolbar's Style list shows typography specimens in the `option` snippet; the tick is on the right edge of every row (it was after the tag). Select's `place()` / `.sel__list` shell and the Style list's `.btb__pop.is-list` shell are gone. The list has the Popover's fill `#101010`, ring `#262626` and shadow, a `#3CF` tick, and the selected tint `#14272D`. Inside a modal it measures against the dialog, not the window.

- **One ⋯ menu: the section toolbar uses Popover.** The section toolbar's more menu is a
  `Popover` with a tip, `align="end"`, and `width={200}` (`role="menu"`; Hide section and
  Duplicate stay local). Its own `placeMenu()` and `.more` shell are gone. The menu is the
  Popover's fill `#101010` and ring `#262626` (it was `#212121` with an inset line), sits 5px
  from the button (it was 4px), has a 6px tip, and is padded 8px (it was 4px). When there is
  no room below, it flips above the button.

- **One help note: InfoHelp uses Popover.** The (i) note is a `Popover` with `tone="info"` (the
  help-note fill and ring tokens; the tip follows them). Its own `place()` and `.ih__note` shell
  are gone. The note is padded 8px all round (it was 8×12), uses the Popover's shadow
  (`0 12px 32px`), sits 5px from the icon (it was 6px), and its tip is 6px (it was 8px). The (i)
  button is as it was.

- **A section card's header is as high as a widget's row, and a widget row has no empty gap.** The
  title bar of a section card (Sections tab, and the template editor's card) is 48px with the
  title centred, like a widget row; the widgets and everything below move down 16px per card. A
  widget row without animated elements no longer reserves the chevron's 16px column: its title
  starts 20px further left (52px to 32px from the row's edge), the same place as in the template
  editor; rows with animated elements are as they were. In the template editor the card's title
  is now 12px in like its rows (it was 8px).

- **Fixed: a deselected section kept its pop-up, and a widget's line went to the middle of the whole
  card.** A click on the Sections list's empty space deselected the section but left its settings
  pop-up open; the pop-up now goes with its selection. The line from a widget card to its pop-up
  ends at the middle of the card's head row (the 48px row), not of the whole card with its
  Animation body, and follows it as the panel scrolls or the card opens and closes.

- **One hint, with warn and error looks.** Every line of explanation, empty state and warning in the
  editor (about 75 places) is the one `Hint` now; the `.hint` / `.hint.small` class and its
  per-panel copies are gone. A plain hint is muted text, 11px on 16px lines, so the ones that were
  12px on 18px lines are a little smaller and 2px shorter per line. `tone="warn"` (amber) and
  `tone="error"` (red) draw the same box with a triangle in the same place: the redirect
  warning, the page head's "no pages are built" line, the widget source's missing-property note
  and Publish's blocked and error notes use them (Publish's red ring is gone). The box fill is
  worked out per surface, so it reads the same on a panel and on the widget pop-up. Warnings
  announce themselves (`status`, errors `alert`); a button inside works as before.

- **One segmented control, with arrow keys.** Every joined group of buttons (Source, Size, Content
  box, the aspect ratios, Kind in Add page, the color roles' Button fill, Curtain on this page,
  the Motion segments and the animation scope, the Desktop | Phone toggle, a section's Height and
  Width, the widget's Layer, and every Field of type `seg`) is the one `SegmentedControl` now; its
  look lives there only (`.seg`, `.hset`), and the per-place copies are gone. Looks the same,
  pixel for pixel. A group of choices is a radio group: one tab stop (the picked one) and the arrow
  keys move and pick (Left / Up before, Right / Down after, wrapping; Home / End jump); the Motion
  and animation-scope groups had no roles at all, they have them now. The Layer buttons are the
  same group in its `buttons` mode: each an action of its own, nothing picked. A test
  (`segmented-unify`) keeps hand-written groups out.

- **One switch: every on/off switch is a `Switch`.** The seven hand-written ones (a Field's
  Boolean, the header's CTA, Shrink to fit, Own page, a value's Custom, the Backdrop, Main widget) are
  the one `Switch` now: a checkbox with `role="switch"`, its look (`.switch`, and its place at the
  end of a label row, a heading or a value's top row) in that one file. Looks the same, pixel for
  pixel. Three had no accessible name and have one now: a Boolean field (its label), the Backdrop's
  (Show the backdrop) and the Main widget's. A test (`switch-unify`) keeps hand-written ones out.

- **One field system: every label + control is a Field.** The hand-written `.tf` / `.tf__label`
  copies (about 20 components: the modals, Site settings, Redirects, SEO, the Header, the Curtain
  and Fade, the Scroll backdrop, color roles, the widget popup's Source, Layout and List rows, …)
  are Field now, so the label row, its `--gap-label`, the changed dot, the focus color, the tip
  and the reset arrow come from one place. Field gained the slots the copies needed: `children` (a
  control of your own), `actions` (the end of the label row: a switch, a button, a hex),
  `labelContent` (before the dot), `labelId` / `labelFor`, `wrap` (a click on the row reaches the
  control), `class`, and `type="none"`; the select type also takes `{ value, label }` options.
  The per-place label CSS is gone (`.hreset`, `.crole.is-unsaved`, `.wl__scale*`, `.media-uses`,
  `.entrance__ease`, the Curtain's absolute Replay, the Backdrop pair's label override). Looks the
  same, except: a List's or photo list's title is 8px (`--gap-label`) above its rows, not 16px
  (Redirects, the Header's dropdown links, Scroll backdrop photos, the Content tab's lists); the
  List's **Show only items where** row is 8px under its label like the fields around it; the
  Curtain's **Total duration** label row holds Replay (32px, like any label row with a button), so
  the card is 8px taller; the Scroll backdrop's Parallax and Scrub switches sit in the standard
  24px label row (4px higher); **Shrink to fit** and **Main widget** use the quiet label color;
  a section's phone-height reset is Field's reset arrow (at the row end, only when the phone has
  its own height). Tip buttons read "About <label>". A test (`field-unify`) keeps it that way.

- **A line from the open widget or section card to its settings pop-up.** While the pop-up is
  open, a 2px solid line (the widget's teal, or a solid `#bcbcbc` on a section — the selected
  card's ring, peek white over the card, no opacity) runs from the middle of the card's left or
  right edge (a section's title bar) to the pop-up header, with a short stub at each end, then a
  cubic curve with horizontal tangents — the same path for both. It is a plain horizontal line
  only when the two ends sit at the same height; a small vertical offset is still a curve. The
  open card and the pop-up share a 2px ring in the same color (inset and outside shadows, no
  layout shift). The line hides when the card is scrolled out of the panel or the pop-up closes,
  and it follows a drag, a scroll, a resize, and a row change.

- **Fixed: yellow changed-dots in the wrong place; one gap between a field's label and its control.**
  (1) A List's Layout fields (e.g. Columns) showed their yellow dot over the Content tab (above the
  Source buttons): the two tabs share one grid cell and the hidden one was only
  `visibility: hidden`, which a dot's own `visibility: visible` beats. The hidden tab is now
  `opacity: 0` too, so nothing in it shows. (2) The List's **Source** title sat outside its field
  (a 12px stack gap on top of the label's own 8px): its label is now the field's own, with the
  List's help text passed in, so it is the same gap as every field. (3) The label-to-control gap is
  one token, `--gap-label` (8px, `--space-2`), used by `.tf__label` and `.f__top`; the color
  roles' own 4px override is gone (each role is 4px taller), and the Scroll backdrop pair's
  label row is `24px + --gap-label`. Nothing else moves.
- **A popover's tip is never dropped.** The shared popover (the color picker, the Ease grid, the
  props table, Position, Aspect ratio) used to leave its tip off when it could not sit fully
  above or below its trigger, and sat over the trigger instead. It now always sits fully on one
  side: below when it fits, else above, else the side with more room, and its content scrolls
  inside it (the tip stays on the outside) when that side has less room than it needs. On a
  screen too small for it (under 160px of room on both sides) it runs past the panel's edge
  rather than over the trigger. Nothing else moves; `tip={false}` is unchanged.

- **Theme › Color's custom role color uses the ColorPicker.** Clicking Custom opens the
  288px picker in the same popover (it used to be a 190px hex field with a native color
  input), re-placed and centred on the swatch, flipping above if needed, with a back arrow
  and the role name at the top that return to the choices. No nested popover. The picker
  starts at the role's current color; Custom stays solid `#rrggbb`; a fill's opacity stays
  on the row; the time the picker is open is one undo step. The custom hex shows on the
  label row, its room always kept.

- **Palette slot cards show their color and where it comes from.** The swatch is always at
  full color (no dimming). On the page Style tab the second line is **Site color · #hex**
  (the site's value) while a slot follows the site, and **Custom · #hex** for a page's own.
  Theme › Color's palette still shows just the hex. The reset arrow and unsaved dot are
  unchanged.

- **The shared popover has a tip by default.** An 8×4.5 tip points at the trigger's centre
  (the same surface and ring, no seam), the body just under the trigger (or its one Font
  Awesome icon), or just over it when the popover opens above. `tip={false}` opts out (the
  old 4px gap, no tip). If it cannot sit fully below or above the trigger, the tip is left
  off so it does not point at the wrong place. It used to be opt-in, only on the widget
  motion info popover.

- **The Header's Style tab has one Rows field.** It edits `rows` in the desktop view and
  `rowsPhone` in the phone view, switching with the editor's view as Layout's size fields do.
  The phone field still follows desktop when empty, with its reset; desktop empty is still the
  theme's height. No format change.

- **The role colors picker's follow choice reads "The site's".** It used to say "Follow site".
  The label is `The ${follow}'s` (today `follow` is only `"site"`, a section's or the header's
  picker), so it matches "Use the site's" and the other "the site's" labels.

- **A collapsed collapsible card opens from a click anywhere on it.** The header bar already
  toggled; the card's padding around it (below the bar) did not. Closed, the whole card is a
  pointer target; open, only the bar toggles, as before. The title stays the keyboard's.
  Section cards that don't collapse are unchanged.

- **Palette slots are named by position.** The five slots show as **Background end**, **Near
  background**, **Middle**, **Near text** and **Text end** (no "Slot N"), on the page Style tab and
  in Theme › Color's Palette, and in their tooltips. The file is still 5 × `#rrggbb`.

- **A color picker for palette slots.** The native `<input type="color">` is gone from the
  palette slots (Theme › Color's Palette and a page's Style tab). A slot is a card like a photo's:
  a big swatch, its name in bold, under it the hex or, for a page slot that follows the site, a
  "Site color · #hex", a droplet button and the reset arrow (its room kept), the unsaved dot after
  the name. The swatch or the droplet opens the picker in a popover under it, 288px wide: a
  saturation / brightness square, a hue slider and the tabs **Hex / RGB / HSL / HSB** over one row of
  an eyedropper (only where the browser has `EyeDropper`; its room is kept) and the values. Switching
  tabs moves nothing, and the picker reopens on the last tab used (the editor's state, not saved).
  Colors stay opaque `#rrggbb` (no opacity, no `hsl()` in files). The time the picker is open is
  one undo step (drags and typed values together; a pause or leaving a field no longer starts a
  new one). No library (`src/editor/lib/color-math.js`, `ColorPicker.svelte`, `ColorSlot.svelte`).
  A role's custom color (Theme › Color) keeps its native input for now.

- **The selected section's toolbar: its name, and the widget toolbar's +.** With a section
  selected, the Sections tab's toolbar shows the section's name on the left in its own casing
  (the typed name, else "Section N"; a widget's type, PHOTO, stays uppercase), then the same 32px
  **+** icon button as a selected widget's (Add widget to this section; off while the section is
  hidden) as the first of gear / ↑ / ↓ / trash / ⋯. The **+ Add widget** text button is gone.
  Both toolbars have six buttons, so the + sits in the same place and nothing moves when the
  selection switches between a section and a widget. A section card's title in the Sections list
  is in its own casing too ("Section 1", "Intro"; same size, color and spacing).

- **A widget's fields are declared once for pages and templates.** A setting or config entry
  that a template also offers carries `inTemplate` (a Photo's photo, a Button's label and link, a
  List's Template); `templateFields()` (src/widgets/index.js) lists a type's template rows from
  them and its template-only rows (`inTemplate.fields`: a Button's Opens the item's page, an inner
  List's Items from). When a value is missing is one component (`MissingField.svelte`) for a page's
  and a template's widget. Nothing looks or works differently. A custom widget's
  `inTemplate.fields` still works.

- **The role colors picker can follow the site.** Given `follow` (a section's or the header's
  picker, once they exist; never the site's own), it offers **The site's** first (`The ${follow}'s`)
  and stores nothing for it; left out, the inherited theme shows dimmed ("Darkest (the site's)").
  Any theme picked is stored, the site's own theme too, so it stays when the site's changes; the
  reset reads "Use the site's". The site's picker is unchanged.

- **One role colors picker (`RoleColorsPicker.svelte`).** Theme › Color's Site role colors is
  drawn by it (the same select, unsaved dot and Use Darkest reset); a section's and the header's
  pickers will use it too.

- **A page's Style tab: Sections | Page motion | Style | SEO.** Its own palette: five full-width
  rows (slot cards): **Site color · #hex** while a slot follows the site, **Custom · #hex** for
  a page's own, the swatch always at full color, a reset arrow back to the site's on a value of
  its own, and the yellow unsaved dot. The preview takes it as you type (no reload).
- **The Header's Style tab: Menu | Elements | Style.** One **Rows** field (desktop: `rows`,
  phone: `rowsPhone`, switching with the editor's view), empty: the theme's height and, on
  phone, desktop's rows, a reset arrow on a value of its own, with the height in px at a 1440
  window and a 390 phone. The preview takes it at once: a rows edit no longer reloads it (other
  header edits still do).
- **Opacity on a role colors' fill roles.** Theme › Color gives each fill (Background, Button,
  Line, Header, Curtain; a template's Background, Button and Line) an opacity in its label row: a
  compact percent with − and +, empty 100 (a template's: the section's, dimmed), its reset arrow
  putting the color and the opacity back, the yellow dot while unsaved. Text roles have none.
  Stored as `"opacity": { "<role>": 0-100 }` in a role colors or template entry (left out: solid,
  so nothing changes for existing sites); the role's variable is the color see-through
  (`color-mix(in srgb, … N%, transparent)`). `ewcms check` validates it, and its contrast warnings
  blend a see-through fill over what is behind it first (text on a see-through site Background
  isn't checked: what is behind the page isn't known). Under each text role and Line the editor
  shows the contrast it works out (docs/COLORS.md).
- **Number fields have − and + buttons.** Every number setting drawn as a field (the Header's
  height, Theme › Layout and Typography, a section's space above and custom rows, a List's space
  between items, other widget numbers) shows its value on the left and two 32 x 32 buttons flush
  right, no dividers. A click steps by the field's step from the value shown (an inherited,
  dimmed value too), clamped: − is disabled at the minimum, + at the maximum. The arrow keys
  still step; quick clicks are one undo step. The motion numbers beside sliders are unchanged.

- **A widget card's motion opens and closes smoothly; a panel header is clickable all over.**
  The card's motion and an animated widget's element list grow and shrink with the panel
  sections' own speed and ease (0.25s, one shared setting), only their own height moving, and
  appear at once with reduced motion. The card's motion sits 4px under its row, 12px at the
  sides and below. A collapsible header (the panel sections, Theme's Role colors, Header's CTA
  button, the motion editor's groups) opens and closes from a click anywhere on it, its padding
  and the card's top edge too, not only on its title or chevron; the controls in it (a switch, a
  reset button) still act alone, and the title stays the keyboard's toggle. Nothing moves on
  screen.
- **Fixed: hovering an element in the motion tree outlines it in the preview again.** An
  element outside the widgets no longer breaks the preview's boxes.
- The old Element motion click mode's leftover code is removed (no change in use); the mockup
  kit's page tabs are Sections | Page motion | SEO (an old `element-motion` tab shows Sections).

- **A page's motion is in its Sections tab (no Element motion tab).** A page's tabs are
  Sections | Page motion | SEO; a saved Element motion tab opens Sections. One tree: each widget
  row shows its animation as a quiet tag ("none" without one) and a 32px ▶ Replay (its room
  always kept, disabled without an animation); a 16px chevron room is kept on every row, the
  chevron drawn when the widget has `data-anim` elements, which list under its card, each with
  its own motion editor (per element, This widget or All, as before). The animated elements
  outside the widgets (Fixed elements) follow Add section. Select a widget and its motion opens
  in its own card: the 48px row stays its header, the slim panel is the body, the accent ring
  goes round the whole card. The slim panel: the Animation select beside a 32px info button
  (disabled for none) whose popover lists the animation's properties with their start and end
  values; no From/To, Target or summary. Timing shows only the fields the widget sets, the rest
  behind **Customize timing**; Scroll start, Scrub and the **Scroll** field only when it plays
  On scroll, Stagger only with several elements. The inherit/Custom switches give way to the
  reset arrow rule: an own value is bright with its reset arrow, an inherited one dimmed but
  editable. In the Sections tab the preview's clicks always arrange (a click picks the widget,
  not an animated element); a Replay or the Scroll field plays the page's animations until the
  motion closes, a text edit starts or the clicks change. The shared Popover has a `tip` (an 8×4.5 tip on the trigger's centre, the same surface and
  ring, no seam), on by default; `tip={false}` opts out. No content change.

- **The dots: yellow means unsaved, the reset arrow means a value of its own.** Every field's
  unsaved dot is the top bar's yellow and sits right after its label (and its (i)); a section
  card's or a pane heading's after its title. Its room is always kept, so nothing moves when it
  shows. A value of its own (not the default) is shown only by the reset arrow, never a cyan dot:
  Motion's elements with their own values in a widget get a reset arrow (drop them: the
  animation of all), and a role colors card with any own color gets one on its bar (all back to
  the defaults), in a slot kept while empty. Theme › Color's roles, palette slots and site color
  theme show the unsaved dot too. Components take `unsaved` (was `changed`).

- **Theme › Color is the palette and the role colors (step 5).** The card ("Palette and color
  themes") holds the **Palette** (5 slots, each a hex field with its swatch picker), a card per
  **role colors** (Lightest … Darkest, a fixed-size preview chip on its bar; open: its 11 roles,
  each a row of field-style swatches on a 7-column grid, every box the same size (a row without
  Transparent leaves the 7th empty): the 5 palette slots, Transparent on fills and a
  custom color in the 288px ColorPicker popover, centred on the swatch; the picked one has a 2px inner
  ring), its read-only **Smart colors** and the **Site role colors** select. Button is Color /
  Glass / Transparent on a row of its own, its swatches under it, greyed out and disabled for Glass and
  Transparent (the row keeps its height). The 7 text styles are rows of their own right
  after Text (Title, Heading, Subheading, Statement, Paragraph, Label, Small: no group), in a theme
  and in a template's sub-roles (pick the template under Templates), greyed while they follow
  ("follows Text"); the chip's Aa is the Title's color. A role that isn't the default, or a sub-role set, gets the editor's
  changed dot in its row's padding (no shift); a theme with any, on its card. theme.json keeps only
  what differs. Every pick is one undo step and the preview's `#color-themes` / theme-vars are
  rewritten in place (no reload, no render job). The Brand color and Color scheme fields leave
  (`color.brand` and `color.scheme` are still read until step 10).

- **The preview keeps a stable scrollbar gutter,** so a short page and a long one
  have the same width when the bar appears. Injected by the editor only; the
  published site is unchanged.

- **Header has Menu and Elements tabs.** Menu holds the nav links as border-only cards (a
  dropdown's links too). Elements holds Title, Logo, CTA button and Labels, each a
  collapsible card; the CTA's show switch sits on the card bar. The logo (a photo) and the
  CTA (show, label, a link) live in `content/header.json`; when a logo is set it replaces the
  site name in the header. The CTA, when shown and labelled, is a button at the end of the
  nav and the phone menu. Title stays `site.json` `name`. Subtitle: “The menu, logo and
  button.”
- **Theme opens as Color, Typography and Layout cards.** A click opens that part on its own
  screen (title over a quiet “Theme”, ← back to the list). The open part is kept across a
  refresh. Typography’s Preview is full width under the hint; style names (Title · H1, …) are
  14px and medium weight. Typography size fields bind their stored min, max and line
  (the pointer had `{key}` as text, so overrides did not show).
- **A field’s revert** shows only when that field has a stored value, at the right end of the
  label row (the 24px row does not shift). The unsaved-change dot is unchanged.

- **Theme › Color** has a Color scheme field (`color.scheme`): Dark, Light, Light dark, Dark
  light and Normal; empty writes no meta. The preview updates the color-scheme meta in place,
  with no reload.
- **Theme › Typography can pick fonts.** The theme lists the families it provides in
  `theme/meta.json` `"fonts"` (`{ family, fallback? }`). `content/theme.json`
  `typography.fonts.display` / `body` write `--f-display` / `--f-body`, and
  `typography.<style>.font` writes `--type-<style>-font`. Empty, the theme's stacks apply. A name
  the theme doesn't list is kept but not emitted; `ewcms check` warns. Not breaking: every key is
  optional. See docs/THEME-MIGRATION.md.

## 0.12.0 (2026-11-24)

### Breaking: what a site must do before bumping to 0.12.0

Migration, in the commit that bumps the pin (no automatic conversion; `ewcms check` warns about
each leftover):

1. `git mv theme/theme.json theme/meta.json`, and take `themeColor` out of it.
2. Add `content/theme.json` with the look's values: `color.brand` (was `site.json` `accent`),
   `color.themeColor` (was `theme/theme.json` / `site.json` `themeColor`), `typography` (was
   `site.json` `type`) and `layout` (was `site.json` `layout`), each only if the site set it:
   `{ "version": 1, "color": { "brand": "#cfc8b8", "themeColor": "#050505" }, "layout": { "containedCols": 96 } }`.
3. Remove `accent`, `layout` (and `type`, `themeColor` if present) from `content/site.json`.
4. In `theme/tokens.scss`, a `--brand: var(--site-accent, …)` becomes a plain `--brand: …;`
   (`--site-accent` is no longer written).
5. The page head's `<style id="accent-init">` is `<style id="theme-vars">`: CSS or scripts that
   looked for `#accent-init` look for `#theme-vars`, and a section named "Theme vars" now clashes
   (a reserved id) instead of "Accent init".

- **Breaking: `theme/theme.json` is `theme/meta.json`.** The theme folder's manifest (`name`,
  `themeColor`, `colorScheme`, `preloads`) is renamed, so `theme.json` only means
  `content/theme.json`. No migration: `git mv theme/theme.json theme/meta.json` in the commit
  that bumps the pin. Until then its preloads and color-scheme are not used; `ewcms check` warns
  while a `theme/theme.json` is left.
- **Breaking: the look's values move to `content/theme.json`.** A new content file next to
  `site.json`: `color.brand` (`--brand`, `#rrggbb`), `color.themeColor` (the theme-color meta),
  `typography` (was `site.json` `type`, same shape) and `layout` (was `site.json` `layout`). The
  page head writes them over the theme's `tokens.scss` defaults (`:root:root`); left out, the
  defaults apply and no theme-color meta is written. The head's style that holds them (and an
  album's `--accent`) is `<style id="theme-vars">` (was `id="accent-init"`), so `theme-vars`, not
  `accent-init`, is a reserved id a section's name can't take. `site.json` keeps only site facts. No
  migration: `ewcms check` warns about `accent`, `themeColor`, `type`, `typography` or `layout`
  left in `site.json` and `themeColor` left in `theme/meta.json` (all ignored). See
  docs/THEME-MIGRATION.md.
- **Breaking: `site.json` `accent` is gone.** The brand color is `content/theme.json`
  `color.brand` (or the theme's `--brand` default in `theme/tokens.scss`). Album item `accent`
  values are unchanged. First run no longer asks for a look color; Site settings no longer has
  Accent color.
- **Glass follows `--brand`.** The glass surfaces (the header's pill, dropdowns, the phone menu,
  `.btn` such as the Button widget and the Form's Send, the carousel's arrows) are tinted by
  `--brand`, so they stay the brand color on every page. An album's `--accent` now tints only
  the background glow. A site whose `--accent` already equals `--brand` looks the same.

### Editor

- **Theme edits `content/theme.json`.** Color (Brand color: a hex field with a swatch that opens
  the color picker; empty, the theme's `--brand`, shown greyed), Typography (was Type; Fonts and
  styles is folded into it, so its Coming soon row is gone) and Layout read and save
  `content/theme.json`; Save makes the
  file when the site has none. The preview follows every value as it is typed, undo and redo
  too, without a reload. A section's space placeholder follows `theme.json` `layout`.
- **Space between sections** (F90): a number of grid rows (`layout.sectionSpace`,
  `sectionSpacePhone`, now in `content/theme.json`), with a per-section override in the section
  popup.
- **Templates is its own area** (a grid icon), no longer under Theme; Theme holds the look only
  (Type and Layout moved there from Site settings, then became Typography and Layout).
- A List's Custom items are border-only cards with Source last; the template editor allows Edit
  template on a List inside a template, and widget types declare their add rules and Content rows.
- The preview in edit, and an open header or footer, get a white and black ring; the header's and
  footer's ring is drawn above their children. The section popup's Height and Width no longer
  overlap; picking a text style closes the Style menu; Typography's style names sit with their
  own fields.

## 0.11.0 (2026-11-23)

### Breaking: what a site must do before bumping to 0.11.0

- **Breaking: Album (the item) (`album`) is gone.** Use a List (`list`) with a From URL source
  and a template (`"config": { "template": "preset:plain", "columns": "1" }`, or a site template
  such as `t-albp` / `t-albl`). `ewcms check` names the replacement. There is no conversion.

### Editor

- The old `/edit/?path=…` redirect is gone. The editor is `?edit` only.
- The `site.config.mjs` warning is gone (`ewcms.config.mjs` is the one config). Sites that have
  not yet renamed do so on their next pin bump (`git mv site.config.mjs ewcms.config.mjs`).
  There is no fallback: a site that still has `site.config.mjs` is read as having no config.
- The preview's layout layer (`src/editor/overlay.js`) is split: `overlay.js` keeps what shows,
  the pointer's dispatch and the one draw loop; `overlay-drag.js` (one widget's move and resize),
  `overlay-select.js` (group move, nudge, selection box), `overlay-links.js` (link lines and link
  drag) and `overlay-rows.js` (a Custom section's rows) share its one state. The split itself
  changes nothing in how it works.
- Esc cancels any drag in the preview (a widget's move or resize, a group move, the selection
  box, a link, a Custom section's rows) wherever the focus is, in the editor or the preview. It no
  longer also drops the selection.
- Arrows, Enter and letters pressed in the preview act as they do in the editor (G14): the arrows
  nudge the picked widgets, Enter or a letter edits a picked Text. A text edited in place keeps
  them (the caret, a line break, typing).
- **Areas.** The editor opens on one list of the site's parts: Pages, Media, Sources, Theme,
  Animations, Site settings and History, each with what it holds. It replaces the Pages | Site
  Settings tabs and the footer's Sources and Media buttons: each part opens from the list only,
  and comes back to it with ← Back to areas. History and Theme's Fonts and styles say Coming
  soon. Pages starts with its Site parts (Header, Footer); the item templates moved to Theme
  (their ← and Done come back there); the default timing, the Animations library and the Page
  entrance moved from Site settings to Animations. The URL's `tab` is the area (`areas`, `pages`,
  `theme`, `animations`, `site-settings`); an old `tab=settings` link (or session) opens Site
  settings, an old `tab=settings&animation=…` link Animations.
  No content or data format change.
- **About.** The areas that open a window (Media, Sources and the new **About**) are half-width
  cards, two a row, under the list. About holds what the footer's Update available pill and its
  card did: its card says the version (`ewcms v0.9.0`) or the update (`Update to v0.10.0`,
  highlighted in teal); its window shows the update with its changes, Later / Update and the
  update's steps, or Up to date, then what ewcms is and the engine the site pins. Later closes
  it and takes the highlight off for this visit. The footer is Desktop | Phone (and undo, redo).
  `GET /__editor/update` also answers the pin (`pin`).
- **Publish commits every saved change in the site folder** (content, theme, `media/`, other
  files), not only content JSON; `.gitignore`d files stay out. It refuses, with nothing staged,
  secret-looking files (`.env*` but `.env.example`, `.dev.vars`, `*.pem`, `*.key`, `id_rsa*`,
  `*.p12`), files over 95 MB, a detached HEAD, a rebase or merge in progress, and a missing git
  name/email. It brings in GitHub's new commits first (fetch + rebase; on a conflict the rebase is
  aborted and the commit kept), then pushes (`-u` for a new branch). Never forced. The Publish
  window lists the files grouped (content, sources, templates, theme, media, other) and the
  refused ones. Load, save, status and publish go through the data layer (`src/editor/data/`,
  `src/editor/server/local-data-layer.mjs`).

## 0.10.0 (2026-11-17)

### Breaking: what a site must do before bumping to 0.10.0

- **Breaking: `starter/` is `default-site/`.** The engine's default site (what `ewcms dev` copies
  into a folder with no site) moved; `STARTER_THEME` is `DEFAULT_SITE_THEME` and the scaffold's
  `STARTER` is `DEFAULT_SITE`. A site's own files are not affected; a script that read
  `ewcms/starter/...` reads `ewcms/default-site/...`.

- **Breaking: `ewcms new-site` is gone; `ewcms dev` makes the site.** Run `npx ewcms dev` in a
  folder with no site files (no `ewcms.config.mjs`, `site.config.mjs` or `content/site.json`): it
  copies the default site first, only the files that are missing (a `package.json`, `README.md` or
  `.gitignore` already there stays as it is), pins the ewcms that runs (its release tag, else its
  commit) in a new `package.json` and runs `npm install` once (that run only; `EWCMS_NO_INSTALL=1`
  skips it), then starts the editor, which asks once for the
  site's name, language and accent and writes them to `content/site.json`. The default site's
  `site.json` has an empty `name` until then. A script that called `ewcms new-site <dir>` runs
  `ewcms dev --root <dir>` instead; `newSite` is no longer exported (`scaffoldSite` is). Existing
  sites need nothing.
- The language folder follows `site.json` `lang` (without a `contentDir` in `ewcms.config.mjs`):
  `content/<lang>/` when it exists, else `content/en/`, with a warning in `ewcms check`, `dev` and
  `build`. No folder is made or moved. Sites with `lang: "en"` see no change.

- **Breaking: the body font token `--f-mono` is `--f-body`.** It was the body and UI font (the
  body text, Labels, the chrome), whatever the font: a site with a sans body set "mono" to it.
  There is no alias: the engine reads `--f-body` only, so a theme that still sets `--f-mono` gets
  the browser's default font. Rename it in `theme/tokens.scss` (and anywhere `theme/overrides.scss`
  reads `var(--f-mono)`) in the same commit as the pin bump; `ewcms check` names the rename.
  (The editor's own `--f-mono`, its DM Mono, is the editor's and stays.)

- **Breaking: `site.config.mjs` is `ewcms.config.mjs`.** Rename the file at the site's root
  in the same commit as the pin bump (eeliyarasta-website, godzillaworx, unicderma-website).
  There is no fallback: a site that still has `site.config.mjs` is read as having no config
  (the defaults only). `ewcms check`, `dev` and `build` warn and say to
  `git mv site.config.mjs ewcms.config.mjs`.

- **Breaking: the contact form import is `ewcms/functions/contact`** (was `ewcms/server/contact`).
  A site's `functions/api/contact.js` must import the new path in the same commit as the pin
  bump (eeliyarasta-website, godzillaworx, unicderma-website). The old export is gone.

- **Breaking: Album cards (`albums`) is gone.** Use a List (`list`) with a Card template
  (`"config": { "template": "preset:card" }`, or a site template such as `t-acrp` / `t-acrl`).
  `ewcms check` names the replacement. There is no conversion.

### Editor

- Show only: a List from a source (All or From URL) can show only the items whose field has one
  value, "Show only items where category is uitstraling", with an ⓘ. The field comes from the
  source's schema (else its items), the value from a dropdown of the values its items have.
  Content: `config.showOnly: { "field", "value" }`, values compared as text. One condition only;
  a List without it shows every item, as before.

## 0.9.0 (2026-11-15)

### Breaking: what a site must do before bumping to 0.9.0

- **Breaking: a List's `config.handmade` is `config.custom`.** The content key now matches the
  editor's label (Source: **Custom**). There is no fallback: a List that still says
  `"handmade": true` is not Custom and shows none of its `config.items`. Rename it to `"custom": true`
  on every List that has it (pages, item templates, inner Lists) in the same commit as the pin
  bump.

### Editor

- Info tips (ⓘ) where you learn the editor: the grid and Size / Auto height on the widget
  toolbar, links on the Layout tab, Desktop and Phone, a List's Template and Source, Role, and
  When a value is missing. The single-item widget's Source tip explains From URL, Item and None.
  The Desktop and Phone tip leads the footer row, before the Desktop | Phone toggle.
- Names: Size **Auto** is **Auto height**; the widget toolbar's **Edit** is **Edit text**; the
  Page entrance card's field is **On this page**; Edit template points at Pages › Templates; the
  Sources button's examples are generic.
- The header's Edit / Done and Publish are 32px, as the back arrow and the icon buttons.
- List order: a source owns it. In Sources, each item row has a grip (drag, or Alt+↑/↓) and Save
  writes the new order to `sources/<id>.json`; every List of that source follows it. A List's
  Custom items keep their grip. An ⓘ on the Sources item count and on the List's Source says so.

## 0.8.0 (2026-11-15)

### Breaking: what a site must do before bumping to 0.8.0

- **Breaking: a site needs its own `theme/`.** `theme-default/` is gone from the engine; nothing
  is layered over an engine theme anymore. The look (tokens, fonts, `theme.json`) moved to
  `starter/theme/`, which `ewcms new-site` copies, so a site owns its look. A site without its
  own `theme/tokens.scss`, `fonts.scss` and `theme.json` loses its colors, fonts and head meta.
  `theme.json` is no longer merged over an engine one. `ewcms check` lists any starter token the
  site's `tokens.scss` / `overrides.scss` misses. Steps: `docs/THEME-MIGRATION.md`.
- **Breaking: the contact form import is `ewcms/server/contact`** (was `ewcms/functions/contact`).
  A site's `functions/api/contact.js` must import the new path; the old export is gone.
- **Breaking: the List widget's heading, See all and property mapping are removed.** A List is
  only its items: `heading`, `config.seeAll` and `config.properties` are gone from the type (no
  setting, no Content-tab rows, nothing rendered). A heading is a Text widget and See all a Button
  widget placed next to the List; the item template names the properties it shows (a source
  naming one otherwise duplicates the template and uses `{cover}`, …). Leftover keys render
  nothing and `ewcms check` warns about them, on pages and on inner Lists in item templates.
- **Breaking: shared content files moved to the content root.** `content/en/settings/` is gone:
  `site.json`, `header.json` (was `nav.json`), `footer.json`, `animations.json`, `photos.json`
  and `redirects.json` sit in `content/`, next to `templates/`. A leftover `content/en/settings/`
  is an error that says where its files go. `content/en/` keeps only `pages/`, `sources/` and
  `strings.json`. No converter; per site:

  ```sh
  cd content
  git mv en/settings/site.json site.json
  git mv en/settings/nav.json header.json
  git mv en/settings/footer.json footer.json
  git mv en/settings/animations.json animations.json
  git mv en/settings/photos.json photos.json
  git mv en/settings/redirects.json redirects.json
  ```

  Then, in `en/strings.json`, rename the `"nav"` key to `"header"` (the files' other contents
  don't change). In the engine: `NAV` is `HEADER` (`src/render/files.js`), the render content's
  `nav` is `header`, `ROOT_FILES` lists the shared files (the language folder's are
  `LANG_FILES`), and `@site-content` is the content root (`@site-content/animations.json`).
- **Breaking: `strings.json` group `nav` is `header`** (`header.menu`, `header.close`,
  `header.clock`, …). No fallback.
- **Breaking: item template format.** A template is one grid section:
  `{ version, kind, name, clickable, preview: { from, columns }, sections: [{ id, height?, rows?, widgets }] }`;
  `label` → `name`, `link` → `clickable`, `source` → `preview.from`; a widget's `z` is `layer`;
  the List's `config.gap` is a whole number of page cells (the `list--gap-*` classes are gone).
- **Breaking: `site.json` `"typography"` is refused**; text sizes are `"type": { <style>: { min, max, line } }`.

### Engine layout (moves only, no behaviour change)

- `src/site` is `src/render` (the `ewcms/widget-api` export is unchanged); `src/site/templates`
  is `src/render/shell`.
- The backend is `src/server` (the contact function, the editor's dev endpoints, local uploads,
  the update notice, Publish's git environment); the top-level `functions/` is gone.
- The CLI and build pipeline are `src/cli`; `scripts/` is the repo's own tooling (hooks, mocks,
  lint rules, test helpers). Tests moved from `scripts/` to `test/`.
- `templates/` (what `ewcms new-site` copies) is `starter/`; new-site copies its empty folders,
  READMEs and `.gitkeep` files.
- The chrome (header, phone menu, curtain, footer, glass) lives in `src/client/styles`; each
  built-in widget's look sits next to the widget (`src/render/widgets/<type>/style.scss`: hero,
  albums, photo, form, album, list).

### Fixes

- Linked widgets flow on the public page too: a widget another follows names itself with
  `data-lead`, so followers no longer overlap their leaders on a built site (About's texts and
  buttons, the 404's button).
- The editor shows the Summary and details widget by its name instead of "Unknown type".
- The Template preview render finds `/__template/` without the Vite render module.
- The section card's bar no longer covers its rounded ring.
- Stale starter and fixture comments fixed.

### Editor

- Browse and edit: one `ui.mode`; Edit / Done in the header, Desktop | Phone in the footer; the
  Preview panel, its Save button and Ctrl+E are gone (Ctrl+S stays).
- Template editor: on the page grid (drag, resize and link widgets, pick a clickable template's
  widgets by pointer), Widgets | Settings, a section card, a Text edited in the preview, the
  widget pop-up and toolbar delete as on pages; the Columns control above the preview (template
  editor only, no pill).
- Edit template from a List returns there: Back pops `ui.originStack` (at most two deep) to the
  page or template, the List selected, its pop-up on the same tab and scroll. The page head shows
  the path back ("People › Album card"), "Used in N lists", and Back's tooltip "Back to People".
- Every modal mounted once in App and opened through a stack (Media over Sources, Sources over
  the item picker); ItemPicker / PreviewPicker are ItemModal / PreviewModal; `lib/dialog.js` is
  `lib/modal.js`; the Sources window got its name; the footer's Mobile is Phone.
- The preview updates in place and reloads only when routes or the menu change.
- Site Settings › Type: each text style's min, max and line height as CSS variables, with a
  type specimen preview (`/__type/`, dev only).
- List: Arrangement Grid | Carousel, carousel rows only with Carousel; Content: the Items switch
  is gone, Source Custom is handmade, the source card hides with Custom; "As the List" is
  Inherit, Also needs is gone from the editor.
- Buttons: field fill, 8px corners, a light pressed glow, a filled 32×32 square option, bare
  icon-only buttons; the pages list folder head and page head use square buttons.
- A page opened shows its own sections at once; panel slides move one whole view.
- The widget pop-up's fields show a changed setting in place; quieter text at 45%.
- Renamed editor CSS: `.sec` is `.collapsible` (the generic panel Section is Collapsible), modal
  classes spelled out; the Pages tab id is `pages` (was `nav`).

### Theme

- The Statement style loses its 18% first-line indent.

## 0.4.0 (2026-11-06)

### Breaking content changes

The List widget: Arrangement **Rows** is gone (write `"columns": "1"`; the validator says so).
Carousel is available (Arrangement **Grid** | **Carousel**). `config.missing` is now on every
widget (Content tab; default Hide).

Bound values are **parts** now, and what a source's item has is its **properties** (a widget's
own inputs are its **settings**). Nothing reads the old shapes: `ewcms check`, Save and the
build report them as errors that say what to write. No converter; change them by hand:

| Where                       | Old                                         | New                                                |
| --------------------------- | ------------------------------------------- | -------------------------------------------------- |
| a bound value               | `{ "bind": "role" }`                        | `[{ "property": "role" }]`                         |
| a bound value with a format | `{ "bind": "year", "format": "({value})" }` | `[{ "property": "year", "format": "({value})" }]`  |
| a part, a Text run          | `{ "field": "role" }`                       | `{ "property": "role" }`                           |
| a Text count run            | `{ "count": { "source": "people" } }`       | `{ "property": "people" }` (and a space before it) |
| a Text count of the items   | `{ "count": { "of": "items" } }`            | gone (no replacement)                              |
| a source's `*.schema.json`  | `"fields": [ … ]`                           | `"properties": [ … ]`                              |
| a widget's `source.where`   | `{ "param": "person", "field": "slug" }`    | `{ "param": "person", "property": "slug" }`        |
| a custom widget definition  | `fields: [ … ]`                             | `settings: [ … ]`                                  |

Also: a count renders in the text's own look (`"4"`, not a superscript `"04"`); a name that is
neither a property nor a source is an error with or without a widget source; a property in the
source's schema is never a source of the same name, even when the item leaves it empty; a widget
whose bound properties are all empty isn't rendered; typed text reads `}}` as a literal `}`;
`src/render/field-types.js` is `property-types.js`. In the editor: **+ Property**, **Text with
properties**.

## 0.3.0 (2026-11-04)

### Breaking content changes

A Text widget's whole-widget `"fit"` is refused: `ewcms check` reports it as an error. A text
widget scales as a whole with Scale to fit (`"scale": true`) instead, and one line fills the
width with Fit width (that line's own `"fit": true`).

| Where         | Old                              | New                            |
| ------------- | -------------------------------- | ------------------------------ |
| a Text widget | `"fit": true` (the whole widget) | `"scale": true` (Scale to fit) |

Also in 0.3.0 (the editor, no content change): the side panel's first tab is Pages; a page's
Motion tab is split into Element motion and Page motion; the widget pop-up has Content | Layout
tabs; the theme's Transition* / TransitionBackdrop files are Entrance* / ScrollBackdrop; the
engine's tests are by topic, not by version.

## 0.2.0 (2026-10-30)

### Breaking content changes

0.2.0 renamed things in a site's content. Nothing reads the old names. Sites that still had the
pre-0.2.0 shapes were converted once (by hand, or with a one-off script that shipped with
0.2.0 / 0.3.0 and is no longer in the engine). Later releases renamed some of these again; see
Unreleased ("image", not "photo"; three-letter id prefixes).

| Where                                         | Old                                            | New                                            |
| --------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| widget ids (and every link to them)           | `"b-xxxx"`                                     | `"w-xxxx"`                                     |
| `settings/animations.json`                    | `"presets": { … }`                             | `"animations": { … }`                          |
| `settings/animations.json`                    | `targets["…"].preset`                          | `targets["…"].animation`                       |
| a widget's `motion`                           | `"anim": "fade-up"`                            | `"animation": "fade-up"`                       |
| a widget's `motion`                           | `"parts": { "hero.title": { … } }`             | `"elements": { "hero.title": { … } }`          |
| an element in `motion.elements`               | `"preset": "stagger-up"`                       | `"animation": "stagger-up"`                    |
| a page's `transition`                         | `{ "preset": "none" }`                         | `{ "curtain": "off" }`                         |
| a source's `*.schema.json` field              | `"type": "longtext"`                           | `"type": "multiline"`                          |
| a source's `*.schema.json` field              | `"key": "images"` / `"key": "image"`           | `"key": "photos"` / `"key": "photo"`           |
| a source item (people, places, projects)      | `"images": [ … ]` / `"image": "…"`             | `"photos": [ … ]` / `"photo": "…"`             |
| a widget's binding                            | `{ "bind": "images" }` / `{ "bind": "image" }` | `{ "bind": "photos" }` / `{ "bind": "photo" }` |
| `settings/animations.json`                    | `"image-reveal"` (the animation)               | `"photo-reveal"`                               |
| `settings/animations.json`, `motion.elements` | `"place.card.image"` (the target)              | `"place.card.photo"`                           |
| a widget's `motion` or an element             | `"animation": "image-reveal"`                  | `"animation": "photo-reveal"`                  |
| `settings/site.json`                          | `"ogImage"`                                    | `"ogPhoto"`                                    |
| a page's `meta`                               | `"image"` (its share photo)                    | `"photo"`                                      |
| the site's `package.json` scripts             | `"images": "ewcms images"`, `--no-images`      | `"photos": "ewcms photos"`, `--no-photos`      |
| a Button widget                               | `"fit": true`                                  | (dropped: its label's style size)              |

A theme's own widget code (not content) needed, by hand: field type `'block'` is
`'multiline'`; a widget field's `type: 'image'` is `'photo'`; the edit type `ed(…, 'image')` is
`ed(…, 'photo')`. The editor's URL `&anim=` is `&animation=`.
