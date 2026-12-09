# Contact form

A **Contact form** widget (Add widget › Contact form; `src/widgets/form/index.js`): title,
intro, its fields, the button and the messages are content. Each field: label, placeholder,
name (what the email calls it; `name`, `email` and `phone` get the browser's autofill), type
(text, email, phone, long text, choice), required, and a choice's options. A form needs a field
named `email` of type email: replies go there. `checkContent` checks the fields.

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
