<!--
  A link (src/render/hrefs.js), one shared field: a segmented control (Page | Phone | Email | URL)
  over one input. Page: a searchable list of the site's pages and a source's items (by their
  ids), and a property of the widget's item (binds, [{ property }]); Phone and Email: only the
  number or the address (tel: / mailto: is added on save); URL: a full address, a path or an
  #anchor. The kind is read off the value (lib/link-mode.js), never stored: no new key, the
  link is { page } | { item } | { href } | [{ property }] as it always was. value: the link;
  onvalue(next) gets the next one (undefined: no link, when `empty` is set).
  apply: a label ('Link') makes it a small form: the changes stay in `value` (the caller's draft)
  until its button (or Enter) calls onapply; Esc calls oncancel (the text toolbar's link box).
  focus(): the input (its text selected), else the page list's button.
  Used by widget settings and list fields (GroupFields.svelte, ListLead), the header's menu
  and CTA (HeaderPart), the text toolbar (WidgetToolbar) and a source's link property
  (SourcesModal: the stored text of an old site reads as { href }, asLink).
-->
<script>
  import { untrack } from 'svelte';
  import { isWhole } from '../../render/layout/elements.js';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import Select from './Select.svelte';
  import { ui } from './ui.svelte.js';
  import { itemName } from './source-items.js';
  import { editorName } from '../lib/editor-name.js';
  import { sourceFile } from '../../render/files.js';
  import { isSafeHref, linkKind, UNSAFE_HREF } from '../../render/hrefs.js';
  import { isBlank, LINK_MODES, linkOfText, modeOf, typedText } from '../lib/link-mode.js';

  let {
    live,
    edit,
    label = 'Link',
    value,
    unsaved = false,
    selected = false,
    binds = null,
    empty = '',
    inline = false,
    apply = '',
    emptyMode = 'page',
    onapply,
    oncancel,
    onvalue,
    onfocus,
  } = $props();
  const uid = $props.id();
  const SEARCH = 'Search pages and items…';
  const NONE = '\u0000'; // a Select value no option has: the list shows its placeholder
  const PLACEHOLDER = {
    phone: 'Phone number',
    email: 'Email address',
    url: 'https://…, /path/ or #anchor',
  };
  const NAME = { phone: 'Phone', email: 'Email', url: 'URL' };

  let root = $state();
  /** The input (its text selected), else the page list's button. */
  export function focus() {
    const el = root?.querySelector('input.tf__input') || root?.querySelector('button.sel');
    el?.focus();
    el?.select?.();
  }

  const bound = $derived(isWhole(value));
  const kind = $derived(bound ? 'bind' : linkKind(value));
  const key = $derived(
    kind === 'page'
      ? `page:${value.page}`
      : kind === 'item'
        ? `item:${value.item?.source}:${value.item?.id}`
        : kind === 'bind'
          ? `bind:${value[0].property}`
          : '',
  );

  // the tab: read off the value, and kept in step with it while the value is a link; a tab picked
  // by hand holds until the value changes (the input is empty, or what is typed there is the
  // value: no address yet keeps the tab, so clearing the input does not jump to Page)
  const blank = $derived(isBlank(value));
  const sig = $derived(JSON.stringify(value ?? null));
  let mode = $state('page');
  let seen = false;
  $effect.pre(() => {
    void sig;
    untrack(() => {
      if (seen && blank) return;
      mode = modeOf(value, emptyMode);
      seen = true;
    });
  });
  function setMode(next) {
    onfocus?.();
    mode = next;
  }

  const text = $derived(typedText(mode, value));
  const error = $derived(mode === 'url' && text && !isSafeHref(text) ? UNSAFE_HREF : '');
  const help = $derived(
    mode === 'phone'
      ? 'Only the number is typed. It is stored as tel:…'
      : mode === 'email'
        ? 'Only the address is typed. It is stored as mailto:…'
        : mode === 'url'
          ? 'A path, an #anchor, or a full URL.'
          : apply && kind === 'page'
            ? 'Stored as the page’s id, so a rename does not break the link.'
            : '',
  );
  const typed = (v) => onvalue(linkOfText(mode, v, !!empty));

  const pages = $derived(
    ui.pages.filter((p) => p.kind === 'page' && !p.items && p.pid && p.path !== '/404/'),
  );
  const items = $derived.by(() => {
    return live.sources.flatMap((source) => {
      const list = live.get(sourceFile(source), '/items');
      const schema = live.schema(sourceFile(source));
      return (Array.isArray(list) ? list : [])
        .filter((it) => it?.id)
        .map((it) => ({
          value: `item:${source}:${it.id}`,
          label: itemName(it, schema),
          hint: editorName(source),
        }));
    });
  });
  // pinned at the top: No link (when it may be empty); then the search field (Select's search)
  // and the groups under it: Pages, Items, this item's properties
  const options = $derived.by(() => {
    const out = [
      {
        group: '',
        pinned: true,
        options: empty ? [{ value: '', label: inline ? label : empty }] : [],
      },
      {
        group: 'Pages',
        options: pages.map((p) => ({ value: `page:${p.pid}`, label: p.title, hint: p.path })),
      },
      { group: 'Items', options: items },
      {
        group: 'This item',
        options: (binds || []).map((b) => ({
          value: `bind:${b.value}`,
          label: `This item's ${b.label}`,
          hint: 'from the item',
        })),
      },
    ];
    // a link to something that isn't there (any more) stays, marked
    if (key && !out.some((g) => g.options.some((o) => o.value === key)))
      out.push({ group: 'Missing', options: [{ value: key, label: `${key} (missing)` }] });
    return out.filter((g) => g.pinned || g.options.length);
  });
  // the list shows what is saved when it is a page, an item or a property; an address typed
  // under another tab is not a pick (a blank link: No link, where that is allowed)
  const picked = $derived(key || (blank ? '' : NONE));

  function pick(v) {
    if (!v) return onvalue(undefined);
    const [k, a, b] = v.split(':');
    if (k === 'page') onvalue({ page: a });
    else if (k === 'item') onvalue({ item: { source: a, id: b } });
    else if (k === 'bind') onvalue([{ property: a }]);
  }

  function submit(e) {
    e.preventDefault();
    if (!error) onapply?.();
  }
  function onkeydown(e) {
    if (e.key !== 'Escape' || !oncancel) return;
    e.stopPropagation();
    oncancel();
  }
</script>

<!-- bare: under its image (an image list's row) or in the toolbar's box: no label above; the
     list or the input names itself. The hint wraps the tabs and the input row, so it sits
     under the row -->
<Field
  {edit}
  {label}
  {unsaved}
  {selected}
  bare={inline || !!apply}
  labelFor={mode === 'page' ? uid : undefined}
  {help}
  {error}
>
  <div class="lf" bind:this={root} {onkeydown} role="presentation">
    <SegmentedControl
      options={LINK_MODES}
      value={mode}
      label="{inline || apply ? label : 'Link'} kind"
      {onfocus}
      onchange={setMode}
    />
    <svelte:element this={apply ? 'form' : 'div'} class="lf__row" onsubmit={submit}>
      {#if mode === 'page'}
        <Select
          id={uid}
          value={picked}
          {options}
          placeholder={inline ? label : 'Pick…'}
          aria-label={label}
          search={SEARCH}
          onchange={pick}
        />
      {:else}
        <Field
          bare
          label={NAME[mode]}
          placeholder={PLACEHOLDER[mode]}
          value={text}
          {onfocus}
          onvalue={typed}
        />
      {/if}
      {#if apply}
        <Button variant="ghost" type="submit" disabled={!!error}>{apply}</Button>
      {/if}
    </svelte:element>
  </div>
</Field>

<style lang="scss">
  @use '../styles/mixins' as *;

  .lf {
    @include stack(var(--space-2));
  }

  .lf__row {
    @include row(var(--space-2));
  }

  .lf__row > :global(.tf),
  .lf__row > :global(.sel) {
    flex: 1;
    min-width: 0;
  }
</style>
