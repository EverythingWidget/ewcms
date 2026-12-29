<script>
  import Field from '../fields/Field.svelte';
  import Select from '../controls/Select.svelte';
  import ListItem from '../controls/ListItem.svelte';
  import Button from '../controls/Button.svelte';
  import { LANGUAGES } from '../../lib/languages.js';
  import { SITE } from '../../../render/content/files.js';

  let { live, f, context = {} } = $props();

  const languages = $derived(live.get(f.file, f.ptr));
  const defaultLang = $derived(String(live.get(SITE, '/lang') || 'en'));
  const extraLanguages = $derived(
    (Array.isArray(languages) ? languages : []).filter((code) => code && code !== defaultLang),
  );
  const addable = $derived(
    LANGUAGES.filter(([code]) => code !== defaultLang && !extraLanguages.includes(code)).map(
      ([value, label]) => ({ value, label, hint: value }),
    ),
  );
  let adding = $state('');
  async function addLanguage() {
    const code = adding || addable[0]?.value;
    if (!code) return;
    await context.languagesOp?.({ op: 'add', lang: code });
    adding = '';
  }
  async function removeLanguage(code) {
    await context.languagesOp?.({ op: 'remove', lang: code });
  }
</script>

<Field label="Languages" unsaved={live.changed(f.file, f.ptr)}>
  {#each extraLanguages as code (code)}
    <ListItem
      tone="dialog"
      name={LANGUAGES.find(([l]) => l === code)?.[1] ?? code}
      meta={code}
      onremove={() => removeLanguage(code)}
      removeLabel="Remove {code}"
    />
  {/each}
  {#if addable.length}
    <Select
      value={adding || addable[0].value}
      options={addable}
      onchange={(value) => (adding = value)}
    />
    <Button onclick={addLanguage}>Add language</Button>
  {/if}
</Field>
