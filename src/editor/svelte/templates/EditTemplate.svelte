<script>
  import TemplateActions from './TemplateActions.svelte';
  import { setWidgetTemplate, widgetTemplateId, widgetTemplateSource } from './template-pick.js';

  let { live, f, half = false } = $props();

  const templateId = $derived(widgetTemplateId(live, f));
  const source = $derived(widgetTemplateSource(live, f));
  const setTemplate = (id) => setWidgetTemplate(live, f, id);
</script>

<div class:is-half={half}>
  <TemplateActions {live} file={f.file} {templateId} {setTemplate} {source} part="edit" />
</div>
