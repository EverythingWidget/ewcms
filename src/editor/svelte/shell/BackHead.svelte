<script>
  import Button from '../controls/Button.svelte';

  let { backLabel, backTitle = undefined, onback, title, uses = '', children, trailing } = $props();
</script>

<div class="back-head">
  {#if onback}
    <Button icon="arrow-left" aria-label={backLabel} title={backTitle} onclick={onback} />
  {/if}
  <div class="back-head__main">
    {#if uses}
      <div class="back-head__row">
        <h2 class="back-head__title">{title}</h2>
        <span class="back-head__uses">{uses}</span>
      </div>
    {:else}
      <h2 class="back-head__title">{title}</h2>
    {/if}
    {@render children?.()}
  </div>
  {@render trailing?.()}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .back-head {
    @include row(var(--space-2));
    align-items: center;
    min-width: 0;
    min-height: var(--size-control);
  }

  .back-head__main {
    display: grid;
    flex: 1;
    min-width: 0;
    font-size: var(--fs-base);
    line-height: var(--lh-20);
  }

  .back-head__row {
    @include row(var(--space-2));
    min-width: 0;
    height: 20px;

    .back-head__title {
      flex: 1;
      min-width: 0;
    }
  }

  .back-head__uses {
    flex: none;
    color: var(--c-text-quiet);
    font-size: var(--fs-base);
    line-height: var(--lh-20);
    white-space: nowrap;
  }

  .back-head__title {
    @include ellipsis;
    margin: 0;
    color: var(--c-text-strong);
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
    line-height: var(--lh-20);
  }
</style>
