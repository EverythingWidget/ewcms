<script>
  import Collapsible from '../controls/Collapsible.svelte';
  import Field from '../fields/Field.svelte';
  import LinkField from '../fields/LinkField.svelte';
  import Button from '../controls/Button.svelte';
  import PageCard from './PageCard.svelte';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import { headerFormSchema } from '../../forms/panels.js';
  import menuItemSchema from '../../forms/menu-item.form.schema.json';
  import { onDestroy } from 'svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import { listDrag, itemsOf } from '../controls/list-drag.svelte.js';
  import { toast, undoToast } from '../state/toasts.svelte.js';
  import { ui, openMenuItem, closeMenuItem } from '../state/ui.svelte.js';
  import { HEADER, LANG_HEADER, SITE, STRINGS, THEME } from '../../../render/content/files.js';
  import { newId } from '../../../render/layout/ids.js';
  import { menuIds } from '../../lib/pages.js';
  import { editorName } from '../../lib/editor-name.js';
  import { headerRows } from '../../../render/shell/header-rows.js';
  import { containedOf, gridRowPx } from '../../../render/layout/contain.js';
  import Hint from '../controls/Hint.svelte';
  import { openSiteSettings } from '../dialogs/dialogs.svelte.js';
  import { phoneToggleOf } from '../../../render/shell/header.js';
  import { linkKind } from '../../../render/hrefs.js';

  let { live, actions, tab = 'menu' } = $props();

  const sources = $derived(live.sources);

  const listOf = () => {
    const list = live.get(HEADER, '/menu');
    return Array.isArray(list) ? list : [];
  };

  function change(fn) {
    const list = structuredClone(listOf());
    fn(list);
    live.store.set(HEADER, '/menu', list, { source: 'panel' });
  }

  const at = (list, path) => (path.length === 1 ? list[path[0]] : list[path[0]].children[path[1]]);
  const siblings = (list, path) => (path.length === 1 ? list : list[path[0]].children);
  const ptrOf = (path, key) =>
    `/menu/${path[0]}${path.length > 1 ? `/children/${path[1]}` : ''}/${key}`;

  const move = (path, to) =>
    change((list) => {
      const sib = siblings(list, path);
      sib.splice(to, 0, ...sib.splice(path.at(-1), 1));
    });
  // the menu's structure is the shared header.json, its labels the default language's
  // header.json "labels" by item id ("<id>.all": a dropdown's top link)
  const labelKey = (entry, all = false) => (entry?.id ? `${entry.id}${all ? '.all' : ''}` : null);
  const labelOf = (entry, all = false) => {
    const key = labelKey(entry, all);
    return key ? live.get(LANG_HEADER, `/labels/${key}`) : undefined;
  };
  const takenIds = () => menuIds({ menu: listOf() });
  const remove = (path) =>
    live.store.batch(
      () => {
        const entry = at(listOf(), path);
        for (const it of [entry, ...(entry?.children || [])])
          for (const all of [false, true])
            if (labelOf(it, all) !== undefined)
              live.store.remove(LANG_HEADER, `/labels/${labelKey(it, all)}`, { keep: 1 });
        change((list) => siblings(list, path).splice(path.at(-1), 1));
      },
      { source: 'panel' },
    );
  const add = (path) =>
    live.store.batch(
      () => {
        const home = ui.pages.find((p) => p.path === '/')?.pid;
        const item = { id: newId('mn', takenIds()), ...(home ? { page: home } : { href: '/' }) };
        change((list) => {
          if (path.length) (list[path[0]].children ||= []).push(item);
          else list.push(item);
        });
        live.store.set(LANG_HEADER, `/labels/${item.id}`, 'New link', { source: 'panel' });
      },
      { source: 'panel' },
    );

  function setLink(path, link) {
    change((list) => {
      const item = at(list, path);
      delete item.page;
      delete item.item;
      delete item.href;
      if (link) Object.assign(item, link);
      else delete item.newTab;
    });
  }

  const lookValue = (key) => live.get(THEME, `/header/${key}`) ?? live.get(HEADER, `/${key}`);
  const rows = $derived(headerRows(lookValue('rows')));
  const rowsPhone = $derived(headerRows(lookValue('rowsPhone')));
  const phoneView = $derived(ui.viewport === 'phone');
  const contained = $derived(containedOf(live.get(THEME, '') || {}));
  const px = (n, phone) => Math.round(n * gridRowPx(phone ? 390 : 1440, contained, phone));

  const setItems = (path, value) =>
    change((list) => {
      const item = at(list, path);
      if (value) item.items = value;
      else delete item.items;
    });

  function setLabel(path, value, all = false) {
    let entry = at(listOf(), path);
    if (!entry.id) {
      const id = newId('mn', takenIds());
      change((list) => (at(list, path).id = id));
      entry = { ...entry, id };
    }
    const ptr = `/labels/${labelKey(entry, all)}`;
    live.store.set(LANG_HEADER, ptr, value || undefined, {
      key: `text:${LANG_HEADER}#${ptr}`,
      source: 'panel',
      keep: 1,
    });
  }

  const nameOf = (item) => labelOf(item) || '(no label)';

  const routeOfEntry = (entry) =>
    entry.page ? live.routes.find((r) => r.pid === entry.page && !r.template) : null;
  function pathOf(entry) {
    if (entry.page) return routeOfEntry(entry)?.path ?? '';
    if (entry.href) return entry.href;
    if (entry.items) return `The items of ${editorName(entry.items)}`;
    return entry.children?.length ? 'No page of its own · opens a dropdown' : '';
  }

  const open = $derived(ui.menuItem);
  onDestroy(closeMenuItem);
  const popup = createPopup();
  const keyOf = (path) => path.join('.');
  const openPath = $derived(open ? open.split('.').map(Number) : []);
  const openEntry = $derived.by(() => {
    if (!open) return null;
    const [i, j] = openPath;
    const top = listOf()[i];
    return j === undefined ? top : top?.children?.[j];
  });
  const MENU_ITEM = readFormSchema(menuItemSchema);
  const itemForm = $derived(
    openEntry && {
      ...MENU_ITEM,
      id: openEntry.id || MENU_ITEM.id,
      title: nameOf(openEntry),
      element: 'menu-link:' + open,
    },
  );
  const cardEl = () =>
    document.querySelector(`[data-popup-source="menu-link:${CSS.escape(open ?? '')}"]`);

  function addLink(path) {
    const list = listOf();
    const at = path.length ? [path[0], list[path[0]].children?.length ?? 0] : [list.length];
    add(path);
    openMenuItem(at);
  }
  function removeLink(path) {
    closeMenuItem();
    remove(path);
    undoToast(live.store, 'Menu item removed');
  }

  let dragParent = null;
  let dragList = null;
  const ld = listDrag({
    lists: () => [itemsOf(dragList, '.header-part__node')],
    shape: () => JSON.stringify(listOf().map((it) => it.children?.length ?? 0)),
    ondrop: (d) => {
      closeMenuItem();
      move(dragParent === null ? [d.j] : [dragParent, d.j], d.over.to);
    },
    grabbing: true,
    swallowClick: true,
  });
  const drag = $derived(ld.drag);
  function grab(e, path) {
    if (e.target.closest('.button')) return;
    dragParent = path.length > 1 ? path[0] : null;
    dragList = e.currentTarget.closest('ul');
    ld.grab(e, { j: path.at(-1), parent: dragParent });
  }
  const lifted = (path) =>
    !!drag?.moving && drag.j === path.at(-1) && drag.parent === (path.length > 1 ? path[0] : null);
  const dropOf = (path) =>
    drag?.parent === (path.length > 1 ? path[0] : null) ? ld.dropAt(path.at(-1)) : '';

  let homing = $state(false);
  function homeBlock(entry) {
    const r = routeOfEntry(entry);
    if (!r) return 'Its page has no slug';
    if (r.id === '404') return 'The 404 page can’t be the home page';
    if (r.template) return 'A [param] page can’t be the home page';
    return '';
  }
  async function setHome(entry) {
    const r = routeOfEntry(entry);
    if (!r || homing) return;
    homing = true;
    const res = await actions.pagesOp({ op: 'home', id: r.pid });
    homing = false;
    if (res)
      toast(`${nameOf(entry)} is the home page now. The old home page is at /${res.oldHome}/`, {
        kind: 'ok',
      });
  }

  const phoneToggle = $derived(phoneToggleOf({ phoneToggle: live.get(HEADER, '/phoneToggle') }));
  const socialLinks = $derived.by(() => {
    const list = live.get(SITE, '/social');
    return Array.isArray(list) ? list : [];
  });
</script>

{#snippet fields(entry, path)}
  {@const ptr = (key) => ptrOf(path, key)}
  {@const hasSubmenu = path.length === 1 && !!(entry.items || entry.children?.length)}
  {@const hasLink = !!linkKind(entry)}
  <Field
    edit="{LANG_HEADER}#/labels/{labelKey(entry)}"
    label="Label"
    value={labelOf(entry)}
    unsaved={!!entry.id && live.changed(LANG_HEADER, `/labels/${labelKey(entry)}`)}
    onvalue={(v) => setLabel(path, v)}
  />
  <LinkField
    {live}
    edit="{HEADER}#{ptr('page')}"
    value={entry}
    optional={hasSubmenu}
    unsaved={['page', 'item', 'href', 'newTab'].some((k) => live.changed(HEADER, ptr(k)))}
    onvalue={(link) => setLink(path, link)}
  />
  {#if !entry.children?.length}
    <Field
      label={path.length === 1 ? 'Dropdown: the items of' : 'Lists the items of'}
      type="select"
      options={[
        { value: '', label: 'None' },
        ...sources.map((s) => ({ value: s, label: editorName(s) })),
      ]}
      value={entry.items ?? ''}
      unsaved={live.changed(HEADER, ptr('items'))}
      onvalue={(v) => setItems(path, v)}
    />
  {/if}
  {#if hasSubmenu && hasLink}
    <Field
      edit="{LANG_HEADER}#/labels/{labelKey(entry, true)}"
      label="Link to the page at the top of the dropdown (empty: none)"
      value={labelOf(entry, true) ?? ''}
      unsaved={!!entry.id && live.changed(LANG_HEADER, `/labels/${labelKey(entry, true)}`)}
      onvalue={(v) => setLabel(path, v, true)}
    />
  {/if}
  {#if entry.page && routeOfEntry(entry)?.path !== '/'}
    {@const why = homeBlock(entry)}
    <div class="header-part__sethome">
      <Button
        icon="house"
        disabled={!!why || homing}
        title={why || 'Make its page the home page: its URL redirects to /'}
        onclick={() => setHome(entry)}>Set as home page</Button
      >
    </div>
  {/if}
{/snippet}

{#snippet card(entry, path)}
  <PageCard
    compact
    title={nameOf(entry)}
    path={pathOf(entry)}
    pathMuted={!entry.page && !entry.href}
    home={!!entry.page && routeOfEntry(entry)?.path === '/'}
    openTitle="{nameOf(entry)} · double click: its settings"
    onopen={(e) => e.detail === 0 && openMenuItem(path)}
    ondblopen={() => openMenuItem(path)}
    lead="grip"
    leadLabel="Move {nameOf(entry)} (drag)"
    leadTitle="Drag to reorder"
    unsaved={live.changed(
      HEADER,
      `/menu/${path[0]}${path.length > 1 ? `/children/${path[1]}` : ''}`,
    )}
    sel={open === keyOf(path)}
    lifted={lifted(path)}
    drop={path.length > 1 ? dropOf(path) : ''}
    data-popup-source="menu-link:{keyOf(path)}"
    onpointerdown={(e) => grab(e, path)}
  >
    {#if path.length === 1 && !entry.items}
      <Button
        variant="ghost"
        icon="plus"
        aria-label="Add a link inside {nameOf(entry)}"
        title="Add a link inside (a dropdown)"
        onclick={() => addLink(path)}
      />
    {/if}
    <Button
      variant="ghost"
      icon="link-slash"
      aria-label="Remove {nameOf(entry)} from menu"
      title="Remove from menu"
      onclick={() => removeLink(path)}
    />
  </PageCard>
{/snippet}

{#snippet label(key, title, fallback)}
  <Field
    edit="{STRINGS}#/header/{key}"
    label={title}
    placeholder={fallback}
    value={live.get(STRINGS, `/header/${key}`)}
    unsaved={live.changed(STRINGS, `/header/${key}`)}
    onvalue={(v) =>
      live.store.set(STRINGS, `/header/${key}`, v || undefined, {
        source: 'panel',
        key: `strings:header/${key}`,
      })}
  />
{/snippet}

{#snippet titleHead()}
  <Collapsible key="header:title" title="Site name" />
{/snippet}
{#snippet logoHead()}
  <Collapsible key="header:logo" title="Logo" />
{/snippet}
{#snippet ctaHead()}
  <Collapsible key="header:cta" title="CTA button" />
{/snippet}
{#snippet socialHead()}
  <Collapsible key="header:social" title="Social icons" />
{/snippet}
{#snippet socialList()}
  {#if socialLinks.length}
    <ul class="header-part__social">
      {#each socialLinks as s, i (s?.id ?? i)}
        <li>{s?.label ?? s?.url}</li>
      {/each}
    </ul>
  {:else}
    <Hint>No social links yet. Add them in Site settings › Social links.</Hint>
    <Button variant="ghost" onclick={() => openSiteSettings('social')}>Open Social links</Button>
  {/if}
{/snippet}
{#snippet phoneHead()}
  <Collapsible key="header:labels" title="Phone menu" />
{/snippet}
{#snippet phoneLabels()}
  {#if phoneToggle.mode !== 'icon'}
    {@render label('menu', 'Menu button (phones)', 'Menu')}
    {@render label('close', 'Close button (phones)', 'Close')}
  {/if}
{/snippet}

{#if tab === 'menu'}
  <Hint
    >The nav at the top and the phone menu. An item can open a dropdown. Click the menu in the
    preview to move or resize it (it fills the header until you do).</Hint
  >
  <div class="header-part__tree">
    <ul class="header-part__list">
      {#each listOf() as it, i (it.id ?? i)}
        <li
          class={['header-part__node', lifted([i]) && 'is-lifted', dropOf([i])]}
          style:translate={lifted([i]) ? `0 ${drag.dy}px` : null}
        >
          {@render card(it, [i])}
          {#if it.children?.length}
            <ul class="header-part__list header-part__kids">
              {#each it.children as c, j (c.id ?? j)}
                <li
                  class={['header-part__node', j === it.children.length - 1 && 'is-last']}
                  style:translate={lifted([i, j]) ? `0 ${drag.dy}px` : null}
                >
                  {@render card(c, [i, j])}
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
    <div class="header-part__add">
      <Button icon="plus" onclick={() => addLink([])}>Add link</Button>
    </div>
  </div>

  {#if open && openEntry}
    <Form
      schema={itemForm}
      {live}
      tone="page"
      icon="bars"
      iconTitle="Menu link"
      showLocate={false}
      transient={!openEntry?.id}
      {popup}
      onclose={closeMenuItem}
      card={cardEl}
      focus={() => cardEl()?.querySelector('.page-card__open')}
    >
      <div class="fields">{@render fields(openEntry, openPath)}</div>
    </Form>
  {/if}
{:else if tab === 'style'}
  <Hint>The header on every page. Its height is rows of the grid.</Hint>
  <Form schema={headerFormSchema(live, { tab: 'style', phone: phoneView })} {live} transient />
  <ul class="header-part__heights" aria-label="The header’s height at common window sizes">
    <li><span>1440 window</span><strong>{rows ? `${px(rows, false)} px` : 'Theme’s'}</strong></li>
    <li>
      <span>390 phone</span><strong
        >{rowsPhone || rows ? `${px(rowsPhone ?? rows, true)} px` : 'Theme’s'}</strong
      >
    </li>
  </ul>
{:else}
  <Hint>The site name, logo, a button and social icons. Each can be moved in the preview.</Hint>
  <Form
    schema={headerFormSchema(live, { tab: 'elements', phone: phoneView })}
    {live}
    transient
    slots={{
      titleHead: titleHead,
      logoHead: logoHead,
      ctaHead: ctaHead,
      socialHead: socialHead,
      socialList: socialList,
      phoneHead: phoneHead,
      phoneLabels: phoneLabels,
    }}
  />
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .header-part__heights {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    @include muted;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
    }

    strong {
      color: var(--c-text);
      font-weight: var(--fw-regular);
    }
  }

  .header-part__tree {
    @include stack(var(--space-3));
  }

  .header-part__list {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .header-part__node {
    position: relative;
    @include drop-line(var(--space-1));

    &.is-lifted {
      z-index: 2;
    }
  }

  .header-part__kids {
    margin-top: var(--space-1);
    margin-left: var(--space-4);
    padding-left: var(--space-3);

    > .header-part__node::before,
    > .header-part__node::after {
      content: '';
      position: absolute;
      left: calc(var(--space-3) * -1);
      background: var(--c-text-faint);
    }

    > .header-part__node::before {
      top: calc(var(--space-1) * -1);
      width: 1px;
      height: calc(100% + var(--space-1));
    }

    > .header-part__node.is-last::before {
      height: calc(var(--space-1) + var(--size-control) / 2);
    }

    > .header-part__node::after {
      top: calc(var(--size-control) / 2 - 1px);
      width: var(--space-3);
      height: 1px;
    }
  }

  .header-part__add,
  .header-part__sethome {
    display: flex;
  }
</style>
