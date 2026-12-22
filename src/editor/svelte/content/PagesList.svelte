<script>
  import { tick } from 'svelte';
  import Button from '../controls/Button.svelte';
  import PageCard from './PageCard.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import Field from '../fields/Field.svelte';
  import { openAddPage, openPageSettings } from '../dialogs/dialogs.svelte.js';
  import { ui, setMode } from '../state/ui.svelte.js';
  import { toast } from '../state/toasts.svelte.js';
  import { listDrag, itemsOf } from '../controls/list-drag.svelte.js';
  import {
    HEADER,
    pageFileOf,
    pidOfFile,
    slugOfPage,
    syncedFile,
    templateFile,
  } from '../../../render/content/files.js';
  import { syncedUsesLabel } from '../../lib/page-entries.js';
  import { syncedCopyOf } from '../../overlay/layout-ops.js';
  import { entryFor, entryShows, linksTo, pageCards, tagOf } from '../../lib/pages.js';
  import { pathOfId } from '../../../render/content/routes.js';
  import { plural } from '../../lib/format.js';
  import { syncedOp, templatesOp } from '../../lib/source.js';
  import { usesOf } from '../../../widgets/list/template-uses.js';
  import Hint from '../controls/Hint.svelte';

  let { live, actions, area = 'pages', showHead = true } = $props();
  const templatesArea = $derived(area === 'templates');

  const GONE = '(gone)';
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
  const synced = $derived(
    ui.pages
      .filter((p) => p.kind === 'synced')
      .map((p) => ({
        id: p.id,
        title: p.title,
        sub: syncedUsesLabel(p.uses.length),
        users: p.uses.map((f) => pathOfId(slugOfPage(live.files, pidOfFile(f)) || '')),
        part: true,
        synced: true,
      })),
  );
  let sel = $state('');
  let asking = $state('');
  let redirectTo = $state('');
  let busy = $state(false);
  let root = $state();
  let list = $state();

  const files = $derived(live.files);
  const cards = $derived(pageCards(files, live.routes));

  function show(card) {
    const entry = entryFor(ui.pages, card);
    if (entry) actions.pickTarget(entry);
  }
  function open(card) {
    show(card);
    if (ui.panel !== 'pages') actions.setPanel('pages');
    setMode('edit');
  }
  function pick(card) {
    sel = card.id;
    if (card.part && !card.itemTemplate) return open(card);
    show(card);
  }
  const isActive = (card) => entryShows(entryFor(ui.pages, card), ui.path);
  const onclick = (e, card) => (e.detail === 0 ? open(card) : pick(card));

  // drag only reorders: routes.json's order, never a URL
  const ld = listDrag({
    lists: () => [itemsOf(list, '[data-page-card]', 0)],
    shape: () => cards.map((r) => r.id).join('|'),
    ondrop: async (d) => {
      if (busy) return;
      const rest = cards.filter((_, i) => i !== d.j);
      const before = rest[d.over.to]?.id ?? null;
      if (before === (cards[d.j + 1]?.id ?? null)) return;
      busy = true;
      await actions.pagesOp({ op: 'order', id: cards[d.j].id, before });
      busy = false;
    },
    scroller: () => list,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const grab = (e, j) =>
    !busy &&
    ld.grab(e, {
      j,
      top:
        e.currentTarget.closest('.page-card').getBoundingClientRect().top -
        root.getBoundingClientRect().top,
    });
  const drag = $derived(ld.drag);
  const slotBefore = $derived.by(() => {
    if (!drag?.moving) return undefined;
    const rest = cards.filter((_, i) => i !== drag.j);
    return drag.over ? (rest[drag.over.to]?.id ?? null) : (cards[drag.j + 1]?.id ?? null);
  });

  const usersOf = (card) =>
    Object.keys(files).filter(
      (f) => f !== templateFile(card.id) && usesOf(files[f]).templates.has(card.id),
    );
  const heavyOf = (card) =>
    !card.itemTemplate &&
    !card.synced &&
    (card.template || linksTo(files, card.id, pageFileOf(card.id)) > 0);
  const others = (card) =>
    linksTo(files, card.id, pageFileOf(card.id)) - linksTo({ [HEADER]: files[HEADER] }, card.id);
  async function ask(card) {
    asking = card.id;
    redirectTo = GONE;
    await tick();
    root?.querySelector('.pages-list__ask .pages-list__ask-btns > :first-child')?.focus();
  }
  const redirectOptions = (card) => [
    ...ui.pages
      .filter((p) => p.kind === 'page' && !p.items && p.path !== '/404/' && p.path !== card.path)
      .map((p) => ({ value: p.path, label: p.title, hint: p.path })),
    { value: GONE, label: '404 page (no redirect, the page is gone)' },
  ];
  async function remove(card, heavy) {
    if (card.itemTemplate) return removeTemplate(card);
    if (card.synced) return removeSynced(card);
    const redirect = heavy && redirectTo !== GONE ? redirectTo : null;
    busy = true;
    await actions.pagesOp({ op: 'delete', id: card.id, redirect });
    busy = false;
    asking = '';
  }
  async function duplicate(card) {
    busy = true;
    const res = await actions.pagesOp({ op: 'duplicate', id: card.id });
    busy = false;
    if (res) toast(`“${card.title}” duplicated: ${pathOfId(res.slug)}`, { kind: 'ok' });
  }
  async function removeTemplate(card) {
    const file = templateFile(card.id);
    if (live.store.dirtyFiles().includes(file)) {
      toast('Save or undo its unsaved changes first', { kind: 'error', files: [file] });
      return void (asking = '');
    }
    busy = true;
    try {
      const res = await templatesOp({ op: 'delete', id: card.id });
      if (ui.target?.kind === 'item-template' && ui.target.id === card.id)
        actions.pickTarget(ui.pages.find((p) => p.kind === 'page' && p.path === '/'));
      live.store.files({}, res.removed);
      toast(`Template “${card.title}” deleted`, { kind: 'ok', files: res.removed });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
    asking = '';
  }
  async function removeSynced(card) {
    const file = syncedFile(card.id);
    if (live.store.dirtyFiles().includes(file)) {
      toast('Save or undo its unsaved changes first', { kind: 'error', files: [file] });
      return void (asking = '');
    }
    busy = true;
    try {
      const res = await syncedOp({ op: 'delete', id: card.id });
      if (ui.target?.kind === 'synced' && ui.target.id === card.id)
        actions.pickTarget(ui.pages.find((p) => p.kind === 'page' && p.path === '/'));
      live.store.files({}, res.removed);
      toast(`Synced section “${card.title}” deleted`, { kind: 'ok', files: res.removed });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
    asking = '';
  }
  async function duplicateSynced(card) {
    busy = true;
    try {
      const res = await syncedOp({ op: 'add', data: syncedCopyOf(files[syncedFile(card.id)]) });
      live.store.files({ [res.file]: res.data });
      toast(`“${card.title}” duplicated: “${res.data.name}”`, { kind: 'ok' });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
  }
  const askKey = (e) => e.key === 'Escape' && (e.stopPropagation(), (asking = ''));
</script>

{#snippet card(r, j = -1)}
  {@const lifted = j >= 0 && drag?.moving && drag.j === j}
  {@const tag = tagOf(r)}
  <li
    class={['pages-list__item', lifted && 'is-lifted']}
    style={lifted ? `top: ${drag.top}px; translate: 0 ${drag.dy}px` : undefined}
    data-page-card={j >= 0 ? j : undefined}
  >
  <PageCard
    title={r.title}
    path={r.part ? r.sub : r.path}
    pathMuted={r.part}
    openTitle={r.part ? `Open the ${r.title}` : `${r.title} · double click: open`}
    onopen={(e) => onclick(e, r)}
    ondblopen={() => open(r)}
    lead={j >= 0 ? 'grip' : null}
    leadLabel="Move {r.title} (drag: its place in the list; its URL stays)"
    leadTitle="Drag the card to reorder: the URL stays its slug"
    unsaved={r.itemTemplate
      ? live.changed(templateFile(r.id), '')
      : r.synced
        ? live.changed(syncedFile(r.id), '')
        : !r.part && live.changed(pageFileOf(r.id), '')}
    active={isActive(r)}
    sel={sel === r.id}
    {lifted}
    onpointerdown={(e) => {
      if (j < 0) return;
      if (e.target.closest('.button, .pages-list__ask, input, select, a, label')) return;
      grab(e, j);
    }}
  >
    {#snippet before()}
      {#if r.template}<i class="fa-solid fa-layer-group" aria-hidden="true"></i>{/if}
      {#if r.itemTemplate}<i class="fa-solid fa-clone" aria-hidden="true"></i>{/if}
      {#if r.synced}<i class="fa-solid fa-link" aria-hidden="true"></i>{/if}
    {/snippet}
    {#snippet after()}
      {#if tag}
        <span
          class={['pages-list__tag', tag.warn && 'is-warn']}
          title="{plural(r.count ?? 0, 'page')}: one per item its main widget matches"
          >{tag.text}</span
        >
      {/if}
    {/snippet}
    {#if r.noindex}
      <i
        class="fa-solid fa-eye-slash pages-list__flag"
        role="img"
        title="Hidden from search engines (SEO: noindex)"
        aria-label="Hidden from search engines"
      ></i>
    {/if}
    {#if r.enabled === false}
      <i
        class="fa-solid fa-ban pages-list__flag"
        role="img"
        title="Disabled: left out of the built site"
        aria-label="Disabled"
      ></i>
    {/if}
    {#if r.synced}
      <Button
        variant="ghost"
        icon="copy"
        aria-label="Duplicate {r.title}"
        title="Duplicate"
        disabled={busy}
        onclick={() => duplicateSynced(r)}
      />
    {:else if !r.part && !r.fixed && !r.template}
      <Button
        variant="ghost"
        icon="copy"
        aria-label="Duplicate {r.title}"
        title="Duplicate: a copy next to it, not in the menu"
        disabled={busy}
        onclick={() => duplicate(r)}
      />
    {/if}
    {#if r.synced}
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
    {:else if !r.part && !r.fixed}
      <Button
        variant="ghost"
        icon="trash"
        aria-label="Delete {r.title}"
        disabled={busy}
        onclick={() => ask(r)}
      />
    {/if}
    {#if (!r.part && !r.synced) || r.itemTemplate}
      <Button
        variant="ghost"
        icon="gear"
        aria-label="Settings of {r.title}"
        title={r.itemTemplate ? 'Template settings' : 'Page settings'}
        onclick={() =>
          openPageSettings({
            file: r.itemTemplate ? templateFile(r.id) : pageFileOf(r.id),
            title: r.title,
          })}
      />
    {/if}
    {#if asking === r.id}
      {@const heavy = heavyOf(r)}
      {@const links = heavy ? others(r) : 0}
      {#if heavy}
        <div
          class="pages-list__ask pages-list__ask--page"
          role="alertdialog"
          tabindex="-1"
          aria-label="Delete {r.title}?"
          onkeydown={askKey}
        >
          <div class="pages-list__q">
            <p>Delete {r.title}?</p>
            <span
              >{[
                r.template && 'Its item pages',
                r.linked && 'In the menu',
                links && `${plural(links, 'link')} to it`,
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
                ? 'No redirect: its URLs show the 404 page; links to them stay.'
                : 'No redirect: its URL shows the 404 page; its menu item goes, links to it stay.'
              : `A redirect (Site settings › Redirects) sends ${r.path} there; links to it are updated.`}
          </Hint>
          <span class="pages-list__ask-btns">
            <Button onclick={() => (asking = '')}>Cancel</Button>
            <Button variant="danger" icon="trash" disabled={busy} onclick={() => remove(r, true)}>
              Delete
            </Button>
          </span>
        </div>
      {:else}
        <div
          class="pages-list__ask"
          role="alertdialog"
          tabindex="-1"
          aria-label="Delete {r.title}?"
          onkeydown={askKey}
        >
          <span class="pages-list__ask-q">Delete {r.title}?</span>
          <span class="pages-list__ask-btns">
            <Button onclick={() => (asking = '')}>Cancel</Button>
            <Button variant="danger" icon="trash" disabled={busy} onclick={() => remove(r, false)}>
              Delete
            </Button>
          </span>
        </div>
      {/if}
    {/if}
  </PageCard>
  </li>
{/snippet}

{#snippet slot()}
  <li class="pages-list__slot" aria-hidden="true"></li>
{/snippet}

{#snippet head(title, n)}
  <div class="pages-list__head">
    <span class="pages-list__head-title">{title}</span>
    {#if n !== undefined}<span class="pages-list__head-n">{n}</span>{/if}
  </div>
{/snippet}

{#snippet addPage()}
  <span class="pages-list__top-add">
    <Button icon="plus" aria-label="Add page" onclick={() => openAddPage()} />
  </span>
{/snippet}

<div class="pages-list" bind:this={root}>
  {#if area !== 'pages'}
    {#if showHead}<AreaHead id={area} {actions} />{/if}
  {:else}
    <AreaHead id="pages" {actions} trailing={addPage} />
  {/if}

  {#if templatesArea}
    {@render head('Templates', templates.length)}
    <ul class="pages-list__cards" data-templates>
      {#each templates as p (p.id)}{@render card(p)}{/each}
    </ul>
    {#if !templates.length}
      <Hint>No templates yet: a List’s Duplicate makes one.</Hint>
    {/if}
  {:else}
    <ul class="pages-list__cards" bind:this={list} data-pages>
      {#each cards as r, j (r.id)}
        {#if slotBefore === r.id}{@render slot()}{/if}
        {@render card(r, j)}
      {/each}
      {#if slotBefore === null}{@render slot()}{/if}
    </ul>

    {@render head('Synced sections', synced.length)}
    <ul class="pages-list__cards" data-synced>
      {#each synced as p (p.id)}{@render card(p)}{/each}
    </ul>
    {#if !synced.length}
      <Hint>No synced sections yet: a section’s ⋯ › Make synced makes one.</Hint>
    {/if}
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .pages-list {
    @include stack(var(--space-2));
    position: relative;
    align-content: start;
  }

  .pages-list__top-add {
    display: flex;
    flex: none;
  }

  .pages-list__head {
    @include row(var(--space-2));
    height: var(--size-control);
    padding-right: var(--space-1);
  }

  .pages-list__head-title {
    @include muted;
    @include heading-caps;
  }

  .pages-list__head-n {
    @include muted;
    color: var(--c-text-faint);
  }

  .pages-list__cards {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pages-list__cards > .pages-list__item.is-lifted {
    position: absolute;
    inset-inline: 0;
  }

  .pages-list__slot {
    @include row(var(--space-2));
    min-height: var(--size-row);
    padding: 0 var(--space-3);
    border: 1px dashed var(--c-page-accent);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--c-page-accent) 6%, transparent);
    box-sizing: border-box;
  }

  .pages-list__tag {
    flex: none;
    color: var(--c-text-faint);
    font-size: var(--fs-sm);
  }

  .pages-list__tag.is-warn {
    color: var(--c-warning);
  }

  .pages-list__flag {
    @include muted;
    flex: none;
    width: 24px;
    text-align: center;
  }

  .pages-list__ask-btns {
    @include row(var(--space-2));
    flex: none;
  }

  .pages-list__ask {
    @include row(var(--space-3));
    position: absolute;
    inset: 0;
    z-index: 3;
    padding: 0 var(--space-3);
    border-radius: inherit;
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px var(--c-danger);
  }

  .pages-list__ask-q {
    @include ellipsis;
    flex: 1;
    min-width: 0;
  }

  .pages-list__ask--page {
    @include stack(var(--space-3));
    bottom: auto;
    padding: var(--space-2);
    @include surface(var(--c-card), $quiet: 45%);
    background: var(--c-card);
    box-shadow:
      inset 0 0 0 1px var(--c-danger),
      0 16px 40px -12px var(--c-scrim);

    .pages-list__ask-btns {
      justify-self: start;
    }
  }

  .pages-list__q {
    @include stack(0);

    p {
      @include ellipsis;
      margin: 0;
      color: var(--c-text-strong);
      font-weight: var(--fw-medium);
      line-height: var(--lh-20);
    }

    span {
      @include muted;
      line-height: var(--lh-20);
    }
  }
</style>
