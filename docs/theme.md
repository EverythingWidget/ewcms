# Theme

The look is the site's own `theme/` (`ewcms.config.mjs` `themeDir`), each file optional:

- `tokens.scss`: `:root` tokens: fonts (`--f-display`, `--f-body`, `--f-nav`), radius, easing,
  the header's height, the List's `--item-*` and the type scale `--type-<style>-min`, `-max`,
  `-lh`. After its `// @optional` line, as comments with the engine's defaults, the finer ones:
  each text style's weight, letter spacing and color, the body text, the logo, the nav, the button,
  selected text and the skip link. Color literals stay out of it ([colors](COLORS.md)).
- `fonts.scss`: `@font-face`. To add a brand font: [agents.md](agents.md#moving-a-site-from-squarespace), **Brand font**.
- `overrides.scss`: rules after the engine's styles.
- `meta.json`: `preloads`, put in every page's head at `<!--theme-preloads-->` in `index.html`,
  with the theme-color and color-scheme from `content/theme.json` `color.themeColor` and
  `color.scheme`.

The engine has no theme of its own: `ewcms dev`, in a folder with no site, copies
`default-site/theme/` into the new site, which owns that copy. `ewcms check` warns when a
site's tokens miss any of the default site's before `// @optional`.

The files reach `main.scss` through the `site-layer` alias (`.generated/theme-layers`: a stub
per file, the site's or empty: Sass has no optional `@use`). The engine's styles read the
tokens: the core (`src/client/styles`: the grid, breakpoints, text styles, base, backdrop,
layout), the engine's UI (`_glass.scss`, `_chrome.scss`: header, phone menu, curtain, footer;
shared `.btn` for Button, Form and the header CTA) and each built-in widget's look next to it
(`src/widgets/<type>/style.scss`; Map and Video use `src/widgets/embed/style.scss`).
Section-divider chrome stays in `_layout.scss`.

The editor has its own tokens and fonts (`src/editor/styles/_tokens.scss`, `_fonts.scss`,
`src/editor/fonts`): it never reads the site's theme.

## Theme values (`content/theme.json`)

The **Theme** area: **Color**, **Typography** and **Layout**. Optional: left out, the theme's
`tokens.scss` defaults.

- **Color**: `color.brand` (`--brand`, a hex field with a swatch; empty: the theme's),
  `color.themeColor` (theme-color meta), `color.scheme` (color-scheme meta). The palette and
  role colors: [COLORS.md](COLORS.md).
- A **palette slot** is a card with its swatch, name, hex, a droplet and the reset arrow. The
  swatch or droplet opens the **color picker** (`ColorPicker.svelte` in `ColorSlot.svelte`): a
  saturation / brightness square, a hue slider, Hex / RGB / HSL / HSB tabs and an eyedropper
  where the browser has one. A color is always an opaque `#rrggbb` in the files; opacity
  belongs to the roles.
- **Typography**: the text styles' sizes ([layout](layout.md#text-sizes)). Every text style
  (Title, Heading, Subheading, Statement, Paragraph, Label, Small) takes the same optional keys:
  `min`, `max`, `line`, `font`, `weight` (300, 400, 500, 600 or 700), `letterSpacing` (em, may be
  negative) and `case` (`none`, `uppercase`, `lowercase`, `capitalize`). `weight` is
  `--type-<style>-weight`, `letterSpacing` is `--type-<style>-letter-spacing`, `case` is
  `--type-<style>-case`. `--type-<style>-letter-spacing` falls back to the old
  `--type-<style>-tracking`, so a site that sets `--type-*-tracking` in `theme/tokens.scss` keeps
  its look. An unset `case` keeps today's look: Label stays uppercase, the other styles as typed.
  `typography.body` (plain body text, not the Paragraph style) takes optional `size` (px),
  `line`, `weight` and `letterSpacing`, as `--body-size`, `--body-lh`, `--body-weight` and
  `--body-letter-spacing`; `--body-letter-spacing` falls back to `--body-tracking`. A key in
  `theme.json` wins over the matching token; an unset key keeps the token or the engine default.
  In Theme › Typography every style shows the same controls: weight is a segmented control,
  Case a dropdown, and each style's font dropdown has no visible "Font" label.
  `typography.buttons` (the Button text group under the text styles) takes optional `font` (a
  family the theme provides), `size` (px), `weight`, `letterSpacing` (em) and `case`, as
  `--btn-font`, `--btn-size`, `--btn-weight`, `--btn-letter-spacing` and `--btn-case`.
  `--btn-letter-spacing` falls back to the old `--btn-tracking`. Button shape is in Layout.
  `typography.nav` (the Navigation text group under the Navigation font) takes optional `size`
  (px), `weight`, `letterSpacing` (em) and `case`, as `--nav-size`, `--nav-weight`,
  `--nav-letter-spacing` and `--nav-case`. `--nav-letter-spacing` falls back to the old
  `--nav-tracking`. The nav font stays `typography.fonts.nav`. Navigation shape is in Layout.
- **Layout**: contained width and space between sections ([layout](layout.md#sections)).
  `layout.radius` (px, 0 or more) is the site corners for images and form fields (`--radius`).
  `layout.buttons` (the Button shape group) takes optional `radius`, `paddingX` and `paddingY`
  (px, as `--btn-radius`, `--btn-pad-x`, `--btn-pad-y`) and `surface`: `glass` (today's default)
  or `flat` (`--btn-backdrop: none`). The header CTA uses the same button shape. A key in
  `theme.json` wins over the matching token; an unset key keeps the token or the engine default.
  Button text is in Typography.
  `layout.nav` (the Navigation shape group) takes optional `radius` and `activeRadius` (px, as
  `--nav-radius` and `--nav-active-radius`) and `activeStyle`: `fill` (today's solid active
  background) or `underline` (the current page's item underlined in its text colour, no fill).
  It is saved in `theme.json`, not `header.json`. Navigation text is in Typography.
  `layout.list` (the List defaults group) takes optional `radius`, `padding` (px) and
  `imageRatio` (`1/1`, `4/5`, `4/3`, `3/2`, `16/9` or `auto`), the site-wide `--item-radius`,
  `--item-pad` and `--item-image-ratio`. A list template's own item style still wins.

## Header look (`theme.json` `header`)

Site-wide look lives in `content/theme.json`; `content/header.json` keeps the header's content
and arrangement (menu items and links, the `logo` image, `cta`, `socialIcons`, `phoneToggle`,
and the placement `logoArea`, `menu`, `ctaArea`, `socialArea`). The header's look is the
optional object `header` in `theme.json`:

- `logoSize`: `"small"` (22px), `"medium"` (30px), `"large"` (40px) or a pixel number such as 48.
- `rows` and `rowsPhone`: the header's height in grid rows, whole numbers 1 to 30.
- `roleColorsName`: the header's role colors.
- `border`: bottom border along the header — `"none"` (default), `"thin"` (1px), `"medium"` (2px), or `"thick"` (4px).
- `borderColor`: bottom border color role — `"line"` (`--color-line`, default), `"text"` (`--color-text`), or `"accent"` (`--color-accent`).
- `shadow`: drop shadow under the header — `"none"` (default), `"soft"`, or `"medium"`.

```json
{ "version": 1, "header": { "logoSize": "large", "rows": 8, "rowsPhone": 11 } }
```

Logo size, rows and the header's role colors stay on the header panel (Header's **Style** tab);
those controls save `theme.json` `header`.

An older site may still have these keys in `content/header.json`. While `theme.json` `header`
lacks a key, the old key in `header.json` is still read, so the look does not change.
`ewcms check` warns about each old look key left in `header.json`. To move them, copy each value
into `theme.json` `header` and remove it from `header.json`
(`rewriteHeaderLook(theme, header)` in `src/render/theme/header-look.js` does this and never drops a
value: a key whose value differs between the two files stays in `header.json`).

## Look notes

- Glass UI (`.glass`): blur + saturation backdrop filter, a flat translucent fill, a thin inner
  highlight border and a soft shadow. The blur lives on `::before`, so glass nested in glass
  still blurs the page behind it.
- The normal system cursor; nothing follows the mouse.
- Navigation opens on click only, never hover. Small screens get a full-screen glass menu.
