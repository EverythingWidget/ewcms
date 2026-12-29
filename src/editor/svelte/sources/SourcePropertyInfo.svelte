<script>
  import Hint from '../controls/Hint.svelte';

  let { context = {} } = $props();
</script>

{#if !context.prop}
  <Hint>No properties yet. Add one on the left.</Hint>
{:else}
  <header class="source-property-info__head">
    <h4 class="source-property-info__title">{context.prop.label || context.prop.key}</h4>
  </header>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .source-property-info__head {
    @include row(var(--space-3));
    min-height: var(--size-control);

    .source-property-info__title {
      flex: 1;
      min-width: 0;
      @include heading-caps;
    }
  }

  .source-property-info__title {
    margin: 0;
    @include heading-caps;
    color: var(--c-text);
  }
</style>
