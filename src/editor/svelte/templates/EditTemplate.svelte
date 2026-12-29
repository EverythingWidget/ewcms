<script>
  import TemplateActions from './TemplateActions.svelte';

  import { widgetBase } from '../../lib/widget-at.js';
  import { PRESETS } from '../../../widgets/list/presets.js';

  let { live, f, half = false } = $props();

  const base = $derived(widgetBase(f));
  const templateId = $derived(live.get(f.file, `${base}/config/template`) || PRESETS[0].id);
  const source = $derived(live.get(f.file, `${base}/source`)?.from || '');
  const setTemplate = (id) =>
    live.store.set(f.file, `${base}/config/template`, id, {
      key: `config:${f.file}${base}/config/template`,
      source: 'panel',
      structure: true,
    });
</script>

<div class:is-half={half}>
  <TemplateActions {live} file={f.file} {templateId} {setTemplate} {source} part="edit" />
</div>
