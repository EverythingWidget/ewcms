# Custom code

Site-wide HTML/JS (tracking, a booking widget), pasted as written and inserted raw into the
prerendered page. Edited in Site settings › Custom code. It does not run in the `?edit` preview.
Custom code is not per page: `ewcms check` rejects a `customCode` key on a page.

`content/site.json` `customCode`, optional; omit empty slots, and omit the object when nothing
is set. The keys are `headEnd` (end of `<head>`, after SEO and theme, before the client
module) and `bodyEnd` (end of `<body>`). Each slot is
`{ "html": "…", "needsConsent": true or false }`. `needsConsent` is required: leaving it
out is a check error.

When **Needs consent** is on and the [cookie banner](embeds-and-cookie-banner.md) is on, the
snippet's Google tags load under Consent Mode and the rest runs only after the visitor accepts.
With the banner off, it loads as written. Site code runs once per visit: it lives outside
`<main>`, which is all the client router swaps.

Unbalanced code is a check error: an open `<!--`, `<script>`, `<style>` or `<noscript>` (or a closing
tag with no opening one) would swallow the rest of the page.

A leftover `head` key is a check error (rename it to `headEnd`). A leftover plain string is a
check error (store `{ html, needsConsent }`).

A widget script for one page only (Salonized reviews and the like) goes here too, as a
site-wide script that fills its mount element only where the page has one: a section's
`name` is that section's HTML `id` on the published page. The site changes pages without a
reload, so run it on load and on `router:navigated` ([agents.md](agents.md#moving-a-site-from-squarespace)).
Leave it without **Needs consent** (`"needsConsent": false`) only if the widget sets no
cookies; if it sets cookies, turn **Needs consent** on (`"needsConsent": true`). Consent code
runs only after the visitor accepts, which can be after the page has loaded and after
`router:navigated` has fired, so the script must then look for its mount element once when it
starts, not only on `router:navigated`. The id is made from
the section's `name` (`"Reviews"` is `id="reviews"`, `"Reviews & ratings"` is
`id="reviews-ratings"`), so renaming the section stops the script without an error, and
`ewcms check` still passes.

A Salonized booking pop-up: paste the vendor's snippet (its `<div class="salonized-booking" …>`
plus its `loader.js` script, from the Salonized dashboard) into `bodyEnd` with
`"needsConsent": false`. Then any Button `config.link` `{ "href": "#sz-booking-toggle" }`, or
the header `cta` with that `href`, opens the booking panel. Check it once on the live domain:
on localhost the panel stayed blank in a test
([agents.md](agents.md#moving-a-site-from-squarespace)).
