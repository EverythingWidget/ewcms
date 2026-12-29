<script>
  import Button from '../controls/Button.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { isTypeSpecimen } from '../../../render/layout/type-specimen.js';

  let { context = {} } = $props();

  const specimen = $derived(isTypeSpecimen(ui.path));
</script>

<div class="typography-preview">
  <Button
    label={specimen ? 'Close preview' : 'Preview'}
    title={specimen ? 'Back to the page you were on' : 'Every text style on a page of its own'}
    aria-pressed={specimen}
    onclick={() => context.actions?.showSpecimen?.(!specimen)}
  />
</div>

<style lang="scss">
  .typography-preview :global(.button) {
    width: 100%;
  }
</style>
