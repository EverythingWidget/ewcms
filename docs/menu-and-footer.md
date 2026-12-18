# Menu and footer

## Menu

`content/header.json` holds the menu (`header`: the nav pill, its dropdowns and the phone
menu). An item is a [link](links.md) with an `id`. Its label is that language's
`content/<lang>/header.json`, under `labels`, by the same id (and `labels["<id>.all"]` for
`all`). The shared file holds no label text.

```json
{ "id": "mn-about", "page": "pag-lyos" }
{ "id": "mn-noor", "item": { "source": "people", "id": "noor-vermeer" } }
{ "id": "mn-shop", "href": "https://shop.example.com" }
{ "id": "mn-photo", "page": "pag-evsk", "children": [{ "id": "mn-peop", "page": "pag-yzuw", "items": "people" }] }
{ "id": "mn-work", "page": "pag-cwyg", "items": "projects" }
```

`content/en/header.json`: `{ "version": 1, "labels": { "mn-about": "About", "mn-photo": "Photography", "mn-photo.all": "All photography" }, "cta": { "label": "Contact" } }`.

A page or item that isn't there gives a `[links]` build warning and `#`.

**Dropdowns:** a header item with `children` (one level) or `items` opens a dropdown on click;
`all` (the language's `labels["<id>.all"]`) labels the link to the item's own page, at the top of the dropdown. `items` names a source and lists its
items: with their image and image count when the source has item pages, else by title and
type, linking to their spot on the item's page (`/projects/#<id>`) or, with `linkOut`, to
their own site. The menu button labels are in `strings.json` (`header`).
`src/render/shell/header.js` renders it; `checkContent` validates its shape.

**Header height** (`src/render/header-rows.js`): `"rows": 8` on desktop and `"rowsPhone": 11`
on phones (below 760px), whole numbers 1–30 (Header's **Style** tab). A row is a contained
section's square cell (`--grid-row`), so the header grows with the window. An unset
`rowsPhone` is the same number as `rows`. They set `--header-h` in the head
(`<style id="header-rows">`, over the theme's `tokens.scss`). Without them the theme's
`--header-h` is the height.

**Where the menu sits** (`"menu": { "col": 21, "span": 60, "row": 2, "rows": 4 }`;
`src/render/header-menu.js`): its area on the header's own grid, 120 columns of `--grid-row`
and as many rows as the header has; the items are centred in it. In the editor the menu is
moved and resized in the preview like a widget. Every key is optional (col 1, span 120, row 1,
no `rows`: down to the header's bottom edge). Desktop only: a phone has the Menu button.

**Header items on the grid** (`src/render/header-menu.js`): the Logo, Menu, CTA and Social icons
are separate items of the header grid in the editor, each moved and resized like the menu.
Their areas are the optional `"logoArea"`, `"menu"`, `"ctaArea"` and `"socialArea"`, each
`{ "col", "span", "row", "rows" }`. Left out, the Logo sits left, the Menu in the centre, and
the CTA and Social icons on the right. `"cta": { "style": "secondary" }` picks the Button style
(`primary`, `secondary` or `tertiary`; default `primary`). On phones the Menu, CTA and Social
icons leave the header bar; the phone menu still shows the links, the CTA and the social links.

**Beside the menu:**

- `logo`: an image path in `media/`, shown instead of the site name.
- `logoSize`: `"small"` (22px), `"medium"` (30px), `"large"` (40px) or a pixel number such as 48, the height of the logo
  image or the size of the site name (`src/render/logo-size.js`, `--logo-size` on the logo).
  Left out: the theme's `--logo-size` (22px unless the site's `tokens.scss` sets it).
- `cta`: `{ "show" }` plus one of `page`, `item` or `href` in the shared file. Its `label` is
  the language's `header.json` (`cta.label`). It shows at the end of the nav pill and in the
  phone menu only when `show` is on and that language has a label.
- `socialIcons`: `true` shows the `site.json` `social` links (all of them, in order) as small
  icons after the CTA in the desktop nav pill, each opening in a new tab. The network comes
  from the URL (instagram.com, facebook.com, linkedin.com, x.com / twitter.com, youtube.com,
  tiktok.com, pinterest.com, wa.me / whatsapp.com; `src/render/social-icons.js`); any other
  link shows its label as text. Left out or `false`: none. `ewcms check` warns when it is on
  and `site.json` has no `social` links.
- `newTab` on a menu item or the `cta`: `true` opens it in a new tab, `false` never; left
  out, only an external link does ([links](links.md)).
- `showOnly` on a List: see [list-widget.md](list-widget.md).
- Social links: `site.json` `social` shows its first two links in the phone menu's footer;
  all of them go into the site's structured data. The desktop menu shows them only with
  `socialIcons` on (above).

## Footer

`content/<lang>/footer.json` is that language's footer: `{ "version": 1, "sections": [] }`, nothing else (no
`"kind"`). Its sections are widgets exactly like a page's (same grid, phone layout and motion;
validated and tidied like a page's), rendered under every page by
`src/render/shell/footer.js`. It is part of the site shell with the Header, not a kind of page.
Every language folder has one. Section and widget ids match the default language's footer
(the texts differ). `ewcms check` warns when they don't, and it is a problem when a language
folder has no `footer.json`. A menu item needs an `id`; two items must not share one. A label
in the default language is required; a missing label in another language leaves that item out
(a render warning). A label whose id is not in the shared menu is a problem.

It sits outside the page's view, right after `<main>`, so page transitions swap the page and
leave the footer be (`.site-footer`: z-index 2, between `#backdrop` and `#portal`; the curtain
covers it). Its rows, animations and widget scripts mount with each page
(`src/client/main.js`).

In the editor the footer is the **Footer** area, or click it in the preview: a
locked footer picks nothing inside; the first click opens it and its sections and widgets are
edited like a page's, while the page's are locked. Esc with nothing picked, or a click outside
it, locks it again. An empty footer shows a 96px placeholder in the editor.
