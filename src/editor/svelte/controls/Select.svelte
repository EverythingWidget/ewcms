<script>
  import { onMount, tick } from 'svelte';
  import Dropdown from './Dropdown.svelte';
  import Input from './Input.svelte';
  import { nextOption } from './dropdown-nav.js';

  let {
    value = $bindable(),
    options = [],
    placeholder = '',
    id,
    'aria-label': ariaLabel,
    'aria-describedby': describedBy,
    onchange,
    option: optionSnippet,
    selected: selectedSnippet,
    compact = false,
    search = '',
    disabled = false,
    open = $bindable(false),
  } = $props();

  const uid = $props.id();
  const listId = `${uid}-list`;
  const optionId = (i) => `${listId}-${i}`;

  let active = $state(-1);
  let button = $state();

  const all = $derived(options.some((o) => o.options) ? options : [{ group: '', options }]);
  let query = $state('');
  const q = $derived(search ? query.trim().toLowerCase() : '');
  const hits = (o) =>
    String(o.label).toLowerCase().includes(q) ||
    String(o.hint ?? '')
      .toLowerCase()
      .includes(q);
  const groups = $derived(
    q
      ? all
          .map((g) => (g.pinned ? g : { ...g, options: g.options.filter(hits) }))
          .filter((g) => g.options.length)
      : all,
  );
  const top = $derived(search ? groups.filter((g) => g.pinned) : []);
  const rest = $derived(search ? groups.filter((g) => !g.pinned) : groups);
  const flat = $derived([...top, ...rest].flatMap((g) => g.options));
  const pinned = $derived(top.flatMap((g) => g.options));
  const cut = (text) => {
    const s = String(text ?? '');
    const at = q ? s.toLowerCase().indexOf(q) : -1;
    return at < 0 ? [s] : [s.slice(0, at), s.slice(at, at + q.length), s.slice(at + q.length)];
  };
  let input = $state();
  const current = $derived(flat.find((o) => o.value === value));

  function openList(at = flat.indexOf(current)) {
    if (disabled || !flat.length) return;
    active = at >= 0 ? at : nextOption(flat, -1, 1);
    open = true;
    if (search) tick().then(() => input?.focus());
  }

  onMount(() => {
    if (open) {
      open = false;
      openList();
    }
  });

  function close() {
    const back = search && document.activeElement === input;
    open = false;
    query = '';
    if (back) button?.focus();
  }

  function onsearch() {
    const first = top.reduce((n, g) => n + g.options.length, 0);
    const at = q ? (first < flat.length ? first : -1) : flat.indexOf(current);
    active = at >= 0 || q ? at : nextOption(flat, -1, 1);
    const scroll = document.getElementById(listId)?.querySelector('.dropdown__scroll');
    if (scroll) scroll.scrollTop = 0;
  }

  function blur(e) {
    const to = e.relatedTarget;
    if (to && (to === button || to === input)) return;
    close();
  }

  function onPick(_v, o) {
    close();
    if (!o || o.disabled) return;
    if (o.value === value) return;
    if (onchange) onchange(o.value, o);
    else value = o.value;
  }

  let typed = '';
  let typedAt = 0;
  function typeAhead(key) {
    typed = (Date.now() - typedAt > 500 ? '' : typed) + key.toLowerCase();
    typedAt = Date.now();
    const from = typed.length === 1 ? active : active - 1;
    for (let n = 1; n <= flat.length; n++) {
      const j = (from + n) % flat.length;
      if (!flat[j].disabled && String(flat[j].label).toLowerCase().startsWith(typed)) return j;
    }
    return -1;
  }

  function onkeydown(e) {
    const { key } = e;
    if (
      search &&
      !open &&
      key.length === 1 &&
      key !== ' ' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      query = key;
      openList();
      onsearch();
      return;
    }
    if (search && e.currentTarget === input) return;
    if (key.length === 1 && key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const j = typeAhead(key);
      if (j < 0) return;
      e.preventDefault();
      if (open) active = j;
      else openList(j);
      return;
    }
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
        e.preventDefault();
        openList();
      } else if (key === 'Home' || key === 'End') {
        e.preventDefault();
        openList(key === 'Home' ? nextOption(flat, -1, 1) : nextOption(flat, flat.length, -1));
      }
    }
  }
</script>

<button
  type="button"
  class={['select', compact && 'is-compact']}
  {id}
  role="combobox"
  aria-label={ariaLabel}
  aria-describedby={describedBy}
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={listId}
  {disabled}
  aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
  bind:this={button}
  onclick={() => (open ? close() : openList())}
  {onkeydown}
  onblur={search ? blur : () => close()}
>
  <span class={['select__value', !current && 'is-placeholder']}>
    {#if current && selectedSnippet}{@render selectedSnippet(current)}{:else}{current?.label ??
        placeholder}{/if}
  </span>
  <i class="fa-solid fa-chevron-down select__caret" aria-hidden="true"></i>
</button>

{#snippet marked(text)}
  {#each cut(text) as part, k (k)}{#if k === 1}<mark class="select__mark">{part}</mark
      >{:else}{part}{/if}{/each}
{/snippet}

{#snippet option(o)}
  {#if optionSnippet}{@render optionSnippet(o)}{:else if search}
    <span class="select__title">{@render marked(o.label)}</span>{#if o.hint}<span
        class="select__path">{@render marked(o.hint)}</span
      >{/if}
  {:else}
    <span class="option-list-item__text">{o.label}</span>{#if o.hint}<span
        class="option-list-item__hint">{o.hint}</span
      >{/if}
  {/if}
  {#if o.note}<span class="select__note">{o.note}</span>{/if}
{/snippet}

{#snippet header()}
  <label class="select__search">
    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
    <Input
      type="text"
      class="select__input"
      placeholder={search}
      aria-label={search}
      aria-controls={listId}
      aria-activedescendant={active >= 0 ? optionId(active) : undefined}
      autocomplete="off"
      spellcheck="false"
      bind:element={input}
      bind:value={query}
      oninput={onsearch}
      {onkeydown}
      onblur={blur}
    />
  </label>
{/snippet}

{#snippet empty()}
  {#if q && !rest.length}<div class="select__none">Nothing found.</div>{/if}
{/snippet}

{#if open && button}
  <Dropdown
    {open}
    anchor={button}
    {listId}
    groups={rest}
    {pinned}
    {value}
    bind:active
    align={compact ? 'end' : 'start'}
    label={ariaLabel || placeholder}
    mono
    onclose={close}
    onpick={onPick}
    {option}
    header={search ? header : undefined}
    empty={search ? empty : undefined}
    two={(o) => !!(search && o.hint)}
  />
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .select {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    @include row(var(--space-2));
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    line-height: var(--lh-16);
    text-align: left;
    cursor: pointer;
    background: var(--field-bg);
    outline: none;
    transition: box-shadow var(--dur-fast);

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }

    &.is-compact {
      flex: 0 1 auto;
      gap: var(--space-1);
      width: auto;
      max-width: 100%;
      height: var(--size-label);
      padding: 0 var(--space-2);
      border-radius: var(--radius-md);
      color: inherit;
      font-size: var(--fs-sm);

      .select__value {
        flex: 0 1 auto;
      }

      .select__caret {
        font-size: var(--fs-2xs);
      }
    }
  }

  .select__value {
    flex: 1;
    min-width: 0;
    @include ellipsis;

    &.is-placeholder {
      color: var(--c-text-quiet);
    }
  }

  .select__caret {
    flex: none;
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
  }

  .select__search {
    @include row(var(--space-2));
    height: var(--size-control);
    margin: var(--space-2) 0;
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    background: var(--c-fill-active);
    color: var(--c-text-quiet);
    cursor: text;
  }

  .select__search :global(.select__input) {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--c-text);
    font: inherit;

    &::placeholder {
      color: var(--c-text-quiet);
    }
  }

  .select__title,
  .select__path {
    @include ellipsis;
  }

  .select__path {
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
    line-height: var(--lh-16);
  }

  .select__mark {
    background: none;
    color: var(--c-accent);
  }

  .select__none {
    padding: var(--space-2) var(--space-3);
    color: var(--c-text-quiet);
  }

  .select__note {
    flex-basis: 100%;
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
    white-space: normal;
  }
</style>
