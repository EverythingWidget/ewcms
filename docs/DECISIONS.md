# Decisions

Settled decisions by Eeliya: don't re-propose one without a new reason. When a ticket settles a decision, the coder adds one line here. How things work is in the [docs](../README.md); this file only records what was chosen and why.

## Engine

- 2026-11-18: One motion system, GSAP (incl. ScrollTrigger). No View Transitions. Why: one way to animate, one set of timings.
- 2026-11-19: Publish commits and pushes every saved change in the site folder. Why: local photos were missed when only content JSON was published.
- 2026-11-27: A removed or retired content key is a warning, not an error. Why: old content must still load and save. Whether save drops such keys: revisit near v1.
- 2026-11-30: The preview and the build use the same render code, also in the browser where an edit needs no server. Why: what you see while editing is what ships. (#15)
- 2026-12-09: ewcms runs on Bun everywhere (CLI, editor server, scripts, tests). Why: one runtime and package manager. (#29)
- 2026-12-10: Live URL/webhook sources are server-rendered by a Cloudflare Worker; every other route stays prerendered. No fetching in the browser. A URL source's structure is fetched once and saved as `<id>.schema.json`. Why: browser fetching kills SEO and link previews, and exposes keys. (#68)
- 2026-12-23: Theme vars emit palette slots, not the legacy `--brand` alias. Layout numbers in `src/client/styles/_tokens.scss` stay equal to `grid.js` / `type.js`; a fast test asserts that parity. Why: one color name, one set of grid and type numbers. (#372)
- 2026-12-27: A stacked section lays widgets out with CSS auto-height rows and keeps each widget's stored Free `row` and `rows`. Why: switching back to Free restores placement, and auto-height widgets must not overlap. (#388)

## Content format

- 2026-11-24: Theme values live in `content/theme.json` and are written out as CSS variables. The editor's language is JSON; the editor never writes SCSS. Why: one place for the site's look.
- 2026-11-26: An item template made from a preset is its own thing. The copy is styled once; `basedOn` is only a note, not a parent style chain. Why: no surprise changes from the preset.
- 2026-12-03: Aspect-ratio choices come from one list with all popular ratios. Why: one source of truth. (#10)
- 2026-12-09: `content/routes.json` holds every URL and redirect, mapped to page ids. Page files sit flat by id and hold no URL. Home is just the `/` route. Why: a page's URL isn't tied to its file layout. (#26)
- 2026-12-09: A page's slug is its only URL. Slugs may contain slashes, and params live in the slug (`people/[person]`). One param syntax, `[person]`, everywhere; `:person` is gone. Why: one source for a page's address. (#36)
- 2026-12-10: The editor knows a page by its id everywhere inside; a slug shows only as the URL and in the slug field. Why: renaming a slug must not break selection, sessions or the menu. (#38)
- 2026-12-10: Deleting a page defaults its redirect to the 404 page. Why: a deleted page shouldn't silently send visitors home. (#38)
- 2026-12-10: A source item has one key, its `id`. No slug. A new id is made once from the title and never follows later title changes. Why: one key per item. (#42)
- 2026-12-10: List items always come from a real source. The List's Custom source is dropped, and item order is set only in the source. Why: hand-added items couldn't hold template properties. (#43)
- 2026-12-10: One content key name, `socialImage`, at site and page level. Why: match the "Social image" label. (#45)
- 2026-12-10: A followed widget stores only its link and gap, never an absolute `row`. Why: moving a leader must not rewrite followers. (#56)
- 2026-12-02: Header height is always in grid rows (`rows`, `rowsPhone`), with no px fallback. Why: the header grows with the window like sections do.
- 2026-12-11: A section background's size is the JSON key `size` (values cover, contain, repeat), and the editor row is labelled "Size". The old key `fit` is refused by `ewcms check`. Why: the key matches the label. Breaks existing content: fix it by hand, no migration before v1. (#19)

## Editor UI

- 2026-11-28: Inherited colour pickers say "The site's"; palette-override swatches keep their true colours. Why: show where a colour comes from.
- 2026-12-03: Every link input is one shared LinkField: Page | Phone | Email | URL. Why: one link picker, and links can pick a page from the list. (#5)
- 2026-12-27: LinkField adds a File segment after URL. File mode uses the same 64px picker row as ImageField and opens Media on a Files tab. Downloadable files live in `files/` (R2 under `files/` when configured), not in `media/`. Links store `{ "file": "<name>" }`. Why: PDFs and other downloads are first-class, picked like images. (#393)
- 2026-12-03: Fonts are assigned per role (headers, body, nav menu), like Squarespace. Why: one place sets each role's font. (#21)
- 2026-12-09: One cookie banner, always with Google Consent Mode. No simple mode and no separate GA ID field; Custom code is the one place for scripts. Why: one code path. (#1, #24)
- 2026-12-09: A synced section is one section shown on many pages (linked), with Detach to make a local copy. Only its place and Hide/Show differ per page. Why: edit once, every page changes. (#2)
- 2026-12-09: Widgets that sit edge to edge push each other by default; a new widget that lands flush starts linked. Old flush pairs are not fixed up. Why: push-by-default, and no migrations before v1. (#4)
- 2026-12-09: One busy indicator: a spinner only, no text. The one word is "busy". Why: one look and one word for waiting. (#33)
- 2026-12-09: Header and Footer are their own areas; Pages holds only pages. Pages is a flat list; only the Header's menu is a tree. Why: Pages mixed two concepts. (#36, #37)
- 2026-12-10: Page and template settings open in a dialog from a gear. The template editor looks like a page with one section. Why: settings shouldn't need Edit mode, and one way to reach settings. (#45)
- 2026-12-10: Field spacing uses flex `gap` (`--gap-label`), not margins. Why: one spacing rule per field. (#46)
- 2026-12-10: Delete gives an Undo toast by default. Confirm only when it can't be undone or affects other pages or URLs. A confirm shows Cancel, then Delete, with focus on Cancel. (#63)
- 2026-12-10: One `Dialog` with three sizes (S 400, M 680, L 1040) and an × in every dialog head. Why: one place for backdrop, Esc and width. (#64)
- 2026-12-11: The editor URL is `/<page path>/?edit&at=<place>&dialog=<dialog>`. The page is the URL path, `at` names the place, and `dialog` names a dialog that shows something. Action dialogs (Publish, Add page, confirms) have no URL. The URL wins over the session. Why: every screen can be opened and shared by URL, and closing a dialog returns to the place underneath. (#89)
- 2026-12-11: With a widget selected, the toolbar button says "Widget settings of {name}"; the section row keeps "Section settings of {name}". Why: one label must not mean two things. (#19)
- 2026-12-13: Forms unification (#169-#176) is parked until all client sites can be built from content JSON. #177 is independent. Why: agent site building comes first.
- 2026-12-14: Page Style, Page Motion, the Templates list and the Header tabs (Menu / Elements / Style) stay inline in the right sidebar. The Header gear popup is dropped. Only Delete page (small dialog) and Site settings (medium dialog) leave the sidebar. Why: fewer dialogs; the sidebar already holds these settings.
- 2026-12-17: Editor URL (#174). `at` is only where you are; `form` is the open form down to its tab and field (`wdg-ab7l/layout/width`). On a loaded URL `form` wins: an inline form moves `at` to the area that draws it (areas.js `at.forms`); popups and dialogs never move `at`. A click sets focus first; the URL write follows and is never awaited. Language comes from the page path prefix (`/nl/about/?edit&at=page&form=pag-lyos`), never a `lang` param; ids resolve within that language. Old `at` and `dialog` links still open the same screen. Why: one param per meaning, links that land on a field. (#170, #174)

## Naming

- 2026-11-05: "Property" is a value of a source item. Dec 10: "Properties" is the one visible name for a source's typed properties, not "Fields". Animation "property" is a different concept. Why: match `schema.properties`. (#32, #42)
- 2026-12-09: "Synced section" everywhere. Never shared, saved, global or pre-made. Why: one name across UI, code, content and docs. (#2)
- 2026-12-09: "Site" means the customer's website, not engine code (`src/render`). Why: one meaning. (#19)
- 2026-12-10: "Social image" in all editor text, not "Share image". (#45)
- 2026-12-10: Editor CSS class blocks are the component's name in kebab-case; the shared field class is `.field`. Why: readable class names. (#47)
- 2026-12-11: "Dialog" everywhere in code, tests and docs, never "modal" (except the browser's `showModal`). Why: modal is an adjective; dialog matches the HTML element and its role. (#90)
- 2026-12-10: "Site name" everywhere, Header too. Visible editor text uses curly apostrophes (’). Why: one name per concept. (#62)
- 2026-12-11: The bound-value pieces are "segments" in code (`segments.js`, `SegmentsInput`, …). Animation `motion.elements` and the Header's Elements tab stay "elements". Why: "element" means only the animated sub-element. No content change. (#19)
- 2026-12-14: Keep the word "dialog". "Form" means the form schema and the contact-form widget. The `at` and `dialog` URL params (#89, #90) and "@" stay. The URL owns focus; animations never block. Why: one meaning per word.
- 2026-12-16: Editor forms vocabulary (#169). A **form** is a set of fields that edits one thing and saves it to content; it says its fields and whether it is `inline`, `popup` or `dialog`, not where it is drawn. A form opened by a fixed name (`typography`) is a named form. **Dialog**: blocks the editor. **Popup**: a small floating window beside the preview that does not block; it can have a corresponding element, with a line drawn between them. **Inline**: no window of its own, drawn in the screen already open. **Field**: one input for one value. **Schema**: the JSON that declares a form's fields. **Tab**: one page of a form. `form` in the URL is the open form; say "form widget" or "form schema" when those are meant. Sources and Media are areas. "Window" is retired as a name for a dialog or popup (the browser window keeps its name). This replaces the 2026-12-14 line above where it says "Form" means the form schema and the contact-form widget. Why: one word per concept. (#169)

## Process

- 2026-12-13: Agents build client sites by editing content JSON; `ewcms check` is the safety net; Eeliya fixes details in the editor; editor polish is paused. "One session" means one editor tab or person: an agent writing files while the editor is open is still the normal workflow. Why: agents can build sites faster and check their own work. (#156)
- 2026-12-03: Engine work that affects all sites comes before site rebuilds. Why: fixes land once in the engine, not per site.
- 2026-12-11: Mockups of existing editor parts are made by editing the real editor components in each agent's standing mockup clone (reset between mockups, never deleted or re-cloned), shot with `editor:shot`. Only a brand-new component may be mocked up from scratch (the sandbox kit). The approved mockup's patch and `shots.txt` go on its ticket. Why: kit rebuilds had off spacing, and re-cloning and rebuilding fixtures wasted minutes. (#85, #91)
- 2026-12-09: Few comments; the code explains itself. Where a comment only explains a vague name, rename it instead. Why: every comment costs agent reads. (#28, #69)
- 2026-12-09: README is short; reference lives in `docs/`, one topic per file. Why: bots read less. (#31)
- 2026-12-09: Every new issue title carries the date (or ewcms version). Why: many revision tickets are expected.
- 2026-12-10: No changelog until v1; then a short breaking-changes file. Why: nobody reads it before v1. (#69)
- 2026-12-10: Tests check behaviour (what the user sees or can do). A test that only reads source text becomes a behaviour test, or is deleted. Why: source-text tests break on moves and prove nothing. (#70)
- 2026-12-10: Tickets name the exact files to touch. While working, the coder runs only the related tests and the full suite once before pushing; `editor:shot` only on UI tickets. Why: save usage.
- 2026-12-11: Any change or decision not already in its ticket is added to the ticket first, before work starts. When a ticket changes, agents say only "re-read #N". Why: the ticket is the one source of truth.
- 2026-12-11: No visual tests (pixel, spacing, colour or class assertions). Looks are checked by mockup shots on UI tickets; browser tests check behaviour only. Why: looks change on purpose, and those tests broke on every redesign without catching bugs. (#94)
- 2026-12-11: Before ticketing a fix, check for sibling tickets, settle the rule once, then ticket one sweep. Why: piecemeal tickets caused rework.
- Before v1: breaking content changes need no migration; fix the site content directly. Warn first.
- 2026-12-31: Everything an agent needs to build or rebuild a site lives in the ewcms repo (AGENTS.md, docs/), not in a separate bot skill. Why: any agent learns it from the repo.


