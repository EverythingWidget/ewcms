<!--
  The editor's segmented control: a row of buttons joined into one, the picked one filled. The only
  place a .seg / .hset group is made (a value picker: Global / Custom / Off, Desktop | Phone, a
  section's Height). Tabs (a page's Sections | Motion | SEO) are Tabs.svelte.
    options   [{ value, text, title?, icon?, label?, disabled?, off?, class?, style?, onclick? }]
              text: the button's text; with variant 'icon' or 'hset' it is the aria-label (and the
              title unless one is given) and the button shows its icon (a Font Awesome name) or the
              `content` snippet. disabled: a native disabled button. off: kept focusable and
              aria-disabled, dimmed, a click does nothing (a choice that can't be used here; give
              it a title that says why)
    value     the picked option's value (mode 'radio')
    onchange  (value) => …: a click or an arrow key picks it (the picked one too: a click on it
              calls it again)
    onfocus   () => …, called before every pick (the field's own highlight in the preview)
    label     the group's aria-label; labelledby: the id of its label instead; title: its tooltip
    disabled  the whole group can't be used now: every button disabled, quiet colours (no opacity);
              the thumbs variant keeps a muted ring on the picked tile

    mode      'radio' (default): one choice, always one picked: role=radiogroup, buttons
              role=radio with aria-checked and .is-active, one tab stop (the picked one), and the
              arrow keys (Left / Up before, Right / Down after, wrapping; Home / End) move and
              pick. 'buttons': the same look, but each button is an action of its own (its
              onclick, else onchange(value)): role=group, plain buttons, nothing picked
    variant   '' (text, equal shares) | 'icon' (32×32 icon-only cells, as tall as the buttons: the
              preview-size toggle) | 'hset' (40px icon cells, 32px tall, no ring: a section's
              Height and Width, a widget's Layer) | 'compact' (small text with an icon before it,
              shares by content: a widget's Size) | 'stacked' (each button a picture over its
              text, 4px padding: the Aspect popup's ratio outlines; give `content`)
    content   snippet (option) to draw a button's inside instead of its icon and text
    class     on the group; a place for it in its parent (a margin, a flex share)
  buttonOf(value) → that option's button (a popover's anchor).
-->
<script>
  let {
    options = [],
    value,
    onchange,
    onfocus,
    label,
    labelledby,
    title,
    mode = 'radio',
    variant = '',
    disabled = false,
    content,
    class: cls,
  } = $props();

  let root = $state();
  const radio = $derived(mode !== 'buttons');
  const iconic = $derived(variant === 'icon' || variant === 'hset');
  const same = (a, b) => a === b;
  const picked = $derived(options.findIndex((o) => same(o.value, value)));
  const usable = (o) => !o.disabled && !o.off;
  // the one tab stop: the picked button, else the first that can be used
  const stop = $derived(
    picked >= 0 && usable(options[picked]) ? picked : options.findIndex(usable),
  );

  export function buttonOf(v) {
    return root?.querySelectorAll('button')[options.findIndex((o) => same(o.value, v))];
  }

  function pick(o) {
    if (o.off || o.disabled) return;
    if (!radio) {
      (o.onclick ?? (() => onchange?.(o.value)))();
      return;
    }
    onfocus?.();
    onchange?.(o.value);
  }

  function keydown(e) {
    if (!radio || e.altKey || e.ctrlKey || e.metaKey) return;
    const KEYS = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    const live = options.map((o, i) => (usable(o) ? i : -1)).filter((i) => i >= 0);
    if (!live.length) return;
    const at = e.target.closest('button');
    const from = [...root.querySelectorAll('button')].indexOf(at);
    let to;
    if (e.key === 'Home') to = live[0];
    else if (e.key === 'End') to = live[live.length - 1];
    else if (e.key in KEYS) {
      const k = live.indexOf(from);
      // from a button that can't be picked: the nearest one in that direction
      const after = live.findIndex((i) => i > from);
      const next =
        k >= 0
          ? k + KEYS[e.key]
          : KEYS[e.key] > 0
            ? Math.max(after, 0)
            : live.findLastIndex((i) => i < from);
      to = live[(next + live.length) % live.length];
    } else return;
    e.preventDefault();
    root.querySelectorAll('button')[to]?.focus();
    pick(options[to]);
  }
</script>

<div
  bind:this={root}
  class={[
    variant === 'hset' ? 'hset' : 'seg',
    variant && `seg--${variant}`,
    disabled && 'is-disabled',
    cls,
  ]}
  inert={disabled}
  role={radio ? 'radiogroup' : 'group'}
  aria-label={label}
  aria-labelledby={labelledby}
  {title}
  onkeydown={keydown}
>
  {#each options as o, i (o.value)}
    {@const on = radio && i === picked}
    <button
      type="button"
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? on : undefined}
      aria-label={o.label ?? (iconic ? o.text : undefined)}
      aria-disabled={o.off || undefined}
      tabindex={radio ? (i === stop ? 0 : -1) : undefined}
      disabled={o.disabled || disabled}
      title={o.title ?? (iconic ? o.text : undefined)}
      class={[
        variant === 'hset' ? 'hset__btn' : 'seg__btn',
        on && 'is-active',
        o.off && 'is-off',
        o.class,
      ]}
      style={o.style}
      onclick={() => pick(o)}
    >
      {#if content}{@render content(o)}
      {:else}
        {#if o.icon}<i
            class={['fa-solid', `fa-${o.icon}`, variant === 'compact' && 'seg__ic']}
            aria-hidden="true"
          ></i>{/if}
        {#if !iconic}{o.text}{/if}
      {/if}
    </button>
  {/each}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  // the editor's .seg: shaped like the input fields (8px corners); its buttons share the row
  :global(.seg) {
    display: flex;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
    overflow: hidden;
  }

  :global(.seg__btn) {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    cursor: pointer;
    padding: var(--space-2);
    border-radius: 0;
    @include muted;
    color: var(--seg-color, var(--text-quiet));
    letter-spacing: 0.06em;
    text-transform: uppercase;
    @include ellipsis;
    transition:
      background var(--dur-base),
      color var(--dur-base);
    line-height: 16px;
  }

  :global(.seg__btn:not(.is-active):hover) {
    background: var(--field-hover);
    color: var(--text-strong);
  }

  :global(.seg__btn.is-active) {
    background: var(--seg-active-bg, var(--selected-bg));
    color: var(--seg-active-color, var(--selected-fg));
  }

  // the whole group disabled: quiet colours. Set on the group, or by an ancestor that disables
  // several fields at once (the cookie banner's fields while the banner is off)
  :global(.seg.is-disabled),
  :global(.is-seg-disabled) {
    --seg-color: var(--c-text-faint);
    --seg-active-bg: var(--field-hover);
    --seg-active-color: var(--c-text-dim);
  }

  :global(.seg.is-disabled .seg__btn) {
    cursor: default;
  }

  // thumbs: separate tiles, each a thumbnail over its label (ThumbChoice), a ring on the picked one
  :global(.seg--thumbs) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
    background: none;
    box-shadow: none;
    overflow: visible;
    border-radius: 0;
  }

  :global(.seg--thumbs .seg__btn) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
    text-transform: none;
    letter-spacing: 0;
  }

  :global(.seg--thumbs .seg__btn.is-active) {
    background: var(--field-bg);
    box-shadow: inset 0 0 0 2px var(--c-text);
    color: var(--c-text);
  }

  :global(.seg--thumbs.is-disabled .seg__btn),
  :global(.seg--thumbs.is-disabled .seg__btn.is-active) {
    background: var(--field-bg-dim);
    color: var(--c-text-faint);
  }

  :global(.seg--thumbs.is-disabled .seg__btn.is-active) {
    box-shadow: inset 0 0 0 2px var(--c-text-muted);
  }

  // a choice that can't be used here
  :global(.seg__btn.is-off) {
    opacity: var(--o-disabled);
    cursor: not-allowed;
  }

  // icon: icon-only 32×32 cells, as tall as the buttons (Desktop | Phone)
  :global(.seg--icon .seg__btn) {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--size-control);
    height: var(--size-control);
    padding: 0;
    font-size: var(--fs-lg);
    line-height: 1;
  }

  // stacked: the content (a picture, then its text) in a column, centred
  :global(.seg--stacked .seg__btn) {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
  }

  // compact: small text, an icon before each; shares by content, so a pick never moves them
  :global(.seg--compact .seg__btn) {
    display: flex;
    flex: 1 1 auto;
    gap: var(--space-1);
    align-items: center;
    justify-content: center;
    padding-inline: var(--space-1);
    font-size: var(--fs-xs);
    white-space: nowrap;
  }

  :global(.seg__ic) {
    font-size: var(--fs-xs);
  }

  // hset: a joined group of icon buttons, no padding or gaps, its buttons edge to edge (40px
  // each), 32px tall like the inputs; filled, no ring; the picked one in the accent on a faint
  // ground, a hovered one white on a 17% wash
  :global(.hset) {
    display: flex;
    flex: none;
    height: var(--size-control);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
    justify-self: start;
  }

  :global(.hset__btn) {
    display: grid;
    flex: 1;
    place-items: center;
    height: 100%;
    width: 40px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    color: var(--text-quiet);
    cursor: pointer;
    transition:
      color var(--dur-fast),
      background var(--dur-fast);
  }

  :global(.hset__btn:hover) {
    color: var(--text-strong);
    background: var(--field-hover);
  }

  :global(.hset__btn.is-active) {
    background: var(--selected-bg);
    color: var(--selected-fg);
  }

  :global(.hset__btn:focus-visible) {
    @include focus-ring;
  }
</style>
