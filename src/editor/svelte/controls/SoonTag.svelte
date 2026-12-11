<script>
  import { COMING_SOON } from '../../areas.js';
</script>

<span class="soon-tag">{COMING_SOON}</span>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .soon-tag {
    flex: none;
    padding-right: var(--space-2);
    @include muted;
    white-space: nowrap;
  }
</style>
