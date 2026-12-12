<script>
  import Button from '../controls/Button.svelte';
  import { nameOf } from '../fields/content-groups.js';
  import { grow } from '../../lib/grow.js';
  import { widgetType } from '../../../widgets/index.js';

  let {
    widget,
    onopen,
    onselect,
    open = false,
    blocked = false,
    hot = false,
    onhover,
    ongrab,
    lifted = false,
    dy = 0,
    drop = '',
    motion = null,
    body = undefined,
    after = undefined,
    note = undefined,
  } = $props();

  const label = $derived(widgetType(widget?.type)?.label || `Unknown type "${widget?.type}"`);
  const name = $derived(nameOf(widget));
  const on = $derived(widget?.config?.enabled !== false);
</script>

<li
  class={['widget-row', lifted && 'is-lifted', drop]}
  style:translate={lifted ? `0 ${dy}px` : null}
  data-row
  onpointerenter={() => onhover?.(true)}
  onpointerleave={() => onhover?.(false)}
>
  <div
    class={[
      'widget-row__card',
      !on && 'is-off',
      open && 'is-open',
      blocked && 'is-blocked',
      hot && 'is-hot',
      lifted && 'is-lifted',
    ]}
    data-widget-row={widget?.id}
  >
    <div class="widget-row__head">
      <span
        class="widget-row__grip"
        title="Drag to change reading order"
        aria-hidden="true"
        onpointerdown={ongrab}><i class="fa-solid fa-grip-vertical"></i></span
      >
      {#if motion?.elements}
        <span class="widget-row__disclosure">
          <button
            type="button"
            class="widget-row__toggle"
            aria-expanded={motion.expanded}
            aria-label="Animated elements of {label}"
            title={motion.expanded ? 'Hide its animated elements' : 'Show its animated elements'}
            onclick={motion.ontoggle}
            ><i
              class={['fa-solid fa-chevron-right widget-row__caret', motion.expanded && 'is-open']}
              aria-hidden="true"
            ></i></button
          >
        </span>
      {/if}
      <button
        type="button"
        class="widget-row__open"
        title="Double-click to open {label}"
        aria-haspopup="dialog"
        aria-expanded={open}
        onclick={(e) => !blocked && onselect?.(e)}
        ondblclick={(e) => {
          e.stopPropagation();
          if (blocked || e.ctrlKey || e.metaKey || e.shiftKey) return;
          onopen();
        }}
        onkeydown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          onopen();
        }}
      >
        <span>{label}</span>
        {#if name}<span class="widget-row__name">{name}</span>{/if}
      </button>
      {#if motion}
        <span class="widget-row__anim">{motion.animation || 'none'}</span>
        <span class="widget-row__play">
          <Button
            variant="ghost"
            icon="play"
            aria-label="Replay"
            disabled={!motion.animation}
            onclick={motion.onreplay}
          />
        </span>
      {/if}
    </div>
    {#if note}<span class="widget-row__note"
        ><i class="fa-solid fa-up-down" aria-hidden="true"></i>Shown above the {note} on the page</span
      >{/if}
    {#if body}
      <div class="widget-row__body" transition:grow>{@render body()}</div>
    {/if}
  </div>
  {#if after}
    <div class="widget-row__after" transition:grow>{@render after()}</div>
  {/if}
</li>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-row {
    position: relative;
    min-width: 0;
  }

  .widget-row__card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border-radius: var(--radius-md);
    @include surface(var(--c-widget-card), $quiet: 45%);
    background: var(--c-widget-card);

    &:hover,
    &.is-hot {
      box-shadow: inset 0 0 0 1px var(--c-widget-line-hover);
    }

    &.is-open {
      box-shadow: inset 0 0 0 2px var(--c-widget-accent);
    }

    &.is-blocked {
      opacity: var(--o-disabled);
      cursor: not-allowed;

      :global(*) {
        cursor: not-allowed;
      }
    }
  }

  .widget-row__body,
  .widget-row__after {
    display: flow-root;
    min-width: 0;
  }

  .widget-row__head {
    @include row(var(--space-1));
    position: relative;
    flex: none;
    min-height: var(--size-row);
  }

  .widget-row__open {
    display: grid;
    flex: 1;
    align-self: stretch;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    line-height: var(--lh-20);
    text-align: left;
    align-content: center;
    cursor: pointer;

    span {
      @include ellipsis;
    }

    &:focus-visible {
      @include focus-ring;
    }

    .is-off & {
      color: var(--c-text-faint);
    }
  }

  .widget-row__grip {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    margin-left: var(--space-1);
    color: var(--c-text-faint);
    font-size: var(--fs-sm);
    cursor: grab;
    touch-action: none;

    &:hover {
      color: var(--c-text);
    }

    .is-lifted & {
      cursor: grabbing;
    }
  }

  .widget-row__disclosure {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 16px;
  }

  .widget-row__toggle {
    display: grid;
    place-items: center;
    width: 16px;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-text-faint);
    font-size: var(--fs-xs);
    cursor: pointer;

    &:hover {
      color: var(--c-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .widget-row__caret {
    transition: rotate var(--dur-fast);

    &.is-open {
      rotate: 90deg;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  .widget-row__anim {
    flex: none;
    @include muted;
    letter-spacing: 0;
    text-transform: none;
  }

  .widget-row__card {
    @include row-actions('.widget-row__play > :global(.button)');
  }

  .widget-row__play {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--size-control);
    height: var(--size-control);
    margin-right: var(--space-2);
  }

  .widget-row.is-lifted {
    z-index: 2;
  }

  .widget-row__card.is-lifted {
    box-shadow:
      inset 0 0 0 1px var(--c-widget-line-hover),
      0 12px 28px -12px var(--c-scrim);
  }

  .widget-row {
    @include drop-line(var(--space-2));
  }

  .widget-row__note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    // 30px: lines the note up with the row name, as in the approved mockup
    // stylelint-disable-next-line local/grid-4px
    margin: calc(-1 * var(--space-1)) var(--space-2) calc(var(--space-2) - 1px) 30px;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
    line-height: var(--lh-18);
  }

  .widget-row__name {
    color: var(--c-widget-accent);

    .is-off & {
      color: var(--c-text-faint);
    }
  }
</style>
