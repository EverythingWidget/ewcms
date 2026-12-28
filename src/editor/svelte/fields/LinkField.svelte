<script>
  import { untrack } from 'svelte';
  import { isWhole } from '../../../render/layout/segments.js';
  import Button from '../controls/Button.svelte';
  import Field from './Field.svelte';
  import FileField from './FileField.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Select from '../controls/Select.svelte';
  import Switch from '../controls/Switch.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { openMedia } from '../state/media.svelte.js';
  import { itemName } from '../sources/source-items.js';
  import { editorName } from '../../lib/editor-name.js';
  import { sourceFile } from '../../../render/content/files.js';
  import { isSafeHref, linkKind, UNSAFE_HREF } from '../../../render/hrefs.js';
  import { isExternal } from '../../../render/is.js';
  import {
    isBlank,
    keepNewTab,
    LINK_MODES,
    linkOfText,
    modeOf,
    typedText,
  } from '../../lib/link-mode.js';

  let {
    live,
    edit,
    label = 'Link',
    value,
    unsaved = false,
    selected = false,
    properties = null,
    empty = '',
    optional = false,
    inline = false,
    apply = '',
    emptyMode = 'page',
    help: ownHelp = '',
    onapply,
    oncancel,
    onvalue,
    onfocus,
  } = $props();
  const uid = $props.id();
  const SEARCH = 'Search pages and items…';
  const NONE = '\u0000';
  const PLACEHOLDER = {
    phone: 'Phone number',
    email: 'Email address',
    url: 'https://…, /path/ or #anchor',
  };
  const NAME = { phone: 'Phone', email: 'Email', url: 'URL' };

  let root = $state();
  export function focus() {
    const el = root?.querySelector('input.field__input') || root?.querySelector('button.select');
    el?.focus();
    el?.select?.();
  }

  const bound = $derived(isWhole(value));
  const kind = $derived(bound ? 'property' : linkKind(value));
  const key = $derived(
    kind === 'page'
      ? `page:${value.page}`
      : kind === 'item'
        ? `item:${value.item?.source}:${value.item?.id}`
        : kind === 'property'
          ? `property:${value[0].property}`
          : '',
  );

  const blank = $derived(isBlank(value));
  let enabled = $state(true);
  let prevEdit = Symbol();
  $effect.pre(() => {
    const has = !blank;
    const nextEdit = edit ?? null;
    const isOptional = optional;
    untrack(() => {
      if (!isOptional || has) enabled = true;
      else if (nextEdit !== prevEdit) enabled = false;
      prevEdit = nextEdit;
    });
  });
  const showPicker = $derived(!optional || enabled);
  function setEnabled(next) {
    onfocus?.();
    enabled = next;
    if (!next) onvalue?.(undefined);
  }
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
  const modeHint = $derived(
    mode === 'phone'
      ? 'Only the number is typed. It is stored as tel:…'
      : mode === 'email'
        ? 'Only the address is typed. It is stored as mailto:…'
        : mode === 'url'
          ? 'A path, an #anchor, or a full URL.'
          : mode === 'file'
            ? 'A downloadable file from Media › Files.'
            : apply && kind === 'page'
            ? 'Stored as the page’s id, so a rename does not break the link.'
            : '',
  );
  const help = $derived([ownHelp, modeHint].filter(Boolean).join(' '));
  const store = (link) => onvalue(keepNewTab(link, value));
  const typed = (v) => store(linkOfText(mode, v, !!empty));
  const newTabOn = $derived(
    value?.newTab === true ||
      (value?.newTab !== false && kind === 'href' && isExternal(String(value.href ?? ''))),
  );
  const showNewTab = $derived(showPicker && !blank && !bound);
  function setNewTab(on) {
    onfocus?.();
    if (!linkKind(value)) return;
    onvalue?.({ ...value, newTab: on });
  }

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
        group: 'Properties',
        options: (properties || []).map((b) => ({
          value: `property:${b.value}`,
          label: `{${b.label}}`,
          hint: 'the item’s property',
        })),
      },
    ];
    if (key && !out.some((g) => g.options.some((o) => o.value === key)))
      out.push({ group: 'Missing', options: [{ value: key, label: `${key} (missing)` }] });
    return out.filter((g) => g.pinned || g.options.length);
  });
  const picked = $derived(key || (blank ? '' : NONE));

  function pick(v) {
    if (!v) return onvalue(undefined);
    const [k, a, b] = v.split(':');
    if (k === 'page') store({ page: a });
    else if (k === 'item') store({ item: { source: a, id: b } });
    else if (k === 'property') onvalue([{ property: a }]);
  }

  const fileName = $derived(kind === 'file' ? String(value.file ?? '') : '');
  function pickFile() {
    onfocus?.();
    openMedia({ key: fileName, pick: edit || '', tab: 'files' });
  }
  function clearFile() {
    onfocus?.();
    onvalue?.(undefined);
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

{#snippet toggle()}
  <Switch {label} checked={enabled} {onfocus} onchange={setEnabled} />
{/snippet}

{#snippet picker()}
  <div class="link-field" bind:this={root} {onkeydown} role="presentation">
    <SegmentedControl
      options={LINK_MODES}
      value={mode}
      label="{inline || apply ? label : 'Link'} kind"
      {onfocus}
      onchange={setMode}
    />
    <svelte:element this={apply ? 'form' : 'div'} class="link-field__row" onsubmit={submit}>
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
      {:else if mode === 'file'}
        <div class="link-field__file">
          <FileField label="File" own={fileName} onchange={pickFile} onclear={clearFile} />
        </div>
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
    {#if showNewTab}
      <label class="link-field__new-tab">
        <span>Open in new tab</span>
        <Switch label="Open in new tab" checked={newTabOn} {onfocus} onchange={setNewTab} />
      </label>
    {/if}
  </div>
{/snippet}

<Field
  {edit}
  {label}
  {unsaved}
  {selected}
  type={showPicker ? 'text' : 'none'}
  bare={inline || !!apply}
  labelFor={!optional && mode === 'page' ? uid : undefined}
  hint={showPicker ? help : ownHelp}
  error={showPicker ? error : ''}
  actions={optional && !inline && !apply ? toggle : undefined}
  children={showPicker ? picker : undefined}
/>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .link-field {
    @include stack(var(--space-2));
  }

  .link-field__row {
    @include row(var(--space-2));
  }

  .link-field__row > :global(.field),
  .link-field__row > :global(.select) {
    flex: 1;
    min-width: 0;
  }

  .link-field__file {
    flex: 1;
    min-width: 0;
  }

  .link-field__new-tab {
    @include row(var(--space-2));
    justify-content: space-between;
  }
</style>
