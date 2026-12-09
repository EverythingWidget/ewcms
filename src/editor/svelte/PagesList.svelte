<!--
  Pages (the Pages area, browse: ui.mode): the site's pages one folder at a time
  (src/editor/lib/page-tree.js), its rows on the pages' card color (--c-page-card). Another
  level slides in (lib/slide.js): a deeper one from the right, a higher one from the left.
    header      in a folder: the page head's square ← (up one level, Esc) beside the folder
                path, a quiet "Back to /parent/" under it, and a square + (Add page; off
                where only a [param] page could go and it has one); at the top: the area's
                head (AreaHead.svelte: ← Back to areas, "Pages") and the same +
    menu list   one list in the menu's order (header.json): at the top home and the other pages;
                in a folder its root row first (locked: its own page, the Own page switch
                when it has a normal sub page; off: quieter, its first sub page "As /"), then
                its pages, its [param] page pinned last (a lock)
    Site parts  after the menu list: the Header and Footer, full-length page rows (.prow, the
                same row snippet; no grip, no buttons; a click opens it)
    Not in the menu  every page not in the menu (All), or the ones under this folder (This folder;
                no filter at the top: every page is under /), in the site's order
  The Templates area (area 'templates', TemplatesPanel.svelte) is the item templates (open,
  delete), in the same rows.
  The whole row drags (the path no longer grabs the pointer: G18): in the menu list to another
  place (the menu's order); from it into Not in the menu (out of the menu); from Not in the menu into it
  (into the menu there). Remove from menu does the same, and does not delete the page. The row in hand
  leaves its place, a dashed placeholder card shows where it lands (red with why: refused). A page of another
  folder dropped there moves here (its address changes, links follow, no redirect), unless
  its name is taken here. 404 and [param] pages don't move. A click selects a row (its ring)
  and shows it in the preview, nothing else (browse); the row of the page the preview shows is
  the active one (its fill). A double click (or Enter) goes into a page's level (any page, a
  plain one too: its root row and "No sub pages yet"; a [param] page's: it can hold another),
  and on a level's root row, on Home, 404, Header or Footer opens it: edit (its Sections,
  Motion, SEO; PageHead.svelte goes back to browse). The header's Edit opens the page in the
  preview the same way. Delete asks over the row: one line when nothing links to it,
  else with where its address and links go (a redirect). Adding, moving and deleting go to
  disk at once (actions.pagesOp in main.js).
  At the top level, under Site parts: Synced sections N (content/en/synced/, one section shown on
  many pages), each row its name over "Used on N pages": a click opens it in its own view,
  copy duplicates it, trash deletes it (off while a page shows it: the pages named).
-->
<script>
  import { tick, untrack } from 'svelte';
  import Button from './Button.svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import BackHead from './BackHead.svelte';
  import AreaHead from './AreaHead.svelte';
  import Field from './Field.svelte';
  import { openAddPage } from './modals.svelte.js';
  import { ui, setMode } from './ui.svelte.js';
  import { toast } from './toasts.svelte.js';
  import { listDrag, rowsOf } from './list-drag.svelte.js';
  import { HEADER, pageFile, pageIdOf, syncedFile, templateFile } from '../../render/files.js';
  import { syncedUsesLabel } from '../lib/page-entries.js';
  import { syncedCopyOf } from '../layout-ops.js';
  import { parentId, pathOfId } from '../../render/routes.js';
  import {
    dropOf,
    entryFor,
    entryShows,
    goesInside,
    hasInside,
    levelOf,
    linkAt,
    linksTo,
    pageIds,
    movePage,
    parentPath,
    shownPath,
    sortedAt,
    tagOf,
    unlinkPage,
  } from '../lib/page-tree.js';
  import { plural } from '../lib/format.js';
  import { swapView } from '../lib/slide.js';
  import { syncedOp, templatesOp } from '../source.js';
  import { usesOf } from '../../widgets/list/template-uses.js';
  import { SITE_PARTS } from '../lib/site-parts.js';
  import Switch from './Switch.svelte';
  import Hint from './Hint.svelte';

  // live: reactive store (live.svelte.js); actions: pickTarget, pagesOp, setPanel (main.js);
  // area: 'pages' (the pages, Header and Footer) or 'templates' (the item templates).
  // showHead: false when the area panel already draws AreaHead.
  let { live, actions, area = 'pages', showHead = true } = $props();
  const templatesArea = $derived(area === 'templates');

  const GONE = '(gone)';
  const FULL = 'Only one [param] page per folder: it has one';
  // the item templates (content/templates/tpl-….json, main.js templateEntries): site parts too
  const templates = $derived(
    ui.pages
      .filter((p) => p.kind === 'item-template')
      .map((p) => ({
        id: p.id,
        title: p.title,
        sub: 'Template',
        part: true,
        itemTemplate: true,
      })),
  );
  // the synced sections (content/en/synced/sy-….json, page-entries.js syncedEntries): site parts too
  const synced = $derived(
    ui.pages
      .filter((p) => p.kind === 'synced')
      .map((p) => ({
        id: p.id,
        title: p.title,
        sub: syncedUsesLabel(p.uses.length),
        users: p.uses.map((f) => shownPath(pageIdOf(f) || '')),
        part: true,
        synced: true,
      })),
  );
  let filter = $state('all');
  let sel = $state('');
  let asking = $state(''); // the row whose delete is asked
  let redirectTo = $state('');
  let busy = $state(false);
  let root = $state();
  let subList = $state();
  let nlZone = $state();

  // Theme and Templates have no folders
  const level = $derived(area === 'pages' ? ui.pagesWin.folder : '');
  // a folder that is gone (deleted, undone, a stale URL): the top (once the pages are there:
  // a ?pages=/folder/ URL opens before the content is loaded)
  $effect(() => {
    const ids = pageIds(files);
    if (level && ids.length && !ids.includes(level)) ui.pagesWin.folder = '';
  });
  // another level slides in (lib/slide.js): a deeper one from the right, a higher one (←, a
  // path part, Esc) from the left; a still copy of the body before (.ed-body, padding and
  // all) slides out, clipped to the panel's edge like a page
  let shown = untrack(() => level);
  const depth = (id) => (id ? id.split('/').length : 0);
  $effect.pre(() => {
    const next = level;
    untrack(() => {
      if (next === shown || !root) return void (shown = next);
      const dir = depth(next) > depth(shown) ? 1 : -1;
      shown = next;
      // the whole body slides, its 12px padding too, in the view (the panel's edge)
      const body = root.closest('.ed-body') ?? root;
      const play = swapView(body.parentElement, body);
      tick().then(() => play(dir));
    });
  });
  // the store's files (live.svelte.js: one shared copy per change)
  const files = $derived(live.files);
  // the top has no This folder (every page is under /)
  const L = $derived(levelOf(files, level, level ? filter : 'all', live.routes));
  const movable = $derived(L.sub.filter((r) => r.movable));
  const nlMovable = $derived(L.notLinked.filter((r) => r.movable));

  function go(next) {
    ui.pagesWin.folder = next;
    sel = '';
    asking = '';
    tick().then(() => root?.querySelector('.prow__open')?.focus());
  }
  // a [param] page without pages opens too (its main widget can be fixed there: main.js)
  function show(row) {
    const entry = entryFor(ui.pages, row);
    if (entry) actions.pickTarget(entry);
  }
  // edit is in Pages (a template opened from Templates too: its ← and Done come back to Templates)
  function open(row) {
    show(row);
    if (ui.panel !== 'pages') actions.setPanel('pages');
    setMode('edit');
  }
  // browse: a click only selects the row and shows its page; Header or Footer (Site): opens it
  // for editing, the only way to open it (F114; the preview has no chip)
  function pick(row) {
    sel = row.id;
    if (row.part && !row.itemTemplate) return open(row);
    show(row);
  }
  // the row of the page the preview shows (its fill; the ring is the row selected)
  const isActive = (row) => entryShows(entryFor(ui.pages, row), ui.path);
  // a double click, or Enter / Space (a click without a pointer): into the page's level (its
  // root row first, its sub pages, or "No sub pages yet"), its root row: open it (page-tree.js)
  const inside = (row) => !row.part && goesInside(row);
  const into = (row) => (inside(row) ? go(row.id) : open(row));
  const onclick = (e, row) => (e.detail === 0 ? into(row) : pick(row));

  function setNav(next, what) {
    if (!next)
      return void toast(`Can't move ${what} there: dropdowns go one level deep`, { kind: 'error' });
    live.store.set(HEADER, '/header', next.header, { source: 'panel' });
  }
  // out of the menu, still a page, under Not in the menu (G18); not a delete
  const removeFromMenu = (row) =>
    setNav(unlinkPage(live.current(HEADER) || {}, row.pid), row.title);
  const pidOf = (id) => files[pageFile(id)]?.id;
  function setOwn(on) {
    live.store.set(pageFile(level), '/ownPage', on ? undefined : false, { source: 'panel' });
  }

  // ---- drag: in the menu list (its order), between it and Not in the menu (in or out of the menu)
  const ld = listDrag({
    lists: () => [rowsOf(subList, '[data-prow]', 0), rowsOf(nlZone, '.pl-rows > [data-prow]', 1)],
    shape: () => `${movable.map((r) => r.id)}|${nlMovable.map((r) => r.id)}`,
    ondrop: (d) => {
      if (busy) return; // a move runs: one op at a time
      const nav = live.current(HEADER) || {};
      const from = (d.at === 0 ? movable : nlMovable)[d.j];
      if (d.over.at === 1) {
        // into Not in the menu: out of the menu (Not in the menu has no order: where it lands is its place)
        if (d.at === 0) setNav(unlinkPage(nav, from.pid));
        return;
      }
      if (d.at === 0) {
        const rest = movable.filter((_, i) => i !== d.j);
        const to = d.over.to;
        const place = to < rest.length ? { before: rest[to].pid } : { after: rest.at(-1).pid };
        return setNav(movePage(nav, from.pid, place), from.title);
      }
      link(from, dropOf(files, L, from, d.over.to));
    },
    scroller: () => subList,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  // the row in hand floats over the list from where it was (.pl's coordinates)
  const grab = (e, j, at) =>
    !busy &&
    ld.grab(e, {
      j,
      at,
      top:
        e.currentTarget.closest('.prow').getBoundingClientRect().top -
        root.getBoundingClientRect().top,
    });
  /** A Not in the menu page dropped on the menu list: linked there, moved here first, or refused. */
  async function link(row, plan) {
    if (plan.kind === 'refuse') return void toast(plan.why, { kind: 'error' });
    // the level and its page now: the op may end after another level is shown
    const parent = level;
    const parentPid = level ? pidOf(level) : null;
    if (plan.kind === 'link')
      return setNav(
        linkAt(live.current(HEADER) || {}, row.pid, row.title, parentPid, plan.place),
        row.title,
      );
    // moved here and linked in one op on disk (header.json follows the files)
    busy = true;
    const res = await actions.pagesOp({
      op: 'move',
      id: row.id,
      parent,
      link: { parentPid, place: plan.place },
    });
    busy = false;
    if (res)
      toast(`${row.title} is at ${shownPath(res.id)} now (no redirect from ${shownPath(row.id)})`, {
        kind: 'ok',
      });
  }
  const drag = $derived(ld.drag);
  // where a drag would land, for the lines and the list it lights up
  const over = $derived(drag?.moving ? drag.over : null);
  const dragged = $derived(drag ? (drag.at === 0 ? movable : nlMovable)[drag.j] : null);
  /**
   * Where the drag's placeholder (a dashed card) is: { at: list (0 the menu list, 1 Not
   * linked), before: the row it sits before (null: the list's end), why: refused }. The row in
   * hand leaves its place; over its own list the placeholder opens where it lands (that list
   * keeps its height); over the other list its place stays open as an empty gap (nothing above
   * moves); over neither, the placeholder waits in its place. Into Not in the menu it sits at the
   * page's place in the site's order (Not in the menu has none of its own).
   */
  const slots = $derived.by(() => {
    if (!drag?.moving || !dragged) return [];
    const rows = drag.at === 0 ? L.sub : L.notLinked;
    const home = { at: drag.at, before: rows[rows.indexOf(dragged) + 1]?.id ?? null };
    const o = over && !(over.at === 1 && drag.at === 1) ? over : null;
    if (!o) return [home];
    let to;
    if (o.at === 1) to = { at: 1, before: L.notLinked[sortedAt(L.notLinked, dragged.id)]?.id };
    else if (drag.at === 0) to = { at: 0, before: movable.filter((r) => r !== dragged)[o.to]?.id };
    else {
      const plan = dropOf(files, L, dragged, o.to);
      to = { at: 0, before: movable[o.to]?.id, why: plan.kind === 'refuse' ? plan.why : '' };
    }
    to.before ??= null;
    return o.at === drag.at ? [to] : [{ ...home, gap: true }, to];
  });
  // the slots before row id of list at (id null: at its end)
  const slotsAt = (at, id) => slots.filter((p) => p.at === at && p.before === id);
  // the menu list's end: after its last movable row (a [param] row stays pinned after it)
  const lastMovable = $derived(movable.at(-1)?.id);

  // ---- delete
  // a [param] page always asks: its item pages have addresses visitors may come to
  // the files whose Lists (or templates) show an item template: it can't go while one does
  const usersOf = (row) =>
    Object.keys(files).filter(
      (f) => f !== templateFile(row.id) && usesOf(files[f]).templates.has(row.id),
    );
  const heavyOf = (row) =>
    !row.itemTemplate &&
    !row.synced &&
    (row.template || linksTo(files, row.pid, pageFile(row.id)) > 0);
  // its links outside the menu (the menu's own items are "In the menu")
  const others = (row) =>
    linksTo(files, row.pid, pageFile(row.id)) - linksTo({ [HEADER]: files[HEADER] }, row.pid);
  async function ask(row) {
    asking = row.id;
    redirectTo = parentPath(row.id);
    await tick();
    root?.querySelector('.prow__ask .ask-btns > :last-child')?.focus();
  }
  // a [param] page in one: the same outer item, one level up ("/people/:person/"), or none
  const redirectOptions = (row) =>
    row.nested
      ? [
          {
            value: pathOfId(parentId(row.id)),
            label: `Same ${row.nested}, one level up`,
            hint: `${row.nested}/`,
          },
          { value: GONE, label: 'No redirect (its pages are gone)' },
        ]
      : pageOptions(row);
  const pageOptions = (row) => [
    ...ui.pages
      .filter(
        (p) => p.kind === 'page' && !p.items && p.path !== '/404/' && !p.path.startsWith(row.path),
      )
      .map((p) => ({ value: p.path, label: p.title, hint: p.path })),
    { value: GONE, label: 'No redirect (the page is gone)' },
  ];
  async function remove(row, heavy) {
    if (row.itemTemplate) return removeTemplate(row);
    if (row.synced) return removeSynced(row);
    const redirect = heavy && redirectTo !== GONE ? redirectTo : null;
    busy = true;
    // no redirect: its menu item goes with it, on disk (pagesOp: header.json follows the files)
    await actions.pagesOp({ op: 'delete', id: row.id, redirect });
    busy = false;
    asking = '';
  }
  // a copy of the page next to it (its own file; F99), listed under Not in the menu
  async function duplicate(row) {
    busy = true;
    const res = await actions.pagesOp({ op: 'duplicate', id: row.id });
    busy = false;
    if (res) toast(`“${row.title}” duplicated: ${shownPath(res.id)}`, { kind: 'ok' });
  }
  // an item template: its file goes (the server refuses while a List uses it), G10
  async function removeTemplate(row) {
    const file = templateFile(row.id);
    if (live.store.dirtyFiles().includes(file)) {
      toast('Save or undo its unsaved changes first', { kind: 'error', files: [file] });
      return void (asking = '');
    }
    busy = true;
    try {
      const res = await templatesOp({ op: 'delete', id: row.id });
      // the one open: back to the home page
      if (ui.target?.kind === 'item-template' && ui.target.id === row.id)
        actions.pickTarget(ui.pages.find((p) => p.kind === 'page' && p.path === '/'));
      live.store.files({}, res.removed);
      toast(`Template “${row.title}” deleted`, { kind: 'ok', files: res.removed });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
    asking = '';
  }
  // a synced section: its file goes (refused while a page shows it: the server checks the saved
  // pages, the trash the edited ones)
  async function removeSynced(row) {
    const file = syncedFile(row.id);
    if (live.store.dirtyFiles().includes(file)) {
      toast('Save or undo its unsaved changes first', { kind: 'error', files: [file] });
      return void (asking = '');
    }
    busy = true;
    try {
      const res = await syncedOp({ op: 'delete', id: row.id });
      if (ui.target?.kind === 'synced' && ui.target.id === row.id)
        actions.pickTarget(ui.pages.find((p) => p.kind === 'page' && p.path === '/'));
      live.store.files({}, res.removed);
      toast(`Synced section “${row.title}” deleted`, { kind: 'ok', files: res.removed });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
    asking = '';
  }
  // a copy of a synced section (its own file, new ids), used on no page yet
  async function duplicateSynced(row) {
    busy = true;
    try {
      const res = await syncedOp({ op: 'add', data: syncedCopyOf(files[syncedFile(row.id)]) });
      live.store.files({ [res.file]: res.data });
      toast(`“${row.title}” duplicated: “${res.data.name}”`, { kind: 'ok' });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
  }
  const askKey = (e) => e.key === 'Escape' && (e.stopPropagation(), (asking = ''));

  function onkeydown(e) {
    if (e.key !== 'Escape' || !level || asking || e.target.closest('[role="alertdialog"]')) return;
    e.stopPropagation();
    go(parentId(level));
  }
</script>

<!-- a row: [lead | title / path (tag) | As / | slot | trash | ›] (a level's root row: slot,
     Own page), its delete confirm over it
     (j, at: its grip's index in the menu list (0) or Not in the menu (1)) -->
{#snippet row(r, { j = -1, at = 0 } = {})}
  {@const lifted = j >= 0 && drag?.moving && drag.at === at && drag.j === j}
  {@const tag = tagOf(r)}
  <li
    class={[
      'prow',
      isActive(r) && 'is-active',
      sel === r.id && 'is-sel',
      lifted && 'is-lifted',
      r.off && 'is-off',
    ]}
    style:top={lifted ? `${drag.top}px` : null}
    style:translate={lifted ? `0 ${drag.dy}px` : null}
    data-prow={j >= 0 ? j : undefined}
    onpointerdown={(e) => {
      if (j < 0) return;
      // actions (copy, trash, Remove from menu, go inside, Own page) keep the pointer
      if (e.target.closest('.btn, .prow__in, .prow__own, .prow__ask, input, select, a, label'))
        return;
      grab(e, j, at);
    }}
  >
    {#if j >= 0}
      <button
        type="button"
        class="prow__lead prow__grip"
        tabindex="-1"
        aria-label={at === 0
          ? `Move ${r.title} (drag: its place in the menu, or into Not in the menu)`
          : `Move ${r.title} (drag into the list above: into the menu)`}
        title={at === 0
          ? 'Drag the row to reorder, or into Not in the menu'
          : 'Drag the row into the menu list'}
        ><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
      >
    {:else if r.self || r.template}
      <span
        class="prow__lead prow__pin"
        title={r.self ? 'Always first: the folder’s own page' : 'Always last: one page per item'}
        ><i class="fa-solid fa-lock" aria-hidden="true"></i></span
      >
    {/if}
    <button
      type="button"
      class="prow__open"
      title={r.part
        ? `Open the ${r.title}`
        : `${r.title} · double click: ${inside(r) ? 'go inside' : 'open'}`}
      onclick={(e) => onclick(e, r)}
      ondblclick={() => into(r)}
    >
      <span class="prow__title">
        {#if r.template}<i class="fa-solid fa-layer-group" aria-hidden="true"></i>{/if}
        {#if r.itemTemplate}<i class="fa-solid fa-clone" aria-hidden="true"></i>{/if}
        {#if r.synced}<i class="fa-solid fa-link" aria-hidden="true"></i>{/if}
        <span>{r.title}</span>
        {#if tag}
          <span
            class={['prow__tag', tag.warn && 'is-warn']}
            title={r.template
              ? `${plural(r.count ?? 0, 'page')}: one per item its main widget matches`
              : null}>{tag.text}</span
          >
        {/if}
        {#if r.itemTemplate ? live.changed(templateFile(r.id), '') : r.synced ? live.changed(syncedFile(r.id), '') : !r.part && live.changed(pageFile(r.id), '')}
          <i class="prow__dot" role="img" title="Unsaved changes" aria-label="Unsaved changes"></i>
        {/if}
      </span>
      <span class={['prow__path', r.part && 'is-muted']}>{r.part ? r.sub : r.seg}</span>
    </button>
    {#if r.asRoot}
      <span class="prow__at" title="{L.path} opens it (its own page is off)">As /</span>
    {/if}
    {#if r.noindex}
      <i
        class="fa-solid fa-eye-slash prow__flag"
        role="img"
        title="Hidden from search engines (SEO: noindex)"
        aria-label="Hidden from search engines"
      ></i>
    {/if}
    <!-- [ copy | trash | › ]: the first 24px slot Duplicate (it was the edit pen's; Edit is in
         the header), kept so the columns line up and nothing shifts; a level's root row: the
         slot, then its Own page switch -->
    {#if r.synced}
      <!-- a synced section: a click opens it (no edit pen, as every row), Duplicate, Delete -->
      <span class="prow__slot" aria-hidden="true"></span>
      <Button
        variant="ghost"
        icon="copy"
        aria-label="Duplicate {r.title}"
        title="Duplicate"
        disabled={busy}
        onclick={() => duplicateSynced(r)}
      />
    {:else if !r.self && !r.part && !r.fixed && !r.template}
      <!-- the first slot (the columns line up): Duplicate, as a widget's or a section's (F99) -->
      <Button
        variant="ghost"
        icon="copy"
        aria-label="Duplicate {r.title}"
        title="Duplicate: a copy next to it, not in the menu"
        disabled={busy}
        onclick={() => duplicate(r)}
      />
    {:else}
      <span class="prow__slot" aria-hidden="true"></span>
    {/if}
    {#if j >= 0 && at === 0}
      <Button
        variant="ghost"
        icon="link-slash"
        aria-label="Remove {r.title} from menu"
        title="Remove from menu: the page stays, under Not in the menu"
        disabled={busy}
        onclick={() => removeFromMenu(r)}
      />
    {:else if at === 0 && !r.part && !r.itemTemplate}
      <span class="prow__slot" aria-hidden="true"></span>
    {/if}
    {#if r.self && L.canOwn}
      <label
        class="prow__own"
        title={r.off
          ? `${L.path} opens its first sub page (302). On: this page`
          : `${L.path} is this page. Off: it opens its first sub page`}
      >
        <Switch label="Own page" checked={!r.off} onchange={setOwn} />
      </label>
    {:else if r.synced}
      <Button
        variant="ghost"
        icon="trash"
        aria-label="Delete {r.title}"
        title={r.users.length ? `In use: ${r.users.join(', ')}` : 'Delete'}
        disabled={busy || r.users.length > 0}
        onclick={() => ask(r)}
      />
    {:else if r.itemTemplate}
      {@const users = usersOf(r)}
      <Button
        variant="ghost"
        icon="trash"
        aria-label="Delete {r.title}"
        title={users.length ? `In use: ${users.join(', ')}` : undefined}
        disabled={busy || users.length > 0}
        onclick={() => ask(r)}
      />
    {:else if !r.self && !r.part && !r.fixed}
      <Button
        variant="ghost"
        icon="trash"
        aria-label="Delete {r.title}"
        disabled={busy}
        onclick={() => ask(r)}
      />
    {:else if !r.self}
      <span class="prow__slot" aria-hidden="true"></span>
    {/if}
    {#if r.self && !L.canOwn}
      <!-- no switch: its place (two slots), so the columns line up -->
      <span class="prow__slot" aria-hidden="true"></span>
      <span class="prow__slot" aria-hidden="true"></span>
    {/if}
    {#if !r.self && hasInside(r)}
      <!-- a click goes inside (as a double click on the row), F100 -->
      <button
        type="button"
        class="prow__slot prow__in"
        title="Go inside (or double-click the row)"
        aria-label="Go inside {r.title}"
        onclick={() => go(r.id)}
        ><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button
      >
    {:else if !r.self}
      <span class="prow__slot" aria-hidden="true"></span>
    {/if}
    {#if asking === r.id}
      {@const heavy = heavyOf(r)}
      {@const links = heavy ? others(r) : 0}
      {#if heavy}
        <!-- anchored to the row, over the rows below: nothing moves -->
        <div
          class="prow__ask prow__ask--page"
          role="alertdialog"
          tabindex="-1"
          aria-label="Delete {r.title}?"
          onkeydown={askKey}
        >
          <div class="prow__q">
            <p>Delete {r.title}?</p>
            <span
              >{[
                r.template && `Its item pages${r.nested ? `, per ${r.nested}` : ''}`,
                r.linked && 'In the menu',
                links && `${plural(links, 'link')} to it`,
                r.kids && `${plural(r.kids, 'page')} in it ${r.kids === 1 ? 'goes' : 'go'} too`,
              ]
                .filter(Boolean)
                .join(' · ')}</span
            >
          </div>
          <Field
            label="Visitors and links to it go to"
            type="select"
            options={redirectOptions(r)}
            value={redirectTo}
            onvalue={(v) => (redirectTo = v)}
          />
          <Hint flush>
            {redirectTo === GONE
              ? r.template
                ? 'No redirect: its addresses show the 404 page; links to them stay.'
                : 'No redirect: its address shows the 404 page; its menu item goes, links to it stay.'
              : r.nested
                ? `Each ${r.title} page goes to its own ${r.nested} page; links follow.`
                : `A redirect (Site settings › Redirects) sends ${shownPath(r.id)} there; links to it are updated.`}
          </Hint>
          <span class="ask-btns">
            <Button variant="danger" icon="trash" disabled={busy} onclick={() => remove(r, true)}>
              Delete
            </Button>
            <Button onclick={() => (asking = '')}>Cancel</Button>
          </span>
        </div>
      {:else}
        <div
          class="prow__ask"
          role="alertdialog"
          tabindex="-1"
          aria-label="Delete {r.title}?"
          onkeydown={askKey}
        >
          <span class="prow__ask-q">Delete {r.title}?</span>
          <span class="ask-btns">
            <Button variant="danger" icon="trash" disabled={busy} onclick={() => remove(r, false)}>
              Delete
            </Button>
            <Button onclick={() => (asking = '')}>Cancel</Button>
          </span>
        </div>
      {/if}
    {/if}
  </li>
{/snippet}

<!-- the drop placeholder: a page card's size and corners, dashed, in the page accent (6%);
     refused: red, why; gap: the dragged row's place kept open, empty -->
{#snippet slot(p)}
  <li class={['pl-slot', p.why && 'is-refused', p.gap && 'is-gap']} aria-hidden="true">
    {#if p.why}<i class="fa-solid fa-ban"></i><span>{p.why}</span>{/if}
  </li>
{/snippet}

{#snippet head(title, n, withFilter = false)}
  <div class="pl-head">
    <span class="pl-head__title">{title}</span>
    {#if n !== undefined}<span class="pl-head__n">{n}</span>{/if}
    {#if withFilter}
      <span class="pl-filter">
        <SegmentedControl
          label="Show"
          value={filter}
          onchange={(v) => (filter = v)}
          options={[
            { value: 'all', text: 'All' },
            {
              value: 'here',
              text: 'This folder',
              title: `Only the pages under ${L.path}`,
            },
          ]}
        />
      </span>
    {/if}
  </div>
{/snippet}

<!-- Add page: a square + (off where only a [param] page could go and it has one: the title says
     so, a disabled button shows none of its own) -->
{#snippet addPage()}
  <span class="pl-top__add" title={L.full ? FULL : null}>
    <Button
      icon="plus"
      aria-label="Add page"
      title={L.full ? FULL : undefined}
      disabled={level === '404' || L.full}
      onclick={() => openAddPage({ level })}
    />
  </span>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="pl" bind:this={root} {onkeydown}>
  <!-- in a folder: the page head's square ←, the path as the name, "Back to /parent/", a
       square +; at the top: the area's head (← Back to areas, "Pages") and the same + -->
  {#if area !== 'pages'}
    {#if showHead}<AreaHead id={area} {actions} />{/if}
  {:else if level}
    <div class="pl-folder">
      <BackHead
        backLabel="Up one level"
        backTitle="Up one level (Esc)"
        title={L.path}
        onback={() => go(parentId(level))}
      >
        <span class="pl-folder__to">Back to {shownPath(parentId(level) || 'home')}</span>
        {#snippet trailing()}{@render addPage()}{/snippet}
      </BackHead>
    </div>
  {:else}
    <AreaHead id="pages" {actions} trailing={addPage} />
  {/if}

  {#if templatesArea}
    {@render head('Templates', templates.length)}
    <ul class="pl-rows" data-templates>
      {#each templates as p (p.id)}{@render row(p)}{/each}
    </ul>
    {#if !templates.length}
      <Hint>No templates yet: a List’s Duplicate makes one.</Hint>
    {/if}
  {:else}
    <ul class="pl-rows" bind:this={subList}>
      {#if L.own}{@render row(L.own)}{/if}
      {#if !lastMovable}{#each slotsAt(0, null) as p, i (i)}{@render slot(p)}{/each}{/if}
      {#each L.sub as r (r.id)}
        {#each slotsAt(0, r.id) as p, i (i)}{@render slot(p)}{/each}
        {@render row(r, { j: movable.indexOf(r) })}
        {#if r.id === lastMovable}
          {#each slotsAt(0, null) as p, i (i)}{@render slot(p)}{/each}
        {/if}
      {/each}
    </ul>
    {#if level && !L.sub.length}<Hint>No sub pages yet: + adds one.</Hint>{/if}

    <!-- the site parts, after the pages: the page rows' full-length .prow rows (no grip, no
         buttons: empty slots keep the columns in line; a click opens it) -->
    {#if !level}
      {@render head('Site parts')}
      <ul class="pl-rows" data-parts>
        {#each SITE_PARTS as p (p.id)}{@render row({ ...p, part: true })}{/each}
      </ul>
      {@render head('Synced sections', synced.length)}
      <ul class="pl-rows" data-synced>
        {#each synced as p (p.id)}{@render row(p)}{/each}
      </ul>
      {#if !synced.length}
        <Hint>None yet: a section’s ⋯ › Make synced makes one.</Hint>
      {/if}
    {/if}

    <div class="pl-zone" bind:this={nlZone}>
      {@render head('Not in the menu', L.notLinked.length, !!level)}
      <ul class="pl-rows">
        {#each L.notLinked as r (r.id)}
          {#each slotsAt(1, r.id) as p, i (i)}{@render slot(p)}{/each}
          {@render row(r, { j: nlMovable.indexOf(r), at: 1 })}
        {/each}
        {#each slotsAt(1, null) as p, i (i)}{@render slot(p)}{/each}
      </ul>
      {#if !L.notLinked.length && !slotsAt(1, null).length}
        <Hint>
          {filter === 'here' && level ? `None under ${L.path}` : 'Every page is in the menu'}
        </Hint>
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  // positioned: a dragged row floats over it
  .pl {
    @include stack(var(--space-2));
    position: relative;
    align-content: start;
  }

  // in a folder: BackHead (the page head's square ←, the path, "Back to /parent/", a square +);
  // its ← on the 12px edge where the page head's back arrow is
  .pl-folder {
    margin-bottom: var(--space-1);
  }

  .pl-folder__to {
    @include ellipsis;
    color: var(--c-text-muted);
  }

  .pl-top__add {
    display: flex;
    flex: none;
  }

  .pl-zone {
    @include stack(var(--space-2));
  }

  // a group's label: SUB ITEMS 2 …… [All | This folder] +
  .pl-head {
    @include row(var(--space-2));
    height: var(--size-control);
    margin-top: var(--space-2);
    padding-right: var(--space-1);
  }

  .pl-head__title {
    @include muted;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .pl-head__n {
    @include muted;
    color: var(--c-text-faint);
  }

  // Not in the menu's filter: All | This folder (SegmentedControl), at the end of the head.
  // The default .seg shares the row equally and would clip "This folder" here; size the
  // cells to their text (placement only).
  .pl-filter {
    margin-left: auto;
    flex: none;

    :global(.seg__btn) {
      flex: none;
    }
  }

  .pl-rows {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // a page card: [ lead 28px | title / path | … | buttons ], 48px, the top-level 12px corners
  .prow {
    @include row(0);
    position: relative;
    min-height: 48px;
    padding-right: var(--space-1);
    border-radius: var(--radius-lg);
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;

    > :global(.btn),
    > .prow__grip {
      flex: none;
    }

    > .prow__grip {
      color: var(--c-text-faint);
    }

    @include row-actions('> :global(.btn)');

    &:is(:hover, :focus-within) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    // active: the page the preview shows, a sand fill (A2); selected: the ring. Both can be on;
    // neither changes the row's size
    &.is-active {
      background: color-mix(
        in srgb,
        var(--c-page-accent) 9%,
        color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
      );
      --row-actions-bg: color-mix(
        in srgb,
        var(--c-page-accent) 9%,
        color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
      );
    }

    &.is-sel {
      box-shadow: inset 0 0 0 1px var(--c-line-peek);
    }

    &:is(:hover, :focus-within, .is-sel, .is-lifted) > .prow__grip {
      color: var(--c-text-muted);
    }
  }

  // dragging: the row lifts out of its list and follows the pointer, over the list
  .prow.is-lifted {
    position: absolute;
    inset-inline: 0;
    z-index: 2;
    background: var(--c-card-peek);
    box-shadow:
      inset 0 0 0 1px var(--c-line-peek),
      0 18px 40px -12px var(--c-scrim);
  }

  // where it lands: a page card's size and corners, dashed in the page accent, 6% of it
  .pl-slot {
    @include row(var(--space-2));
    min-height: 48px;
    padding: 0 var(--space-3);
    border: 1px dashed var(--c-page-accent);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--c-page-accent) 6%, transparent);
    box-sizing: border-box;

    // refused: red, the ban and why
    &.is-refused {
      border-color: var(--c-error);
      background: color-mix(in srgb, var(--c-error) 6%, transparent);
      color: var(--c-error);
      font-size: var(--fs-sm);

      span {
        @include ellipsis;
        min-width: 0;
      }
    }

    // the dragged row's place, kept while it is over the other list
    &.is-gap {
      border-color: transparent;
      background: none;
    }
  }

  // the grip (or the lock, or nothing): 28 × 48 at the left edge
  .prow__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg) 0 0 var(--radius-lg);
    background: none;
    color: var(--c-text-muted);
    font-size: var(--fs-sm);
  }

  .prow__grip {
    cursor: grab;
    touch-action: none;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .prow__pin {
    color: var(--c-text-faint);
  }

  .prow__open {
    display: grid;
    flex: 1;
    align-self: stretch;
    align-content: center;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    line-height: 20px;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .prow__title {
    @include row(var(--space-2));
    min-width: 0;

    > span:first-of-type {
      @include ellipsis;
    }

    i {
      flex: none;
      color: var(--c-text-muted);
      font-size: var(--fs-sm);
    }
  }

  // unsaved changes in its file: the editor's dot
  .prow__dot {
    @include unsaved-dot;
  }

  .prow__tag {
    flex: none;
    color: var(--c-text-faint);
    font-size: var(--fs-sm);
  }

  .prow__path {
    @include ellipsis;
    color: var(--c-page-accent);

    &.is-muted {
      @include muted;
      font-size: var(--fs-base);
    }
  }

  // a [param] page with no pages (its source has no items)
  .prow__tag.is-warn {
    color: var(--c-warning);
  }

  // an action's 24px place when it has none, or the › (pages inside: a double click goes in)
  .prow__slot {
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    color: var(--c-text-muted);
    font-size: var(--fs-2xs);
  }

  // the chevron: a 24px button in its slot, no box of its own until hovered
  .prow__in {
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: none;
    cursor: pointer;

    &:hover {
      background: var(--c-control-hover);
      color: var(--c-text);
    }
  }

  .prow__flag {
    @include muted;
    flex: none;
    width: 24px;
    text-align: center;
  }

  // the first sub page, opened at the folder's URL (its own page off)
  .prow__at {
    flex: none;
    margin-right: var(--space-2);
    padding: 0 var(--space-2);
    border-radius: var(--radius-pill);
    color: var(--c-page-accent);
    font-size: var(--fs-sm);
    line-height: 16px;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-page-accent) 45%, transparent);
  }

  // a folder's root row, its own page off: still there, quieter
  .prow.is-off {
    .prow__title,
    .prow__path,
    .prow__pin {
      @include muted;
    }
  }

  // no empty icon column: a row without a grip or a lock starts its text 12px in
  .prow:not(:has(.prow__lead)) .prow__open {
    padding-left: var(--space-3);
  }

  // the root row's Own page switch, at its end where the buttons are
  .prow__own {
    @include row(0);
    flex: none;
    align-self: stretch;
    padding: 0 var(--space-2);
    cursor: pointer;
  }

  // layout only: Delete then Cancel; looks come from Button
  .ask-btns {
    @include row(var(--space-2));
    flex: none;
  }

  // Delete?: over the row at its size and corners, one line, 12px in all round, a red line
  .prow__ask {
    @include row(var(--space-3));
    position: absolute;
    inset: 0;
    z-index: 3;
    padding: 0 var(--space-3);
    border-radius: inherit;
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px var(--c-danger);
  }

  .prow__ask-q {
    @include ellipsis;
    flex: 1;
    min-width: 0;
  }

  // linked or linked to: anchored to the row's top, as wide, over the rows below, 8px in
  .prow__ask--page {
    @include stack(var(--space-3));
    bottom: auto;
    padding: var(--space-2);
    @include surface(var(--c-card), $quiet: 45%);
    background: var(--c-card);
    box-shadow:
      inset 0 0 0 1px var(--c-danger),
      0 16px 40px -12px var(--c-scrim);

    .ask-btns {
      justify-self: start;
    }
  }

  .prow__q {
    @include stack(0);

    p {
      @include ellipsis;
      margin: 0;
      color: var(--c-text-strong);
      font-weight: 500;
      line-height: 20px;
    }

    span {
      @include muted;
      line-height: 20px;
    }
  }
</style>
