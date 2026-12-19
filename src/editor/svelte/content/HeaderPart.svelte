<script>
  import Collapsible from '../controls/Collapsible.svelte';
  import Field from '../fields/Field.svelte';
  import LinkField from '../fields/LinkField.svelte';
  import Button from '../controls/Button.svelte';
  import PageRow from './PageRow.svelte';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import menuItemSchema from '../../forms/menu-item.form.schema.json';
  import { onDestroy } from 'svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import { listDrag, rowsOf } from '../controls/list-drag.svelte.js';
  import { toast, undoToast } from '../state/toasts.svelte.js';
  import { ui, openMenuItem, closeMenuItem } from '../state/ui.svelte.js';
  import { HEADER, LANG_HEADER, LANG_SITE, SITE, STRINGS, THEME } from '../../../render/content/files.js';
  import { newId } from '../../../render/layout/ids.js';
  import { menuIds } from '../../lib/pages.js';
  import { editorName } from '../../lib/editor-name.js';
  import { MAX_HEADER_ROWS, headerRows } from '../../../render/shell/header-rows.js';
  import {
    headerBorderColorOf,
    headerBorderOf,
    headerShadowOf,
  } from '../../../render/theme/header-look.js';
  import { containedOf, gridRowPx } from '../../../render/layout/contain.js';
  import Switch from '../controls/Switch.svelte';
  import Hint from '../controls/Hint.svelte';
  import RoleColorsPicker from '../fields/RoleColorsPicker.svelte';
  import { siteRoleColorsOf } from '../../../render/theme/colors.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { phoneToggleOf } from '../../../render/shell/header.js';

  let { live, actions, tab = 'menu' } = $props();


  const sources = $derived(live.sources);

  const listOf = () => {
    const list = live.get(HEADER, '/header');
    return Array.isArray(list) ? list : [];
  };

  function change(fn) {
    const list = structuredClone(listOf());
    fn(list);
    live.store.set(HEADER, '/header', list, { source: 'panel' });
  }

  const at = (list, path) => (path.length === 1 ? list[path[0]] : list[path[0]].children[path[1]]);
  const siblings = (list, path) => (path.length === 1 ? list : list[path[0]].children);
  const ptrOf = (path, key) =>
    `/header/${path[0]}${path.length > 1 ? `/children/${path[1]}` : ''}/${key}`;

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
  const takenIds = () => menuIds({ header: listOf() });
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
      Object.assign(item, link);
    });
  }

  const lookValue = (key) => live.get(THEME, `/header/${key}`) ?? live.get(HEADER, `/${key}`);
  const rows = $derived(headerRows(lookValue('rows')));
  const border = $derived(headerBorderOf(lookValue('border')));
  const borderColor = $derived(headerBorderColorOf(lookValue('borderColor')));
  const shadow = $derived(headerShadowOf(lookValue('shadow')));

  const BORDER_OPTIONS = [
    ['none', 'None'],
    ['thin', 'Thin'],
    ['medium', 'Medium'],
    ['thick', 'Thick'],
  ];
  const BORDER_COLOR_OPTIONS = [
    ['line', 'Line'],
    ['text', 'Text'],
    ['accent', 'Accent'],
  ];
  const SHADOW_OPTIONS = [
    ['none', 'None'],
    ['soft', 'Soft'],
    ['medium', 'Medium'],
  ];

  function setLook(key, value, fallback) {
    const next = value === fallback ? undefined : value;
    live.store.batch(
      () => {
        live.store.set(THEME, `/header/${key}`, next, { source: 'panel' });
        if (live.get(HEADER, `/${key}`) !== undefined)
          live.store.set(HEADER, `/${key}`, undefined, { source: 'panel' });
      },
      { source: 'panel' },
    );
  }
  const rowsPhone = $derived(headerRows(lookValue('rowsPhone')));
  const phoneView = $derived(ui.viewport === 'phone');
  const rowsKey = $derived(phoneView ? 'rowsPhone' : 'rows');
  const contained = $derived(containedOf(live.get(THEME, '') || {}));
  const site = $derived(siteRoleColorsOf(live.current(THEME)));
  const px = (n, phone) => Math.round(n * gridRowPx(phone ? 390 : 1440, contained, phone));
  function setRows(key, value) {
    if (value !== undefined && !Number.isFinite(value)) return;
    const n =
      value === undefined ? undefined : Math.min(MAX_HEADER_ROWS, Math.max(1, Math.round(value)));
    live.store.batch(
      () => {
        live.store.set(THEME, `/header/${key}`, n, { key: `text:${THEME}#/header/${key}`, source: 'panel' });
        if (live.get(HEADER, `/${key}`) !== undefined) live.store.set(HEADER, `/${key}`, undefined);
      },
      { source: 'panel' },
    );
  }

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
  const rowEl = () =>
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
    lists: () => [rowsOf(dragList, '.header-part__node')],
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
    if (r.id === '404') return "The 404 page can’t be the home page";
    if (r.template) return "A [param] page can’t be the home page";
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

  const cta = $derived(live.get(HEADER, '/cta') || {});
  const ctaLabel = $derived(live.get(LANG_HEADER, '/cta/label'));

  function setName(value) {
    live.store.set(LANG_SITE, '/name', value, { key: `text:${LANG_SITE}#/name`, source: 'panel' });
  }
  function setLogo(value) {
    live.store.set(HEADER, '/logo', value || undefined, { source: 'panel' });
  }
  function setCtaShow(on) {
    live.store.set(HEADER, '/cta/show', on, { source: 'panel' });
  }
  function setCtaLabel(value) {
    live.store.set(LANG_HEADER, '/cta/label', value || undefined, {
      key: `text:${LANG_HEADER}#/cta/label`,
      source: 'panel',
      keep: 1,
    });
  }
  function setCtaLink(link) {
    const next = { ...(live.get(HEADER, '/cta') || {}) };
    delete next.page;
    delete next.item;
    delete next.href;
    if (link) Object.assign(next, link);
    live.store.set(HEADER, '/cta', next, { source: 'panel' });
  }
  const phoneToggle = $derived(phoneToggleOf({ phoneToggle: live.get(HEADER, '/phoneToggle') }));
  const socialOn = $derived(live.get(HEADER, '/socialIcons') === true);
  const socialLinks = $derived.by(() => {
    const list = live.get(SITE, '/social');
    return Array.isArray(list) ? list : [];
  });
  const setSocial = (on) =>
    live.store.set(HEADER, '/socialIcons', on ? true : undefined, { source: 'panel' });
  const CTA_STYLES = [
    { value: 'primary', text: 'Primary' },
    { value: 'secondary', text: 'Secondary' },
    { value: 'tertiary', text: 'Tertiary' },
  ];
  const setCtaStyle = (v) =>
    live.store.set(HEADER, '/cta/style', v === 'primary' ? undefined : v, { source: 'panel' });

  const PHONE_MODES = [
    { value: 'icon', text: 'Icon' },
    { value: 'text', text: 'Text' },
  ];
  const PHONE_ICONS = [
    { value: 'hamburger', text: 'Hamburger', icon: 'bars' },
    { value: 'lines', text: 'Two lines', icon: 'grip-lines' },
    { value: 'plus', text: 'Plus', icon: 'plus' },
    { value: 'chevron', text: 'Arrow', icon: 'chevron-down' },
  ];
  function setPhoneToggle(key, value) {
    const next = { ...(live.get(HEADER, '/phoneToggle') || {}), [key]: value };
    live.store.set(HEADER, '/phoneToggle', next, { source: 'panel' });
  }

</script>

{#snippet fields(entry, path)}
  {@const ptr = (key) => ptrOf(path, key)}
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
    unsaved={['page', 'item', 'href'].some((k) => live.changed(HEADER, ptr(k)))}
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
  {#if path.length === 1 && (entry.items || entry.children?.length)}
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

{#snippet row(entry, path)}
  <PageRow
    el="div"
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
    unsaved={live.changed(HEADER, `/header/${path[0]}${path.length > 1 ? `/children/${path[1]}` : ''}`)}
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
  </PageRow>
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

{#snippet titleTip()}<b>Site name</b>: used as the header’s logo text when there is no
  logo image. Also in Site settings › Name &amp; Details.{/snippet}
{#snippet logoTip()}<b>Logo</b>: an optional image in the header. When set, it replaces the title
  text.{/snippet}

{#snippet rowsTip()}<b>Rows</b>: the header’s height as a number of grid rows (a contained section’s
  cells), so it grows with the window as the sections do. (empty: the theme’s own height) The
  first section of every page starts under it.{/snippet}
{#snippet rowsPhoneTip()}<b>Rows</b>: the same below 760px, in the phone grid’s rows. (empty: the
  same number of rows as desktop){/snippet}

{#if tab === 'menu'}
  <Hint
    >The nav at the top and the phone menu. An item can open a dropdown. Click the menu in the preview
    to move or resize it (it fills the header until you do).</Hint
  >
  <div class="header-part__tree">
    <ul class="header-part__list">
      {#each listOf() as it, i (i)}
        <li
          class={['header-part__node', lifted([i]) && 'is-lifted', dropOf([i])]}
          style:translate={lifted([i]) ? `0 ${drag.dy}px` : null}
        >
          {@render row(it, [i])}
          {#if it.children?.length}
            <ul class="header-part__list header-part__kids">
              {#each it.children as c, j (j)}
                <li
                  class={['header-part__node', j === it.children.length - 1 && 'is-last']}
                  style:translate={lifted([i, j]) ? `0 ${drag.dy}px` : null}
                >
                  {@render row(c, [i, j])}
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
      card={rowEl}
      focus={() => rowEl()?.querySelector('.page-row__open')}
    >
      <div class="fields">{@render fields(openEntry, openPath)}</div>
    </Form>
  {/if}
{:else if tab === 'style'}
  <Hint>The header on every page. Its height is rows of the grid.</Hint>
  <div class="fields">
    <RoleColorsPicker
      {live}
      file={THEME}
      ptr="/header/roleColorsName"
      oldValue={live.get(HEADER, '/roleColorsName')}
      clearOld={() => {
        if (live.get(HEADER, '/roleColorsName') !== undefined)
          live.store.set(HEADER, '/roleColorsName', undefined);
      }}
      fallback={site}
      follow="site"
      label="Role colors"
      hint="Text, buttons and the background color of the header"
    />
    <Field
      edit="{THEME}#/header/{rowsKey}"
      label="Rows"
      type="number"
      min={1}
      max={MAX_HEADER_ROWS}
      empty
      placeholder={phoneView && rows ? String(rows) : "Theme’s"}
      value={(phoneView ? rowsPhone : rows) ?? undefined}
      hint={phoneView
        ? 'On phones. (empty: the same rows as desktop)'
        : "Rows of the grid. (empty: the theme’s height)"}
      helpContent={phoneView ? rowsPhoneTip : rowsTip}
      unsaved={live.changed(THEME, `/header/${rowsKey}`) || live.changed(HEADER, `/${rowsKey}`)}
      reset={phoneView
        ? {
            on: rowsPhone !== null,
            label: 'Rows: follow desktop',
            title: rows ? `Follow desktop (${rows} rows)` : 'Follow desktop',
            run: () => setRows('rowsPhone', undefined),
          }
        : {
            on: rows !== null,
            label: "Rows: use the theme’s",
            title: "Use the theme’s height",
            run: () => setRows('rows', undefined),
          }}
      onvalue={(v) => setRows(rowsKey, v)}
    />
  </div>
  <ul class="header-part__heights" aria-label="The header’s height at common window sizes">
    <li><span>1440 window</span><strong>{rows ? `${px(rows, false)} px` : "Theme’s"}</strong></li>
    <li>
      <span>390 phone</span><strong
        >{rowsPhone || rows ? `${px(rowsPhone ?? rows, true)} px` : "Theme’s"}</strong
      >
    </li>
  </ul>
  <div class="fields">
    <Field
      edit="{THEME}#/header/border"
      label="Border"
      type="seg"
      options={BORDER_OPTIONS}
      value={border}
      unsaved={live.changed(THEME, '/header/border') || live.changed(HEADER, '/border')}
      onvalue={(v) => setLook('border', v, 'none')}
    />
    {#if border !== 'none'}
      <Field
        edit="{THEME}#/header/borderColor"
        label="Border color"
        type="seg"
        options={BORDER_COLOR_OPTIONS}
        value={borderColor}
        unsaved={live.changed(THEME, '/header/borderColor') || live.changed(HEADER, '/borderColor')}
        onvalue={(v) => setLook('borderColor', v, 'line')}
      />
    {/if}
    <Field
      edit="{THEME}#/header/shadow"
      label="Shadow"
      type="seg"
      options={SHADOW_OPTIONS}
      value={shadow}
      unsaved={live.changed(THEME, '/header/shadow') || live.changed(HEADER, '/shadow')}
      onvalue={(v) => setLook('shadow', v, 'none')}
    />
  </div>
{:else}
  <Hint>The site name, logo, a button and social icons. Each can be moved in the preview.</Hint>
  <Collapsible key="header:title" title="Site name">
    <div class="fields">
      <Field
        edit="{LANG_SITE}#/name"
        label="Site name"
        helpContent={titleTip}
        value={live.get(LANG_SITE, '/name')}
        unsaved={live.changed(LANG_SITE, '/name')}
        onvalue={setName}
      />
    </div>
  </Collapsible>
  <Collapsible key="header:logo" title="Logo">
    <div class="fields">
      <Field
        edit="{HEADER}#/logo"
        label="Logo"
        type="image"
        helpContent={logoTip}
        value={live.get(HEADER, '/logo')}
        unsaved={live.changed(HEADER, '/logo')}
        onvalue={setLogo}
      />
    </div>
  </Collapsible>
  <Collapsible key="header:cta" title="CTA button">
    {#snippet bar()}
      <Switch
        label="Show the CTA button"
        title="Shown in the header and the phone menu"
        checked={!!cta.show}
        onchange={setCtaShow}
      />
    {/snippet}
    <div class="fields">
      <Field
        edit="{LANG_HEADER}#/cta/label"
        label="Label"
        placeholder="Contact"
        value={ctaLabel ?? ''}
        unsaved={live.changed(LANG_HEADER, '/cta/label')}
        onvalue={setCtaLabel}
      />
      <LinkField
        {live}
        edit="{HEADER}#/cta/link"
        value={cta}
        empty="None"
        unsaved={['page', 'item', 'href'].some((k) => live.changed(HEADER, `/cta/${k}`))}
        onvalue={setCtaLink}
      />
      <Field label="Style">
        <SegmentedControl
          label="Style"
          options={CTA_STYLES}
          value={cta.style ?? 'primary'}
          onchange={setCtaStyle}
        />
      </Field>
    </div>
  </Collapsible>
  <Collapsible key="header:social" title="Social icons">
    {#snippet bar()}
      <Switch label="Show social icons" checked={socialOn} onchange={setSocial} />
    {/snippet}
    <div class="fields">
      {#if socialLinks.length}
        <ul class="header-part__social">
          {#each socialLinks as s, i (i)}
            <li>{s?.label ?? s?.url}</li>
          {/each}
        </ul>
      {:else}
        <Hint>No social links yet. Add them to site.json "social".</Hint>
      {/if}
    </div>
  </Collapsible>
  <Collapsible key="header:labels" title="Phone menu">
    <div class="fields">
      <Field label="Phone menu button">
        <SegmentedControl
          label="Phone menu button"
          options={PHONE_MODES}
          value={phoneToggle.mode}
          onchange={(v) => setPhoneToggle('mode', v)}
        />
      </Field>
      {#if phoneToggle.mode === 'icon'}
        <Field label="Icon">
          <SegmentedControl
            variant="icon"
            label="Icon"
            options={PHONE_ICONS}
            value={phoneToggle.icon}
            onchange={(v) => setPhoneToggle('icon', v)}
          />
        </Field>
      {:else}
        {@render label('menu', 'Menu button (phones)', 'Menu')}
        {@render label('close', 'Close button (phones)', 'Close')}
      {/if}
    </div>
  </Collapsible>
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
