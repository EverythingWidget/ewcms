<script>
  import TemplateActions from './TemplateActions.svelte';

  let { live, context = {}, half = false } = $props();

  const note = $derived(context.note ?? '');
</script>

<div class={['template-action', half && 'is-half']} data-template-picker>
  <TemplateActions
    {live}
    file={context.file}
    templateId={context.templateId}
    setTemplate={context.setTemplate}
    source={context.source || ''}
    withFile={context.withFile || 'page'}
    {note}
    onnote={(v) => context.setNote?.(v)}
    part="duplicate"
  />
</div>
