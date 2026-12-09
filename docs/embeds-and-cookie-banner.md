# Embeds and cookie banner

## Map, Video and Embed

Three Add widget types on one shared frame (`src/widgets/embed/`): **Map** (an address or a
Google Maps link), **Video** (a YouTube or Vimeo URL; YouTube is always embedded from
`youtube-nocookie.com`), and **Embed** (pasted HTML, typically an `<iframe>`, or a page URL).
The Content tab is the link or code field, plus an ErrorRow if the value is invalid; the ratio
lives on the Layout tab's Size. A new Video or Map starts on Aspect 16:9; Embed on Auto. They
load in the preview and on the published site regardless of the cookie banner. Empty or invalid
widgets are left out of the published page. A bare `<script>` in an Embed is rejected: scripts
go in [custom code](custom-code.md).

## Cookie banner

A site setting (`content/site.json` `cookieBanner`, optional `cookieBannerText`), off by
default. The published site shows **Accept** and **Decline**, using the site's Role colors.
The choice is stored at `localStorage['ewcms:consent']` (`accept` or `decline`). When the
banner is on, a **Cookie settings** link in the footer reopens it (always in the flow, so
nothing jumps). The banner and the link are omitted in the `?edit` preview. Map, Video and
Embed are not gated by it.

**Look** (omit a key for its default): `cookieBannerStyle` `bar` (default) or `pill`;
`cookieBannerPlace` `bottom` (default) or `top`; `cookieBannerSide` `right` (default) or
`left`, for a pill only. Edited in Site settings › Cookie banner.

**Consent Mode.** With the banner on it always uses Google Consent Mode. Google tags in Custom
code (`googletagmanager.com`, `google-analytics.com`, `gtag(`, a `GTM-` id) load at once, after
a `gtag('consent','default', …)` that denies `ad_storage`, `ad_user_data`,
`ad_personalization` and `analytics_storage`. Accept sends `gtag('consent','update', …)` with
all four granted; a visitor who accepted earlier is granted before the tag runs. Other Needs
consent snippets (a Meta pixel) wait for Accept. A snippet mixing both is split by element.
With the banner off, every snippet loads as written, and the editor warns in Site settings when
Custom code needs consent.
