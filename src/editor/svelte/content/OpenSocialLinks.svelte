<script>
  import Button from '../controls/Button.svelte';
  import { openSiteSettings } from '../dialogs/dialogs.svelte.js';
</script>

<Button variant="ghost" onclick={() => openSiteSettings('social')}>Open Social links</Button>
