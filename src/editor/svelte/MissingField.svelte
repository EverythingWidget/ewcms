<script>
  import Field from './Field.svelte';

  let { edit, value, options = [], unsaved = false, inherit = false, onvalue } = $props();
</script>

{#if inherit}
  <Field {edit} label="When a value is missing" type="select" {value} {options} {unsaved} {onvalue}>
    {#snippet tip()}<b>When a value is missing</b>: an item has no value for a property this
      widget shows and no default. <b>Hide</b> leaves the widget out of that item when all its
      properties are empty (a button: its link or label). <b>Show empty</b> keeps it, empty.
      <b>Inherit</b>: as the List says.{/snippet}
  </Field>
{:else}
  <Field
    {edit}
    label="Hide when missing"
    type="boolean"
    value={value !== 'show'}
    {unsaved}
    onvalue={(on) => onvalue(on ? 'hide' : 'show')}
  >
    {#snippet tip()}<b>Hide when missing</b>: on the published page, leave this widget out when
      every property it shows from its source is empty and has no default (a button: its link or
      label). Off: it stays, empty. The editor always shows it, dimmed. A List's items follow the
      List unless they set their own.{/snippet}
  </Field>
{/if}
