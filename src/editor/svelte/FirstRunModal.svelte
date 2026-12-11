<script>
  import Input from './Input.svelte';
  import Modal from './Modal.svelte';
  import { closeModal } from './modals.svelte.js';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import Select from './Select.svelte';
  import { SITE } from '../../render/files.js';
  import { languageOptions, langHint } from '../lib/languages.js';
  import Hint from './Hint.svelte';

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
    const set = (key, value) => live.store.set(SITE, `/${key}`, value, { source: 'panel' });
    set('name', name.trim());
    set('lang', lang);
    busy = true;
    const saved = await actions.save();
    busy = false;
    if (saved) closeModal('firstRun');
  }
</script>

<Modal name="firstRun" size="s" title="Your new site" class="first-run-modal" {onopen} onsubmit={start}>
  <Hint flush>
    A name and a language to start with. Both can be changed later in Site settings; the brand color lives in the theme.
  </Hint>
  <Field label="Site name" wrap>
    <Input bind:value={name} placeholder="My site" />
  </Field>
  <Field label="Language" labelFor="{uid}-lang">
    <Select id="{uid}-lang" bind:value={lang} options={languageOptions()} />
    <Hint class="first-run-modal__note">{hint}</Hint>
  </Field>
  {#snippet actions()}
    <Button onclick={() => closeModal('firstRun')}>Later</Button>
    <Button
      type="submit"
      variant="primary"
      disabled={!name.trim() || busy}
      title={name.trim() ? 'Save the site name and language' : 'Name the site first'}
      >Start</Button
    >
  {/snippet}
</Modal>

<style lang="scss">
  :global(.first-run-modal__note) {
    min-height: var(--size-control);
    margin: var(--space-1) 0 0;
  }
</style>
