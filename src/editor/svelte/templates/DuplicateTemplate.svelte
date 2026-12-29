<script>
  import TemplateActions from './TemplateActions.svelte';
  import {
    setWidgetTemplate,
    templateWithFile,
    widgetTemplateId,
    widgetTemplateSource,
  } from './template-pick.js';

  let { live, f, half = false } = $props();

  const templateId = $derived(widgetTemplateId(live, f));
  const source = $derived(widgetTemplateSource(live, f));
  const setTemplate = (id) => setWidgetTemplate(live, f, id);
  let note = $state('');
  let noteAt = $state('');
  const shownNote = $derived(noteAt === templateId ? note : '');
</script>

<div class={['template-action', half && 'is-half']} data-template-picker>
  <TemplateActions
    {live}
    file={f.file}
    {templateId}
    {setTemplate}
    {source}
    withFile={templateWithFile(f.file)}
    note={shownNote}
    onnote={(v) => {
      note = v;
      noteAt = widgetTemplateId(live, f);
    }}
    part="duplicate"
  />
</div>
