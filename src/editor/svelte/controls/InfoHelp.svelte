<script>
  import Popover from './Popover.svelte';
  import { helpId, helpText } from '../../lib/help-texts.js';

  // help: a group of src/editor/lib/help-texts.js, shown instead of children. describedby: the id of
  // the hidden description (always in the page), which the group's fields name in aria-describedby.
  let { label = 'Help', help = '', vars = {}, describedby = undefined, children } = $props();

  let open = $state(false);
  let btn = $state();
</script>

<button
  bind:this={btn}
  type="button"
  class={['info-help', open && 'is-open']}
  aria-label={label}
  aria-expanded={open}
  onclick={(e) => {
    e.stopPropagation();
    open = !open;
  }}><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button
>
<Popover {open} onclose={() => (open = false)} anchor={btn} tone="info" tip width={232} {label}>
  <div class="info-help__body">
    {#if help}{helpText(help, vars)}{:else}{@render children?.()}{/if}
  </div>
</Popover>
{#if help}<span class="info-help__describedby" id={describedby ?? helpId(help)}>{helpText(help, vars)}</span
  >{/if}

<style lang="scss">
  // in the page for screen readers and LLM agents, never drawn
  .info-help__describedby {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .info-help {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    vertical-align: top;
    border-radius: 50%;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
    line-height: 1;
    cursor: pointer;
    &:hover,
    &.is-open {
      color: var(--c-text-strong);
      background: var(--field-hover);
    }
    &:focus-visible {
      outline: 1px solid var(--focus-line);
      outline-offset: 1px;
    }
  }

  .info-help__body {
    font: var(--fw-regular) var(--fs-base) / var(--lh-18) var(--f-mono);
    letter-spacing: 0;
    text-transform: none;
    text-align: left;
    white-space: normal;
    :global(b) {
      color: var(--c-text-strong);
      font-weight: var(--fw-medium);
    }
  }
</style>
