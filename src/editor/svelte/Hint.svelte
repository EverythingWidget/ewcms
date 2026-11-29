<!--
  The editor's one note: a line of explanation, an empty state, a warning or an error. One size
  always (11px on 16px lines), no `small`.
    tone      'default' (muted text: no box, no icon, no padding, no room kept for an icon),
              'warn' (amber) or 'error' (red): a box (8px padding, 8px radius) with a triangle at
              its start, always in the same place, so nothing shifts. The fill is the tone's
              colour mixed 10% into the surface the hint sits on (--surface, _mixins.scss
              surface()): a solid colour on the panel, the widget pop-up and a window alike.
    flush     margin 0 (default: 0 0 12px, under it); another margin is the parent's, a class here
    class     a place for it in its parent (margin, min-height, a colour)
  Roles: warn = status, error = alert, default none. Content is the children: text, <b>, a link
  or a <button> (a click on the note, which gets an underline). Anything else (data-*, id) goes
  on the <p>.
-->
<script>
  let { tone = 'default', flush = false, class: cls, children, ...rest } = $props();
  const boxed = $derived(tone === 'warn' || tone === 'error');
  const role = $derived(tone === 'warn' ? 'status' : tone === 'error' ? 'alert' : undefined);
</script>

<div class={['hint', boxed && `hint--${tone}`, flush && 'hint--flush', cls]} {role} {...rest}>
  {#if boxed}
    <span class="hint__icon" aria-hidden="true"
      ><i class="fa-solid fa-triangle-exclamation"></i></span
    >
    <div class="hint__text">{@render children?.()}</div>
  {:else}
    {@render children?.()}
  {/if}
</div>

<style lang="scss">
  // the look a parent may change with its own class (a margin, a colour): no specificity
  :global(:where(.hint)) {
    margin: 0 0 var(--space-3);
    color: var(--c-text-muted);
  }

  .hint {
    font-size: var(--fs-sm);
    line-height: 16px;
  }

  .hint--flush {
    margin: 0;
  }

  .hint--warn,
  .hint--error {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-2);
    border-radius: var(--radius-md);
  }

  .hint--warn {
    color: var(--c-notice);
    background: color-mix(in srgb, var(--c-notice) 10%, var(--surface));
  }

  .hint--error {
    color: var(--c-error);
    background: color-mix(in srgb, var(--c-error) 10%, var(--surface));
  }

  // 12px wide, the line's 16px tall, the same place for every box
  .hint__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 12px;
    height: 16px;
    font-size: var(--fs-2xs);
  }

  .hint__text {
    flex: 1;
    min-width: 0;
  }

  // a button in a note (a whole-line link): its words, underlined
  .hint :global(button) {
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;

    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
  }
</style>
