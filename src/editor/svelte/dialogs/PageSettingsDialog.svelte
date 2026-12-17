<script>
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import SeoSection from '../content/SeoSection.svelte';
  import { argsOf } from './dialogs.svelte.js';
  import { readFormSchema } from '../../forms/schema.js';
  import pageSettings from '../../forms/page-settings.form.schema.json';
  import templateSettings from '../../forms/template-settings.form.schema.json';
  import { templateIdOf } from '../../../render/files.js';
  import { widgetType } from '../../../widgets/index.js';
  import { itemSection } from '../../../widgets/list/item-grid.js';

  let { live, actions: editor } = $props();

  const PAGE = readFormSchema(pageSettings);
  const TEMPLATE = readFormSchema(templateSettings);
  const bridge = { focusEdit() {} };

  const args = $derived(argsOf('pageSettings') || {});
  const file = $derived(args.file || '');
  const template = $derived(!!templateIdOf(file));
  const name = $derived(
    template ? live.current(file)?.name || templateIdOf(file) : args.title || '',
  );
  const tpl = $derived(template ? live.current(file) || null : null);
  const schema = $derived.by(() => {
    const base = template ? TEMPLATE : PAGE;
    return {
      ...base,
      title: `${base.title} · ${name}`,
      save: file,
      fields: template && tpl ? base.fields : [],
    };
  });
  const widgets = $derived(
    Array.isArray(itemSection(tpl)?.widgets) ? itemSection(tpl).widgets : [],
  );
  const locksClickable = $derived(widgets.some((w) => widgetType(w?.type)?.clearsClickable));
  const set = (ptr, value) => live.store.set(file, ptr, value, { source: 'panel' });
</script>

<Form {schema} {live} {bridge} name="pageSettings" transient>
  {#if template && tpl}
    <Field
      edit={`${file}#/clickable`}
      label="Whole item clickable"
      type="boolean"
      value={!locksClickable && tpl.clickable !== false}
      disabled={locksClickable}
      hint={locksClickable
        ? 'An item that opens can’t also be a link'
        : 'The whole item opens the item’s page.'}
      unsaved={live.changed(file, '/clickable')}
      onvalue={(v) => set('/clickable', v)}
    />
  {:else if file && !template}
    <SeoSection {live} {file} actions={editor} />
  {/if}
</Form>
