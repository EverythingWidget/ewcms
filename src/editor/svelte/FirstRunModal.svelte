<script>
  import Input from './Input.svelte';
  import { closeModal, modal } from './modals.svelte.js';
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

<dialog
  class="modal__box first-run-modal"
  aria-labelledby="{uid}-title"
  {@attach modal('firstRun', { onopen })}
>
  <form onsubmit={start}>
    <h3 class="modal__title first-run-modal__title" id="{uid}-title">Your new site</h3>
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
    <footer class="modal__actions first-run-modal__actions">
      <Button onclick={() => closeModal('firstRun')}>Later</Button>
      <Button
        type="submit"
        variant="primary"
        disabled={!name.trim() || busy}
        title={name.trim() ? 'Save the site name and language' : 'Name the site first'}
        >Start</Button
      >
    </footer>
  </form>
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  dialog.first-run-modal {
    width: min(400px, calc(100vw - 32px));
  }

  .first-run-modal form {
    @include stack(var(--space-3));
  }

  .first-run-modal__title {
    margin: 0;
  }

  .first-run-modal__actions {
    margin-top: 0;
  }

  :global(.first-run-modal__note) {
    min-height: 32px;
    margin: var(--space-1) 0 0;
  }

</style>
