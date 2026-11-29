<!--
  InfoHelp: a small (i) in a label row that explains its setting. An 11px icon in a 16px circle
  (top-aligned in the 16px label line: the row keeps its height, nothing shifts); at rest the
  quiet text of the surface it sits on (--text-quiet, _mixins.scss surface()), hovered or open
  its strong text on its hover wash (--text-strong, --field-hover). A click opens a
  floating note — a Popover with tone="info" (the help-note tokens, 232px, DM Mono 12/18) —
  under the icon; it flips to stay in view, closes on Esc or a click outside.
    label:    what it explains (its button's name: "About Source")
    children: the note's text (<b> for the terms)
-->
<script>
  import Popover from './Popover.svelte';

  let { label = 'Help', children } = $props();

  let open = $state(false);
  let btn = $state();
</script>

<button
  bind:this={btn}
  type="button"
  class={['ih', open && 'is-open']}
  aria-label={label}
  aria-expanded={open}
  onclick={(e) => {
    e.stopPropagation();
    open = !open;
  }}><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button
>
<Popover {open} onclose={() => (open = false)} anchor={btn} tone="info" tip width={232} {label}>
  <div class="ih__body">
    {@render children?.()}
  </div>
</Popover>

<style lang="scss">
  .ih {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    margin: 0 0 0 4px;
    vertical-align: top;
    border-radius: 50%;
    color: var(--text-quiet);
    font-size: var(--fs-sm);
    line-height: 1;
    cursor: pointer;
    &:hover,
    &.is-open {
      color: var(--text-strong);
      background: var(--field-hover);
    }
    &:focus-visible {
      outline: 1px solid var(--focus-line);
      outline-offset: 1px;
    }
  }

  // typography only: Popover already has the pad, the fill, the ring, the tip, the shadow
  .ih__body {
    font: 400 var(--fs-base) / 18px var(--f-mono);
    letter-spacing: 0;
    text-transform: none;
    text-align: left;
    white-space: normal;
    :global(b) {
      color: var(--text-strong);
      font-weight: 500;
    }
  }
</style>
