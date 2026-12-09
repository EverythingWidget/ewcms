<script>
  import BackHead from './BackHead.svelte';
  import { areaOf } from '../areas.js';

  let { id, actions, trailing = undefined } = $props();
</script>

<div class="ah">
  <BackHead
    backLabel="Back to areas"
    backTitle="Back to areas"
    title={areaOf(id)?.label ?? ''}
    onback={() => actions.setPanel('areas')}
    {trailing}
  >
    <span class="ah__to">Back to areas</span>
  </BackHead>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .ah {
    margin-bottom: var(--space-1);
  }

  .ah__to {
    @include ellipsis;
    color: var(--c-text-muted);
  }
</style>
