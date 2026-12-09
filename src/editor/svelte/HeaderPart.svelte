<script>
  import Collapsible from './Collapsible.svelte';
  import Field from './Field.svelte';
  import LinkField from './LinkField.svelte';
  import ListField from './ListField.svelte';
  import { ui } from './ui.svelte.js';
  import { HEADER, SITE, STRINGS, THEME } from '../../render/files.js';
  import { editorName } from '../lib/editor-name.js';
  import { MAX_HEADER_ROWS, headerRows } from '../../render/header-rows.js';
  import { containedOf, gridRowPx } from '../../render/layout/contain.js';
  import Switch from './Switch.svelte';
  import Hint from './Hint.svelte';

  let { live, tab = 'menu' } = $props();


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
  const remove = (path) => change((list) => siblings(list, path).splice(path.at(-1), 1));
  const add = (path) =>
    change((list) => {
      const home = ui.pages.find((p) => p.path === '/')?.pid;
      const item = { label: 'New link', ...(home ? { page: home } : { href: '/' }) };
      if (path.length) (list[path[0]].children ||= []).push(item);
      else list.push(item);
    });

  function setLink(path, link) {
    change((list) => {
      const item = at(list, path);
      delete item.page;
      delete item.item;
      delete item.href;
      Object.assign(item, link);
    });
  }

  const rows = $derived(headerRows(live.get(HEADER, '/rows')));
  const rowsPhone = $derived(headerRows(live.get(HEADER, '/rowsPhone')));
  const phoneView = $derived(ui.viewport === 'phone');
  const rowsKey = $derived(phoneView ? 'rowsPhone' : 'rows');
  const contained = $derived(containedOf(live.get(THEME, '') || {}));
  const px = (n, phone) => Math.round(n * gridRowPx(phone ? 390 : 1440, contained, phone));
  function setRows(key, value) {
    if (value !== undefined && !Number.isFinite(value)) return;
    const n =
      value === undefined ? undefined : Math.min(MAX_HEADER_ROWS, Math.max(1, Math.round(value)));
    live.store.set(HEADER, `/${key}`, n, { key: `text:${HEADER}#/${key}`, source: 'panel' });
  }

  const setItems = (path, value) =>
    change((list) => {
      const item = at(list, path);
      if (value) item.items = value;
      else delete item.items;
    });

  function setText(path, key, value) {
    const ptr = ptrOf(path, key);
    const structure = key === 'href';
    live.store.set(HEADER, ptr, value, {
      key: `text:${HEADER}#${ptr}`,
      source: 'panel',
      structure,
    });
  }

  const nameOf = (item) => item.label || '(no label)';

  const cta = $derived(live.get(HEADER, '/cta') || {});

  function setName(value) {
    live.store.set(SITE, '/name', value, { key: `text:${SITE}#/name`, source: 'panel' });
  }
  function setLogo(value) {
    live.store.set(HEADER, '/logo', value || undefined, { source: 'panel' });
  }
  function setCtaShow(on) {
    live.store.set(HEADER, '/cta/show', on, { source: 'panel' });
  }
  function setCtaLabel(value) {
    live.store.set(HEADER, '/cta/label', value, {
      key: `text:${HEADER}#/cta/label`,
      source: 'panel',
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
</script>

{#snippet fields(entry, path)}
  {@const ptr = (key) => ptrOf(path, key)}
  <Field
    edit="{HEADER}#{ptr('label')}"
    label="Label"
    value={entry.label}
    unsaved={live.changed(HEADER, ptr('label'))}
    onvalue={(v) => setText(path, 'label', v)}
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
      edit="{HEADER}#{ptr('all')}"
      label="Link to the page at the end of the dropdown (empty: none)"
      value={entry.all ?? ''}
      unsaved={live.changed(HEADER, ptr('all'))}
      onvalue={(v) => setText(path, 'all', v)}
    />
  {/if}
  {#if path.length === 1 && !entry.items}
    <ListField
      label="Dropdown links"
      items={entry.children || []}
      name={nameOf}
      addLabel="Add dropdown link"
      cards
      onmove={(from, to) => move([path[0], from], to)}
      onremove={(j) => remove([path[0], j])}
      onadd={() => add(path)}
    >
      {#snippet item(child, j)}{@render fields(child, [path[0], j])}{/snippet}
    </ListField>
  {/if}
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

{#snippet titleTip()}<b>Title</b>: the site name, used as the header's logo text when there is no
  logo image. Also in Site settings › Name &amp; Details.{/snippet}
{#snippet logoTip()}<b>Logo</b>: an optional image in the header. When set, it replaces the title
  text.{/snippet}

{#snippet rowsTip()}<b>Rows</b>: the header's height as a number of grid rows (a contained section's
  square cells), so it grows with the window as the sections do. Empty: the theme's own height. The
  first section of every page starts under it.{/snippet}
{#snippet rowsPhoneTip()}<b>Rows</b>: the same below 760px, in the phone grid's rows. Empty: the
  same number of rows as desktop.{/snippet}

{#if tab === 'menu'}
  <Hint
    >The nav at the top and the phone menu. An item can open a dropdown. Click the menu in the preview
    to move or resize it (it fills the header until you do).</Hint
  >
  <div class="fields">
    <ListField
      items={listOf()}
      name={nameOf}
      addLabel="Add link"
      cards
      onmove={(from, to) => move([from], to)}
      onremove={(i) => remove([i])}
      onadd={() => add([])}
    >
      {#snippet item(it, i)}{@render fields(it, [i])}{/snippet}
    </ListField>
  </div>
{:else if tab === 'style'}
  <Hint>The header on every page. Its height is rows of the grid.</Hint>
  <div class="fields">
    <Field
      edit="{HEADER}#/{rowsKey}"
      label="Rows"
      type="number"
      min={1}
      max={MAX_HEADER_ROWS}
      empty
      placeholder={phoneView && rows ? String(rows) : "Theme's"}
      value={(phoneView ? rowsPhone : rows) ?? undefined}
      help={phoneView
        ? 'On phones. Empty: the same rows as desktop.'
        : "Rows of the grid. Empty: the theme's height."}
      tip={phoneView ? rowsPhoneTip : rowsTip}
      unsaved={live.changed(HEADER, `/${rowsKey}`)}
      reset={phoneView
        ? {
            on: rowsPhone !== null,
            label: 'Rows: follow desktop',
            title: rows ? `Follow desktop (${rows} rows)` : 'Follow desktop',
            run: () => setRows('rowsPhone', undefined),
          }
        : {
            on: rows !== null,
            label: "Rows: use the theme's",
            title: "Use the theme's height",
            run: () => setRows('rows', undefined),
          }}
      onvalue={(v) => setRows(rowsKey, v)}
    />
  </div>
  <ul class="heights" aria-label="The header's height at common window sizes">
    <li><span>1440 window</span><strong>{rows ? `${px(rows, false)} px` : "Theme's"}</strong></li>
    <li>
      <span>390 phone</span><strong
        >{rowsPhone || rows ? `${px(rowsPhone ?? rows, true)} px` : "Theme's"}</strong
      >
    </li>
  </ul>
{:else}
  <Hint>The site name, logo and a button in the menu.</Hint>
  <Collapsible key="header:title" title="Title">
    <div class="fields">
      <Field
        edit="{SITE}#/name"
        label="Title"
        tip={titleTip}
        value={live.get(SITE, '/name')}
        unsaved={live.changed(SITE, '/name')}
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
        tip={logoTip}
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
        title="Shown at the end of the menu"
        checked={!!cta.show}
        onchange={setCtaShow}
      />
    {/snippet}
    <div class="fields">
      <Field
        edit="{HEADER}#/cta/label"
        label="Label"
        placeholder="e.g. Contact"
        value={cta.label ?? ''}
        unsaved={live.changed(HEADER, '/cta/label')}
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
    </div>
  </Collapsible>
  <Collapsible key="header:labels" title="Labels">
    <div class="fields">
      {@render label('menu', 'Menu button (phones)', 'Menu')}
      {@render label('close', 'Close button (phones)', 'Close')}
    </div>
  </Collapsible>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .heights {
    @include stack(var(--space-1));
    margin: var(--space-3) 0 0;
    padding: 0;
    @include muted;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
    }

    strong {
      color: var(--c-text);
      font-weight: 400;
    }
  }
</style>
