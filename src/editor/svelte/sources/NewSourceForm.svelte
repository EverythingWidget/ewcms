<script>
  import Button from '../controls/Button.svelte';
  import Form from '../fields/Form.svelte';
  import { newSourceFormSchema } from '../../forms/panels.js';
  import { createStore } from '../../store.js';
  import { createLive } from '../state/live.svelte.js';

  let { oncreate, oncancel } = $props();

  const FORM = newSourceFormSchema();
  const store = createStore();
  store.load({ 'new-source.json': { name: '' } });
  const live = createLive(store);

  let busy = $state(false);
  const name = $derived(String(live.get('new-source.json', '/name') || ''));
  const clean = $derived(name.trim());

  async function submit(e) {
    e.preventDefault();
    if (!clean || busy) return;
    busy = true;
    try {
      await oncreate(clean);
    } finally {
      busy = false;
    }
  }
  function onkeydown(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    oncancel();
  }
  const focus = (form) => form.querySelector('input')?.focus();
  const keys = (form) => {
    const input = form.querySelector('input');
    input?.addEventListener('keydown', onkeydown);
    return () => input?.removeEventListener('keydown', onkeydown);
  };
</script>

<form class="new-source-form" aria-label="New source" onsubmit={submit} {@attach focus} {@attach keys}>
  <Form schema={FORM} {live} transient slots={{ actions }}>
    {#snippet actions()}
      <div class="new-source-form__actions">
        <Button onclick={oncancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!clean || busy}>Create source</Button>
      </div>
    {/snippet}
  </Form>
</form>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .new-source-form {
    @include stack(var(--space-3));
    padding: var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--c-surface-2);
  }
  .new-source-form__actions {
    @include row(var(--space-2));
    justify-content: flex-end;
  }
</style>
