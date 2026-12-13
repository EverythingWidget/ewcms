# Images and R2

## Local images

`src/cli/images.mjs` (runs before `dev` and `build`) converts every file in `media/` into
480/960/1600 px WebP files in `public/media/` and writes `.generated/media.json` with sizes, a
tiny blurred placeholder (LQIP) and the image's most vivid color. An image uploaded in the
editor's Media window with no R2 set up goes to `media/`; the upload answers at once and its
sizes are made right after (the preview shows the upload until they exist). Templates use it for
`srcset`, `width/height` (no layout shift) and lazy loading. Unchanged images are skipped. If
`sharp` is missing, originals are copied. Both output folders are git-ignored. Sizes, format
and quality are in `src/cli/image-variants.mjs`, shared with R2 uploads.

Images load lazily, except the first ones at the top of a page (`firstImages(i)` in
`src/render/helpers.js`): the first gets `loading="eager" fetchpriority="high"`, the next two
`loading="eager"`.

**Alt text and credits belong to the image**, not to the page using it: one entry per image in
`content/images.json` (`alt`, `credit`, `focal`), keyed by its path inside `media/` (`studio/01.jpg`, without `media/`) or R2 key, edited
in the editor's Media window. Everything else refers to an image by its path only. Every
`<img>` takes it from there (`altOf()` / `img()`); thumbnails and repeats are `decorative`
(`alt=""`). An image without alt text renders `alt=""` and the build warns.

## Images on Cloudflare R2

The editor's **Media window** uploads images (Upload, or drop files on it; JPEG, PNG, WebP,
AVIF, GIF or TIFF, up to 60 MB). The dev server auto-rotates them from EXIF, strips metadata
and makes WebP at 480, 960 and 1600 px (never wider than the original). Each size goes to the
R2 bucket as `photos/<name>-<hash>-<width>.webp` (the hash of the original bytes: the same
image gets the same keys and is cached forever). The original is not kept: the largest size is
the fallback `src` and the key the content stores.

Each upload adds an entry to `content/images.json`: size, the keys of its widths, the blurred
placeholder and the accent color. The build renders `srcset`, `width/height` and the
placeholder from it without downloading from R2. Uploads, alt text and deletes in the Media
window write it right away (Save never does); Publish commits it. A key missing from it renders
as a plain `<img>` and the build warns. **Delete** (only for images nothing uses) removes every
size from R2 and the entry.

An image value is the path inside `media/` (`people/x/01.jpg`), with no `media/` prefix: `media/people/x/01.jpg` is an error, because it would be looked up as `media/media/people/x/01.jpg`. `ewcms check` looks at the files in `media/` on disk, not at the generated list.

The content stores keys, not URLs: `mediaUrl()` / `imageOf()` (`src/render/helpers.js`) turn a
value into URLs when the page is rendered. A path that is in `media/` stays local, a full
`https://` URL is used as is, anything else is `site.json` `mediaUrl` + `/` + key (Site
settings › Images).

The keys live in `.env.local` (git-ignored; template: `.env.example`). Only the dev server
reads them (`loadEnv` in `src/cli/vite-plugin-static-site.mjs`); nothing reaches the browser or
`dist/`. Uploads and deletes: `src/cli/r2.mjs` (SigV4 via `aws4fetch`). Without keys they say
"R2 not configured: add keys to .env.local".

**Setup, once:**

1. Cloudflare › **R2** › **Create bucket**.
2. The bucket › **Settings** › **Public access** › **Custom Domains** › **Connect Domain**
   (the domain's DNS must be on Cloudflare). Leave the r2.dev URL off: it is rate-limited.
3. **R2** › **Manage API tokens** › **Create API token**: **Object Read & Write**, only that
   bucket. Copy the Access Key ID, Secret Access Key and Account ID.
4. Copy `.env.example` to `.env.local` and fill in `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`.
5. Restart `bun run dev`.
6. Editor › Site settings › **Images**: set the image address, Save.

No CORS rule is needed: the dev server uploads, and pages only show the images.

## Album accent colors

Each person/place can set `"accent": "#hex"`. Without one, the accent is derived from the
cover's vivid color (greyscale covers fall back to the site accent). When an album opens, GSAP
tweens `--accent`, which tints the background glow (`src/client/theme.js`). `--brand` is the
site's fixed color (`content/theme.json` `color.brand`, else the theme's), never tweened:
links, the menu's active item, focus rings and the glass stay on it.
