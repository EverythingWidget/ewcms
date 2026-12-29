<script>
  import Button from '../controls/Button.svelte';
  import { writeFormField } from '../../forms/write/index.js';

  let { live, context = {} } = $props();
</script>

<Button
  icon="rotate-left"
  onclick={() =>
    writeFormField(
      live,
      {
        file: context.text?.file,
        ptr: context.text?.ptr,
        edit: context.curtainEdit,
        write: 'page-curtain-text',
      },
      undefined,
    )}
>
  Use the title
</Button>
