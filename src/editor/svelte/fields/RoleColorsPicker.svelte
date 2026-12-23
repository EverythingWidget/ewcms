<script>
  import Field from './Field.svelte';
  import RoleBadge from './RoleBadge.svelte';
  import { ROLE_COLORS } from '../../../render/theme/colors.js';
  import { THEME } from '../../../render/content/files.js';
  import {
    followEdit,
    followShown,
    roleColorsEdit,
    roleColorsLabel,
    roleColorsShown,
  } from '../../lib/role-colors.js';

  let { live, file, ptr, fallback, follow = '', label, hint = '', help = '', helpPart = '', helpButton = true, helpVars = {}, oldValue = undefined, clearOld = null } = $props();

  const opts = () => ({ key: `color:${file}#${ptr}`, source: 'panel' });
  const stored = $derived(live.get(file, ptr) ?? oldValue);
  const pick = $derived(
    follow
      ? followShown(stored, fallback)
      : { value: roleColorsShown(stored, fallback), own: roleColorsShown(stored, fallback) !== fallback },
  );
  const shown = $derived(pick.value || fallback);
  const following = $derived(follow && !pick.own);
  const note = $derived(follow ? `the ${follow}'s` : 'default');
  const resetText = $derived(follow ? `Use the ${follow}'s` : `Use ${roleColorsLabel(fallback)}`);
  const theme = $derived(live.get(THEME, '') || {});
  const save = (value) =>
    live.store.batch(
      () => {
        live.store.set(file, ptr, value, opts());
        clearOld?.();
      },
      { source: 'panel' },
    );
  const write = (v) => save(follow ? followEdit(v) : roleColorsEdit(v, fallback));

  let group = $state();
  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const names = ROLE_COLORS.map(([n]) => n);
    const at = names.indexOf(shown);
    let to;
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = (at + names.length - 1) % names.length;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = (at + 1) % names.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = names.length - 1;
    else return;
    e.preventDefault();
    write(names[to]);
    group?.querySelectorAll('button')[to]?.focus();
  }
</script>

<Field
  edit="{file}#{ptr}"
  {label}
  type="none"
  unsaved={live.changed(file, ptr)}
  {hint}
  {help}
  {helpPart}
  {helpButton}
  {helpVars}
  reset={{
    on: pick.own,
    label: resetText,
    title: resetText,
    run: () => save(undefined),
  }}
>
  {#snippet children(describedBy)}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    class="role-colors-picker"
    role="radiogroup"
    aria-label={label}
    aria-describedby={describedBy}
    bind:this={group}
    onkeydown={keydown}
  >
    {#each ROLE_COLORS as [name, text] (name)}
      {@const on = name === shown}
      <button
        type="button"
        role="radio"
        class={['role-colors-picker__list-item', on && 'is-selected', on && following && 'is-following']}
        aria-checked={on}
        aria-describedby={describedBy}
        tabindex={on ? 0 : -1}
        onclick={() => write(name)}
      >
        <span class="role-colors-picker__name">{text}</span>
        {#if name === fallback}
          <span class="role-colors-picker__note"
            >{#if on && following}<i class="fa-solid fa-link" aria-hidden="true"></i>{/if}{note}</span
          >
        {/if}
        <RoleBadge {theme} {name} />
      </button>
    {/each}
  </div>
  {/snippet}
</Field>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .role-colors-picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .role-colors-picker__list-item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    box-sizing: border-box;
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-xs);
    letter-spacing: var(--ls-04);
    text-transform: uppercase;
    text-align: start;
    cursor: pointer;

    &:hover {
      background: var(--field-hover);
    }

    /* picked: normal list item background, marked by the focus ring only */
    &.is-selected {
      box-shadow: var(--focus-ring);
      color: var(--c-text-strong);
    }

    /* unset: the site's list item shows as picked, but only as a dashed outline */
    &.is-following {
      box-shadow: none;
      outline: 1px dashed var(--c-text-faint);
      outline-offset: -1px;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .role-colors-picker__name {
    @include ellipsis;
    min-width: 0;
  }

  .role-colors-picker__note {
    flex: none;
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
    letter-spacing: var(--ls-04);
    text-transform: none;

    i {
      margin-inline-end: var(--space-1);
      font-size: var(--fs-xs);
    }
  }
</style>
