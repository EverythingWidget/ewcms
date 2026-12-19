<script>
  import Form from '../fields/Form.svelte';
  import SeoSection from '../content/SeoSection.svelte';
  import PageSlug from '../content/PageSlug.svelte';
  import { argsOf } from './dialogs.svelte.js';
  import { readFormSchema } from '../../forms/schema.js';
  import { pageSettingsFormSchema } from '../../forms/panels.js';
  import templateSettings from '../../forms/template-settings.form.schema.json';
  import { pageIdOf, templateIdOf } from '../../../render/content/files.js';
  import { FIXED } from '../../lib/pages.js';
  import { widgetType } from '../../../widgets/index.js';
  import { itemSection } from '../../../widgets/list/item-grid.js';

  let { live, actions: editor } = $props();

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
    const base = template ? TEMPLATE : pageSettingsFormSchema(file, live);
    return {
      ...base,
      title: `${base.title} · ${name}`,
      save: file,
      fields: template
        ? tpl
          ? base.fields.map((f) =>
              f.pointer === '/clickable'
                ? {
                    ...f,
                    value: !locksClickable && tpl.clickable !== false,
                    disabled: locksClickable,
                    hint: locksClickable
                      ? 'An item that opens can’t also be a link'
                      : 'The whole item opens the item’s page.',
                  }
                : f,
            )
          : []
        : (base.fields || []).map((f) =>
            f.pointer === '/enabled'
              ? {
                  ...f,
                  value: fixed || enabled,
                  disabled: fixed,
                  hint: fixed
                    ? `The ${pageIdOf(file, live.files) === '404' ? '404' : 'home'} page is always enabled`
                    : '',
                }
              : f,
          ),
    };
  });
  const widgets = $derived(
    Array.isArray(itemSection(tpl)?.widgets) ? itemSection(tpl).widgets : [],
  );
  const locksClickable = $derived(widgets.some((w) => widgetType(w?.type)?.clearsClickable));
  const fixed = $derived(FIXED.includes(pageIdOf(file, live.files) || ''));
  const enabled = $derived(live.current(file)?.enabled !== false);
</script>

<Form
  {schema}
  {live}
  {bridge}
  name="pageSettings"
  transient
  slots={file && !template
    ? { slug: pageSlug, previews: seoPreviews, advanced: advancedHead, noindexHint: noindexHint }
    : {}}
/>

{#snippet pageSlug()}
  <PageSlug {live} {file} actions={editor} />
{/snippet}
{#snippet seoPreviews()}
  <SeoSection {live} {file} actions={editor} part="previews" />
{/snippet}
{#snippet advancedHead()}
  <h4 class="page-settings__advanced">Advanced</h4>
{/snippet}
{#snippet noindexHint()}
  <SeoSection {live} {file} actions={editor} part="hint" />
{/snippet}
