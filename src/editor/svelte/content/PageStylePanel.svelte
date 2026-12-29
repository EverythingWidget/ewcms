<script>
  import Form from '../fields/Form.svelte';
  import { pageStyleFormSchema } from '../../forms/panels.js';
  let { live, file } = $props();
</script>

<div class="page-style-panel__element">
  <Form schema={pageStyleFormSchema(file)} {live} transient />
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-style-panel__element {
    @include stack(var(--space-3));
  }
</style>
