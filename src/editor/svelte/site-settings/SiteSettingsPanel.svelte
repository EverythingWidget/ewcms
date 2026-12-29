<script>
  import Form from '../fields/Form.svelte';
  import { argsOf, openSiteSettings } from '../dialogs/dialogs.svelte.js';
  import { siteSettingsFormSchema } from '../../forms/panels.js';

  let { live, actions } = $props();

  const tab = $derived(argsOf('siteSettings')?.tab || undefined);

  const schema = $derived(
    siteSettingsFormSchema(live, { help: { name: nameTip, title: titleTip } }),
  );
</script>

{#snippet nameTip()}<b>Site name</b>: your site’s name, for the header’s logo text, social cards and
  search engines. It also fills <b>{'{site}'}</b> in the other pages’ titles, and is Home’s title
  while <b>Home page title</b> (SEO) is empty.{/snippet}
{#snippet titleTip()}<b>Home page title</b>: the browser tab and search result of your Home page,
  used as written. (empty: the <b>Site name</b>) Home’s own Title (its page settings) wins over
  both.{/snippet}

<Form
  {schema}
  {live}
  name="siteSettings"
  size="l"
  {tab}
  ontab={openSiteSettings}
  transient
  context={{ languagesOp: actions?.languagesOp }}
/>
