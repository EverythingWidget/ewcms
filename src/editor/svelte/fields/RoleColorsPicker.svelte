<!-- The role colors picker: all 5 role colors as compact rows (label, and the role's badge, as in Theme › Colors), one is picked. A radio group (arrows, Home and End). `follow` ("site", "page"…): unset follows `fallback`, and the reset arrow goes back to it; without it `fallback` is the default. -->
<script>
  import Field from './Field.svelte';
  import RoleBadge from './RoleBadge.svelte';
  import { ROLE_COLORS } from '../../../render/colors.js';
  import { THEME } from '../../../render/files.js';
  import {
    followEdit,
    followShown,
    roleColorsEdit,
    roleColorsLabel,
    roleColorsShown,
  } from '../../lib/role-colors.js';

  let { live, file, ptr, fallback, follow = '', label, help = '', tip = null, describedby = undefined, helpVars = {} } = $props();

  const opts = () => ({ key: `color:${file}#${ptr}`, source: 'panel' });
  const stored = $derived(live.get(file, ptr));
  const pick = $derived(
    follow
      ? followShown(stored, fallback)
      : { value: roleColorsShown(stored, fallback), own: roleColorsShown(stored, fallback) !== fallback },
  );
  // the row that is picked: the stored one, or (unset) the one it follows
  const shown = $derived(pick.value || fallback);
  const following = $derived(follow && !pick.own);
  const note = $derived(follow ? `the ${follow}'s` : 'default');
  const resetText = $derived(follow ? `Use the ${follow}'s` : `Use ${roleColorsLabel(fallback)}`);
  const theme = $derived(live.get(THEME, '') || {});
  const write = (v) =>
    live.store.set(file, ptr, follow ? followEdit(v) : roleColorsEdit(v, fallback), opts());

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
  {help}
  {tip}
  {describedby}
  {helpVars}
  reset={{
    on: pick.own,
    label: resetText,
    title: resetText,
    run: () => live.store.set(file, ptr, undefined, opts()),
  }}
>
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="role-colors-picker" role="radiogroup" aria-label={label} bind:this={group} onkeydown={keydown}>
    {#each ROLE_COLORS as [name, text] (name)}
      {@const on = name === shown}
      <button
        type="button"
        role="radio"
        class={['role-colors-picker__row', on && 'is-selected', on && following && 'is-following']}
        aria-checked={on}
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
</Field>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .role-colors-picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .role-colors-picker__row {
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

    // picked: normal row background, marked by the focus ring only
    &.is-selected {
      box-shadow: var(--focus-ring);
      color: var(--c-text-strong);
    }

    // unset: the site's row shows as picked, but only as a dashed outline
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
