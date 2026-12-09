<script>
  import ResetArrow from './ResetArrow.svelte';
  import AnimEditor from './AnimEditor.svelte';
  import { ui, openElement, hoverElement } from './ui.svelte.js';
  import { animationOf, elementOf, keepFor, layerPtr } from './motion.js';

  let {
    live,
    bridge,
    cfg,
    items,
    gsap,
    file,
    sections,
    elements,
    base = '',
    nested = false,
    onlibrary,
  } = $props();

  function resetElement(id) {
    live.store.remove(file, layerPtr(null, { id }, 'element', base), {
      keep: keepFor('element'),
      source: 'motion-structure',
    });
  }

  function open(el) {
    if (ui.anim?.el !== el) bridge.reveal(el);
    openElement(el);
  }
</script>

<ol class={['elist', nested && 'elist--nested']}>
  {#each elements as { el, id } (el)}
    <li>
      <div class="elist__row">
        <button
          type="button"
          class={[
            'elist__item',
            base && 'has-reset',
            base && live.changed(file, layerPtr(null, { id }, 'element', base)) && 'is-unsaved',
          ]}
          aria-expanded={ui.anim?.el === el}
          onclick={() => open(el)}
          onpointerenter={() => hoverElement(el)}
          onpointerleave={() => hoverElement(null)}
        >
          <span class="elist__id">{id}</span>
          <span class="elist__anim">{animationOf(cfg, { id, el }) || '?'}</span>
        </button>
        {#if base && elementOf(el, id)}
          <ResetArrow
            title={'Has its own values in this widget: use the animation of all "' + id + '"'}
            label="{id}: drop its own values in this widget"
            onclick={() => resetElement(id)}
          />
        {/if}
      </div>
      {#if ui.anim && ui.anim.el === el}
        {#key ui.anim}
          <div class="elist__editor">
            <AnimEditor {live} {bridge} {cfg} {items} {gsap} {file} {sections} {onlibrary} />
          </div>
        {/key}
      {/if}
    </li>
  {/each}
</ol>

<style lang="scss">
  @use '../styles/mixins' as *;

  .elist {
    @include stack(var(--space-1));
    grid-template-columns: minmax(0, 1fr);
    margin: 0;
    padding: 0;
    list-style: none;

    > li {
      min-width: 0;
    }
  }

  .elist--nested {
    margin: var(--space-1) 0 0 40px;
  }

  .elist__row {
    position: relative;
  }

  .elist__item {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--c-fill-hover);
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: inherit;
    font: inherit;
    font-size: var(--fs-sm);
    line-height: 16px;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--c-fill-active);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.has-reset {
      padding-right: calc(var(--space-3) + 16px + var(--space-2));
    }

    .elist__id::after {
      @include unsaved-dot;
      content: '';
      display: inline-block;
      margin: 0 0 1px var(--space-2);
      vertical-align: middle;
      visibility: hidden;
    }

    &.is-unsaved .elist__id::after {
      visibility: visible;
    }
  }

  .elist__id {
    min-width: 0;
    @include ellipsis;
  }

  .elist__anim {
    flex: none;
    @include muted;
  }

  .elist__row > :global(.reset-arrow) {
    position: absolute;
    top: calc(50% - 8px);
    right: var(--space-3);
    margin-left: 0;
  }

  .elist__editor {
    min-width: 0;
    padding: var(--space-3) 0 var(--space-2);

    .elist--nested & {
      margin-left: -40px;
    }
  }
</style>
