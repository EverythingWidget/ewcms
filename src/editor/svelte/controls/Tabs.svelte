<script>
  let {
    tabs,
    value,
    onpick,
    label,
    role = 'tablist',
    class: cls = '',
    id: idProp = '',
    panel = undefined,
    fill = false,
  } = $props();
  const uid = $props.id();
  const id = $derived(idProp || uid);
  const isTab = $derived(role === 'tablist');
  const isNav = $derived(role === 'navigation');

  function onkeydown(e) {
    if (!isTab) return;
    const at = tabs.findIndex(([v]) => v === value);
    const n = tabs.length;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const [v] = tabs[(to + n) % n];
    onpick(v);
    e.currentTarget.querySelector(`#${CSS.escape(`${id}-${v}`)}`)?.focus();
  }
</script>

<svelte:element
  this={isNav ? 'nav' : 'div'}
  class={['tabs', fill && 'tabs--fill', cls]}
  role={isNav ? undefined : role}
  aria-label={label}
  {onkeydown}
>
  {#each tabs as [v, text] (v)}
    <button
      type="button"
      id="{id}-{v}"
      role={isTab ? 'tab' : undefined}
      aria-selected={isTab ? value === v : undefined}
      aria-controls={isTab ? panel : undefined}
      tabindex={isTab && value !== v ? -1 : undefined}
      aria-pressed={isTab || isNav ? undefined : value === v}
      aria-current={isNav && value === v ? 'page' : undefined}
      class={['tabs__btn', value === v && 'is-selected']}
      onclick={() => onpick(v)}>{text}</button
    >
  {/each}
</svelte:element>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .tabs {
    display: flex;
    box-shadow: inset 0 -2px 0 var(--c-tab-line);
  }

  .tabs--fill .tabs__btn {
    flex: 1;
    padding: 0;
  }

  .tabs__btn {
    height: var(--size-control);
    padding: 0 var(--space-3);
    border: 0;
    background: none;
    cursor: pointer;
    @include muted;
    color: var(--c-text-quiet);
    font-weight: var(--fw-semibold);
    letter-spacing: var(--ls-06);
    line-height: var(--lh-16);
    text-transform: uppercase;
    white-space: nowrap;
    transition:
      color var(--dur-fast),
      box-shadow var(--dur-fast);

    &:hover {
      color: var(--c-text-strong);
    }

    &:focus-visible {
      @include focus-ring;
      color: var(--c-text-strong);
    }

    &.is-selected {
      color: var(--c-text-strong);
      box-shadow: inset 0 -2px 0 var(--c-text-strong);
    }
  }
</style>
