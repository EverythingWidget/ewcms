# Synced sections

A synced section is one section shown on many pages: edited once, every page that shows it
changes. It lives in `content/en/synced/sy-<id>.json`:

```json
{ "version": 1, "kind": "synced", "name": "Closing band", "sections": [ { "id": "sec-…", "widgets": [ … ] } ] }
```

(exactly one section, checked like a page's). A page holds only a reference where the section
goes: `{ "id": "sec-…", "synced": "sy-…" }`, plus `"enabled": false` to hide it on that page
only. Its place and Hide / Show are the only things a page sets; to change the rest on one
page, Detach it there.

One resolver, `resolveSynced` in `src/render/content/files.js` (`contentFromFiles`), turns each
reference into the synced section under the reference's id; nothing else reads a synced file
into a page (`test/render/synced-sections.test.mjs` guards it). A reference to a synced section that
is gone renders nothing, with a warning.

`ewcms check` reports a reference to a missing synced section, the same synced section twice on
one page, and a reference with keys other than `id`, `synced` and `enabled`; the footer can't
hold one. Deleting a synced section a page still shows is refused, naming the pages
(`POST /__editor/synced`).

**In the editor:** Pages lists **Synced sections N** under the pages, each with "Used on N
pages", Duplicate and Delete (off while in use); a click opens it in its own view
(`/__synced/<id>/`). On a page it is a locked, dimmed card "Synced · <name>" with Edit and
Detach (a copy of its own, new ids, one undo step). **Add section** offers Empty section, then
each synced section not on the page yet. A section's ⋯ › Make synced… asks for a name and
makes it one.
