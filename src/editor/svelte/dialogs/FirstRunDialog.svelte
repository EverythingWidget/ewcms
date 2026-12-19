<script>
  import Input from '../controls/Input.svelte';
  import Dialog from './Dialog.svelte';
  import { closeDialog } from './dialogs.svelte.js';
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import Select from '../controls/Select.svelte';
  import { SITE, siteFileOf } from '../../../render/content/files.js';
  import { languageOptions, langHint } from '../../lib/languages.js';
  import Hint from '../controls/Hint.svelte';

  let { live, actions } = $props();

  const uid = $props.id();
  let name = $state('');
  let lang = $state('en');
  let busy = $state(false);
  const hint = $derived(langHint(lang));

  function onopen() {
    lang = live.get(SITE, '/lang') || 'en';
  }

  async function start(e) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    const set = (key, value) => live.store.set(siteFileOf(key), `/${key}`, value, { source: 'panel' });
    set('name', name.trim());
    set('lang', lang);
    busy = true;
    const saved = await actions.save();
    busy = false;
    if (saved) closeDialog('firstRun');
  }
</script>

<Dialog name="firstRun" size="s" title="Your new site" class="first-run-dialog" {onopen} onsubmit={start}>
  <Hint flush>
    A name and a language to start with. Both can be changed later in Site settings; the brand color lives in the theme.
  </Hint>
  <Field label="Site name" wrap>
    <Input bind:value={name} placeholder="My site" />
  </Field>
  <Field label="Language" labelFor="{uid}-lang">
    <Select id="{uid}-lang" bind:value={lang} options={languageOptions()} />
    <Hint class="first-run-dialog__note">{hint}</Hint>
  </Field>
  {#snippet actions()}
    <Button onclick={() => closeDialog('firstRun')}>Later</Button>
    <Button
      type="submit"
      variant="primary"
      disabled={!name.trim() || busy}
      title={name.trim() ? 'Save the site name and language' : 'Name the site first'}
      >Start</Button
    >
  {/snippet}
</Dialog>

<style lang="scss">
  :global(.first-run-dialog__note) {
    min-height: var(--size-control);
  }
</style>
