<script>
  import Form from '../fields/Form.svelte';
  import { pageStyleFormSchema } from '../../forms/panels.js';
  import { PALETTE_SIZE } from '../../../render/theme/colors.js';
  import { THEME } from '../../../render/content/files.js';
  import { pagePaletteShown, paletteShown } from '../../lib/role-colors.js';

  let { live, file } = $props();

  const page = () => live.get(file, '') || {};
  const slots = $derived(pagePaletteShown(live.get(THEME, '') || {}, page()));
  const site = $derived(paletteShown(live.get(THEME, '') || {}));
  const SLOTS = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1);
</script>

<div class="page-style-panel__element">
  <Form schema={pageStyleFormSchema(file)} {live} transient context={{ slots, site, SLOTS }} />
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-style-panel__element {
    @include stack(var(--space-3));
  }
</style>
