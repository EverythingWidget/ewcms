# Contact form

A **Contact form** widget (Add widget › Contact form; `src/widgets/form/index.js`): title,
intro, its fields, the button and the messages are content. Each field: label, placeholder,
name (what the email calls it; `name`, `email` and `phone` get the browser's autofill), type,
required, and a `select`'s (Dropdown) or `radio`'s (Radio) options (comma-separated). A form needs a field named
`email` of type email: replies go there. `checkContent` checks the fields and names an unknown
type.

| `type`     | Shows                                   | Sends                                  |
| ---------- | --------------------------------------- | -------------------------------------- |
| `text`     | one line                                | the text                               |
| `email`    | an email address (checked)              | the address                            |
| `tel`      | a phone number                          | the number                             |
| `textarea` | long text                               | the text                               |
| `select`   | Dropdown: a dropdown of `options`       | the chosen option                      |
| `date`     | the browser's date picker               | the date as `YYYY-MM-DD`               |
| `number`   | a number (whole numbers)                | the number                             |
| `checkbox` | a box with its label beside it          | `yes` when checked; nothing when not   |
| `radio`    | Radio: one button per option            | the chosen option; nothing when none   |

A `date`, `checkbox` or `radio` has no placeholder. A `number` that isn't whole is refused
under the field with `strings.json` `form.wholeNumber` ("Please enter a whole number."). A **consent line** is a required `checkbox`
whose `label` is the consent text; the form can't be sent until it is ticked. Write a placeholder
label (`"Consent line (placeholder)"`) until the site's own wording is settled; never make up
legal text. There is no file upload.

**Thank-you page** (optional): `"config": {"thankYouPage": {"page": "pag-…"}}`. After a good
send the visitor goes to that page instead of seeing the `success` message; without it nothing
changes. It must be a page id (`config.redirect` is refused: use `config.thankYouPage`). The
form's script goes there after the send; without JavaScript the function answers with a
redirect there (an external endpoint without JavaScript shows its own page). An email-link form
ignores it: the visitor's mail app sends, and the page stays as before.

**Where it sends** (Site settings › Forms, `site.json` `forms`; a form can pick its own under
"Sends to"):

| Target                        | How                                                                                       |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `function` (default)          | POST `/api/contact`: the Cloudflare Pages Function `functions/api/contact.js` (Resend)    |
| `endpoint` + `forms.endpoint` | POST to a form service's URL (Formspree and the like)                                     |
| `email`                       | the visitor's mail app (`mailto:` the site `email`); also when `endpoint` has no URL      |

Without JavaScript it is a plain `<form method="post">`; the function answers with a small page
and a link back. With it (`src/client/modules/form.js`): messages under each field, the button
disabled with a spinner while sending, and the success or error message in a live region.

**The function** checks the email address and lengths, drops spam without telling (a hidden
`website` field, and less than 3 s between showing the form and sending), checks Cloudflare
Turnstile when `TURNSTILE_SECRET_KEY` is set, then sends through Resend's HTTP API. The keys
and the recipient live in the Cloudflare project's variables; without them it answers 500 and
logs which ones are missing.

**In `bun run dev`** the dev server answers `/api/contact` with the same function but only logs
the message (`[contact] would send: …`); `?contact-fail` in the page's URL shows the error
message.

**Setup, once hosting is on Cloudflare Pages:**

1. Resend (resend.com): **Domains › Add domain**, add the DNS records it shows (in Cloudflare
   DNS) and wait for "Verified".
2. Resend **API Keys › Create API key**, "Sending access", that domain.
3. Cloudflare › Workers & Pages › the site's project › **Settings › Variables and Secrets**,
   for Production (and Preview if wanted):
   - `RESEND_API_KEY`: the key (type Secret)
   - `CONTACT_TO`: the address that receives messages (comma-separated for several)
   - `CONTACT_FROM`: e.g. `Website <contact@eeliyarasta.com>`, on the verified domain
4. Redeploy. Pages finds `functions/` in the repo by itself; the build output stays `dist`.
5. Send a test message from the live site. Problems show in **Functions › Logs**.
6. Optional: Cloudflare **Turnstile › Add widget**; its site key goes in Site settings › Forms
   (public), its secret key in `TURNSTILE_SECRET_KEY`.

Another host: pick "External endpoint" or "Email link" in Site settings › Forms.
