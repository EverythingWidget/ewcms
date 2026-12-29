<script>
  import Form from './Form.svelte';
  import CustomCode from '../site-settings/CustomCode.svelte';
  import RedirectSettings from '../site-settings/RedirectSettings.svelte';
  import WidgetSource from '../widgets/WidgetSource.svelte';
  import ListLead from '../widgets/ListLead.svelte';
  import { FORM_CATALOG } from '../../forms/catalog.js';
  import { normalizeFormSchema } from '../../forms/schema.js';

  let { f, live, context = {}, sourceIds = [], onsource = undefined, g = {} } = $props();

  const schema = $derived.by(() => {
    const raw = FORM_CATALOG[f.form];
    if (!raw) return null;
    const next = normalizeFormSchema(raw);
    const file = f.file || '';
    const ptr = f.ptr || f.pointer || '';
    return {
      ...next,
      save: file ? file + (ptr && ptr !== '/' ? '#' + ptr : '') : next.save,
    };
  });
</script>

{#if f.form === 'custom-code'}
  <CustomCode
    {live}
    hint="Runs on the published site, not in the editor preview. Once per visit, not when the visitor opens another page."
  />
{:else if f.form === 'redirects'}
  <RedirectSettings {live} />
{:else if f.form === 'widget-source'}
  <WidgetSource
    g={context.g || g}
    {live}
    base={context.base || (f.ptr || '').replace(/\/source$/, '')}
    list={!!context.list}
    shown={context.shownItems || context.shown}
    {sourceIds}
    {onsource}
    tip={context.sourceTip}
  />
{:else if f.form === 'list-lead'}
  <ListLead
    g={context.g || g}
    {live}
    base={context.base || ''}
    list={!!context.list}
    shown={context.shownItems || context.shown}
    {sourceIds}
    {onsource}
  />
{:else if schema}
  <Form {schema} {live} {sourceIds} {onsource} {context} transient />
{/if}
