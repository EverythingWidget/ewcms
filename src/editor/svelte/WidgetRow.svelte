<script>
  import Button from './Button.svelte';
  import { nameOf } from './content-groups.js';
  import { grow } from '../lib/grow.js';
  import { widgetType } from '../../widgets/index.js';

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
  } = $props();

  const label = $derived(widgetType(widget?.type)?.label || `Unknown type "${widget?.type}"`);
  const name = $derived(nameOf(widget));
  const on = $derived(widget?.config?.enabled !== false);
</script>

<li
  class={['witem', lifted && 'is-lifted', drop]}
  style:translate={lifted ? `0 ${dy}px` : null}
  data-row
  onpointerenter={() => onhover?.(true)}
  onpointerleave={() => onhover?.(false)}
>
  <div
    class={[
      'brow',
      !on && 'is-off',
      open && 'is-open',
      blocked && 'is-blocked',
      hot && 'is-hot',
      lifted && 'is-lifted',
    ]}
    data-widget-row={widget?.id}
  >
    <div class="brow__head">
      <span class="brow__grip" title="Drag to reorder" aria-hidden="true" onpointerdown={ongrab}
        ><i class="fa-solid fa-grip-vertical"></i></span
      >
      {#if motion?.elements}
        <span class="brow__disclosure">
          <button
            type="button"
            class="brow__toggle"
            aria-expanded={motion.expanded}
            aria-label="Animated elements of {label}"
            title={motion.expanded ? 'Hide its animated elements' : 'Show its animated elements'}
            onclick={motion.ontoggle}
            ><i
              class={['fa-solid fa-chevron-right brow__caret', motion.expanded && 'is-open']}
              aria-hidden="true"
            ></i></button
          >
        </span>
      {/if}
      <button
        type="button"
        class="brow__open"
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
        {#if name}<span class="brow__name">{name}</span>{/if}
      </button>
      {#if motion}
        <span class="brow__anim">{motion.animation || 'none'}</span>
        <span class="brow__play">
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
    {#if body}
      <div class="brow__body" transition:grow>{@render body()}</div>
    {/if}
  </div>
  {#if after}
    <div class="brow__after" transition:grow>{@render after()}</div>
  {/if}
</li>

<style lang="scss">
  @use '../styles/mixins' as *;

  .witem {
    position: relative;
    min-width: 0;
  }

  .brow {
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

  .brow__body,
  .brow__after {
    display: flow-root;
    min-width: 0;
  }

  .brow__head {
    @include row(var(--space-1));
    position: relative;
    flex: none;
    min-height: 48px;
  }

  .brow__open {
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
    line-height: 20px;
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

  .brow__grip {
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

  .brow__disclosure {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 16px;
  }

  .brow__toggle {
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

  .brow__caret {
    transition: rotate var(--dur-fast);

    &.is-open {
      rotate: 90deg;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  .brow__anim {
    flex: none;
    @include muted;
    letter-spacing: 0;
    text-transform: none;
  }

  .brow {
    @include row-actions('.brow__play > :global(.btn)');
  }

  .brow__play {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    margin-right: var(--space-2);
  }

  .witem.is-lifted {
    z-index: 2;
  }

  .brow.is-lifted {
    box-shadow:
      inset 0 0 0 1px var(--c-widget-line-hover),
      0 12px 28px -12px var(--c-scrim);
  }

  .witem.is-drop-before::before,
  .witem.is-drop-after::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    border-top: 2px solid var(--c-accent);
  }

  .witem.is-drop-before::before {
    top: calc(var(--gap-rows) / -2);
  }

  .witem.is-drop-after::after {
    bottom: calc(var(--gap-rows) / -2);
  }

  .brow__name {
    color: var(--c-widget-accent);

    .is-off & {
      color: var(--c-text-faint);
    }
  }
</style>
