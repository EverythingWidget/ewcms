<script>
  import Button from './Button.svelte';

  let { backLabel, backTitle = undefined, onback, title, uses = '', children, trailing } = $props();
</script>

<div class="bh">
  <Button icon="arrow-left" aria-label={backLabel} title={backTitle} onclick={onback} />
  <div class="bh__main">
    {#if uses}
      <div class="bh__row">
        <h2 class="bh__title">{title}</h2>
        <span class="bh__uses">{uses}</span>
      </div>
    {:else}
      <h2 class="bh__title">{title}</h2>
    {/if}
    {@render children?.()}
  </div>
  {@render trailing?.()}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .bh {
    @include row(var(--space-2));
    align-items: center;
    min-width: 0;
    min-height: var(--size-control);
  }

  .bh__main {
    display: grid;
    flex: 1;
    min-width: 0;
    font-size: var(--fs-base);
    line-height: 20px;
  }

  .bh__row {
    @include row(var(--space-2));
    min-width: 0;
    height: 20px;

    .bh__title {
      flex: 1;
      min-width: 0;
    }
  }

  .bh__uses {
    flex: none;
    color: var(--c-text-muted);
    font-size: var(--fs-base);
    line-height: 20px;
    white-space: nowrap;
  }

  .bh__title {
    @include ellipsis;
    margin: 0;
    color: var(--c-text-strong);
    font-size: var(--fs-base);
    font-weight: 500;
    line-height: 20px;
  }
</style>
