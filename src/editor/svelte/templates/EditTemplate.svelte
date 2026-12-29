<script>
  import TemplateActions from './TemplateActions.svelte';

  let { live, context = {}, half = false } = $props();
</script>

<div class:is-half={half}>
  <TemplateActions
    {live}
    file={context.file}
    templateId={context.templateId}
    setTemplate={context.setTemplate}
    source={context.source || ''}
    withFile={context.withFile || 'page'}
    part="edit"
  />
</div>
