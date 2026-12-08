<!--
  A dropdown instead of the native <select>: a button (role combobox) and a listbox (Dropdown,
  on the Popover shell: no tip, 4px gap, width="fit"). Focus stays on the button; the active
  option is aria-activedescendant. The trigger owns type-ahead and opening; the list owns
  keys while it is open (↑/↓, Home/End, Enter/Space, Esc/Tab).
  Props:
    value        the picked option's value: bind:value, or a value the parent updates on onchange
    options      [{ value, label, hint?, note?, disabled? }], or groups
                 [{ group, options: [...], rule? }] (note: a line under the option, e.g. why it is
                 off; rule: a thin divider above the group, only when a group before it also shows)
    placeholder  shown when no option has the value
    id           for <label for>; aria-label when there is no label
    onchange     (value, option) on a pick; with it the parent owns the value
    option       snippet (option) for an option's content; default: label + hint
    selected     snippet (option) for the button's content; default: label
    compact      a 24px button as wide as its value (a label row's picker); the list is
                 align="end" and width="fit"
    search       a search field's placeholder: on, the list opens with the groups marked
                 { pinned: true } at its top, then the field (it takes the focus: typing filters the
                 other groups by label and hint, the matched letters in the accent, a group with
                 none hidden; the first result active, Enter picks it, ↑/↓ move, Esc closes),
                 then the other groups scrolling under them, each option its hint on a row under it
-->
<script>
  import { tick } from 'svelte';
  import Dropdown from './Dropdown.svelte';
  import { nextOption } from '../lib/dropdown-nav.js';

  let {
    value = $bindable(),
    options = [],
    placeholder = '',
    id,
    'aria-label': ariaLabel,
    onchange,
    option: optionSnippet,
    selected: selectedSnippet,
    compact = false,
    search = '',
    disabled = false,
  } = $props();

  const uid = $props.id();
  const listId = `${uid}-list`;
  const optionId = (i) => `${listId}-${i}`;

  let open = $state(false);
  let active = $state(-1); // index into flat
  let button = $state();

  const all = $derived(options.some((o) => o.options) ? options : [{ group: '', options }]);
  // searched: the pinned groups always, the others' options whose label or hint has the query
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
  // a text cut around the query's first match: [before, match, after] (no match: [text])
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

  // closed (a pick, Esc): the focus back on the button when it was in the search field
  function close() {
    const back = search && document.activeElement === input;
    open = false;
    query = '';
    if (back) button?.focus();
  }

  // typed in the search field: the first result active (none typed: the picked one)
  function onsearch() {
    const first = top.reduce((n, g) => n + g.options.length, 0);
    const at = q ? (first < flat.length ? first : -1) : flat.indexOf(current);
    active = at >= 0 || q ? at : nextOption(flat, -1, 1); // nothing matches: nothing outlined, Enter does nothing
    const scroll = document.getElementById(listId)?.querySelector('.dd__scroll');
    if (scroll) scroll.scrollTop = 0;
  }

  // the focus left the button or the field: closed, unless it went from one to the other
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
  /** Type-ahead: the next option whose label starts with what was typed in the last 0.5s. */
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
    // searching: a letter typed on the button opens the list with it in the field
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
    // the search field's own keys (letters, Space, Home/End type); list keys are Dropdown's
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
  class={['sel', compact && 'is-compact']}
  {id}
  role="combobox"
  aria-label={ariaLabel}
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
  <span class={['sel__value', !current && 'is-placeholder']}>
    {#if current && selectedSnippet}{@render selectedSnippet(current)}{:else}{current?.label ??
        placeholder}{/if}
  </span>
  <i class="fa-solid fa-chevron-down sel__caret" aria-hidden="true"></i>
</button>

{#snippet marked(text)}
  {#each cut(text) as part, k (k)}{#if k === 1}<mark class="sel__mark">{part}</mark
      >{:else}{part}{/if}{/each}
{/snippet}

{#snippet option(o)}
  {#if optionSnippet}{@render optionSnippet(o)}{:else if search}
    <span class="sel__title">{@render marked(o.label)}</span>{#if o.hint}<span class="sel__path"
        >{@render marked(o.hint)}</span
      >{/if}
  {:else}
    <span class="dd__text">{o.label}</span>{#if o.hint}<span class="dd__hint">{o.hint}</span>{/if}
  {/if}
  {#if o.note}<span class="sel__note">{o.note}</span>{/if}
{/snippet}

{#snippet header()}
  <label class="sel__search">
    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
    <input
      type="text"
      class="sel__input"
      placeholder={search}
      aria-label={search}
      aria-controls={listId}
      aria-activedescendant={active >= 0 ? optionId(active) : undefined}
      autocomplete="off"
      spellcheck="false"
      bind:this={input}
      bind:value={query}
      oninput={onsearch}
      {onkeydown}
      onblur={blur}
    />
  </label>
{/snippet}

{#snippet empty()}
  {#if q && !rest.length}<div class="sel__none">Nothing matches</div>{/if}
{/snippet}

{#if open && button}
  <Dropdown
    {open}
    anchor={button}
    {listId}
    groups={rest}
    pinned={pinned}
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
  @use '../styles/mixins' as *;

  .sel {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    @include row(var(--space-2));
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    line-height: 16px;
    text-align: left;
    cursor: pointer;
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
    outline: none;
    transition: box-shadow var(--dur-fast);

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }

    // in a label row: --size-label (24px), its value's width (at most 70% of the row), the list
    // align="end" and width="fit"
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

      .sel__value {
        flex: 0 1 auto;
      }

      .sel__caret {
        font-size: var(--fs-2xs);
      }
    }
  }

  .sel__value {
    flex: 1;
    min-width: 0;
    @include ellipsis;

    &.is-placeholder {
      color: var(--c-text-muted);
    }
  }

  .sel__caret {
    flex: none;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
  }

  // the search field: a filled 32px row, its icon and placeholder muted
  .sel__search {
    @include row(var(--space-2));
    height: var(--size-control);
    margin: var(--space-2) 0;
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    background: var(--c-fill-active);
    color: var(--c-text-muted);
    cursor: text;
  }

  .sel__input {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--c-text);
    font: inherit;

    &::placeholder {
      color: var(--c-text-muted);
    }
  }

  .sel__title,
  .sel__path {
    @include ellipsis;
  }

  .sel__path {
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
    line-height: 16px;
  }

  // the query's letters
  .sel__mark {
    background: none;
    color: var(--c-accent);
  }

  .sel__none {
    padding: var(--space-2) var(--space-3);
    color: var(--c-text-muted);
  }

  // why an option is off: a muted paragraph under it, the option's width
  .sel__note {
    flex-basis: 100%;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
    white-space: normal;
  }
</style>
