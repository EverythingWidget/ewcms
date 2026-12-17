<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import Input from '../controls/Input.svelte';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import newSourceForm from '../../forms/new-source.form.schema.json';

  const FORM = readFormSchema(newSourceForm);

  let { oncreate, oncancel } = $props();

  let name = $state('');
  let busy = $state(false);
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
</script>

<Form schema={FORM} live={null} transient>
  <form class="new-source-form" aria-label="New source" onsubmit={submit} {@attach focus}>
    <Field label="Name" help="It starts with a Title and an Image property. Add more after." wrap>
      <Input bind:value={name} placeholder="Treatments" aria-label="Source name" {onkeydown} />
    </Field>
    <div class="new-source-form__actions">
      <Button onclick={oncancel}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={!clean || busy}>Create source</Button>
    </div>
  </form>
</Form>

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
