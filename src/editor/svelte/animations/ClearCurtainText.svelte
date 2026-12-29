<script>
  import Button from '../controls/Button.svelte';
  import { writeFormField } from '../../forms/write/index.js';

  let { live, context = {} } = $props();
</script>

<Button
  variant="ghost"
  icon="xmark"
  aria-label="Clear the curtain text"
  title="Clear the curtain text: the curtain shows no text"
  onclick={() =>
    writeFormField(
      live,
      {
        file: context.text?.file,
        ptr: context.text?.ptr,
        edit: context.curtainEdit,
        write: 'page-curtain-text',
      },
      '',
    )}
/>
