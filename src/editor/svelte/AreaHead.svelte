<script>
  import BackHead from './BackHead.svelte';
  import { areaOf } from '../areas.js';

  let { id, actions, trailing = undefined } = $props();
</script>

<div class="area-head">
  <BackHead
    backLabel="Back to areas"
    backTitle="Back to areas"
    title={areaOf(id)?.label ?? ''}
    onback={() => actions.setPanel('areas')}
    {trailing}
  >
    <span class="area-head__to">Back to areas</span>
  </BackHead>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .area-head {
    margin-bottom: var(--space-1);
  }

  .area-head__to {
    @include ellipsis;
    color: var(--c-text-muted);
  }
</style>
