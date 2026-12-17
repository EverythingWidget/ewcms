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

  /**
   * Page settings (form=pag-<id>) and Template settings (form=tpl-<id>) on the one form (#175,
   * Part 1): the shell, focus and Esc are Form's, from the declared schemas; the bespoke parts
   * (the page's SEO fields and previews, the template's "Whole item clickable") are its children,
   * so Save writes the same JSON as before. The dialog's entry (dialogs.svelte.js) tells it in the
   * URL as form, so the Form is transient: ui.form stays the form under it.
   */
  let { live, actions: editor } = $props();

  const PAGE = readFormSchema(pageSettings);
  const TEMPLATE = readFormSchema(templateSettings);
  // the template's Name has no preview element to point at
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
      help={locksClickable
        ? 'An item that opens can’t also be a link'
        : 'The whole item opens the item’s page.'}
      unsaved={live.changed(file, '/clickable')}
      onvalue={(v) => set('/clickable', v)}
    />
  {:else if file && !template}
    <SeoSection {live} {file} actions={editor} />
  {/if}
</Form>
