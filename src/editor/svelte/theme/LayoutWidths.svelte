<script>
  import { containedOf, containedWidth } from '../../../render/layout/contain.js';
  import { THEME } from '../../../render/content/files.js';

  let { live } = $props();

  const WINDOWS = [1280, 1366, 1440, 1536, 1920];
  const contained = $derived(containedOf(live.get(THEME, '') || {}));
</script>

<ul class="layout-widths" aria-label="Contained width at common window sizes">
  {#each WINDOWS as w (w)}
    <li>
      <span>{w}</span><strong>{Math.round(containedWidth(w, contained))} px</strong>
    </li>
  {/each}
</ul>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .layout-widths {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    @include muted;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
    }

    strong {
      color: var(--c-text);
      font-weight: var(--fw-regular);
    }
  }
</style>
