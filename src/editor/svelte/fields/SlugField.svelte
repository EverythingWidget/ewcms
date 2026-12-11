<script>
  import Input from '../controls/Input.svelte';
  // A page's slug, typed whole ("people/anna", "people/[person]"), and, for a slug with a
  // [param], the source its items come from: the one pair Add page and page settings share.
  import Field from './Field.svelte';
  import Hint from '../controls/Hint.svelte';
  import { grow } from '../../lib/grow.js';
  import { isTemplate, sourceIds } from '../../../render/files.js';
  import { editorName } from '../../lib/editor-name.js';

  let {
    files,
    value,
    onvalue,
    source = '',
    onsource,
    error = '',
    note = '',
    disabled = false,
    children,
  } = $props();

  const uid = $props.id();
  const sources = $derived(sourceIds(files));
  const param = $derived(isTemplate(value));
</script>

<Field label="Slug" labelFor="{uid}-slug">
  {#snippet tip()}The page’s URL, after the site’s domain: <b>about</b>, <b>people/anna</b>. A part
    in brackets is a param: <b>people/[person]</b> opens this page for every item of its source (/people/anna/,
    /people/bob/). Moving the page in the menu never changes it.{/snippet}
  <div class="slug-field__row">
    <span class="slug-field__base" aria-hidden="true">/</span>
    <Input
      id="{uid}-slug"
      invalid={!!error}
      spellcheck="false"
      autocomplete="off"
      placeholder="my-page"
      {value}
      {disabled}
      oninput={(e) => onvalue(e.currentTarget.value)}
    />
    {@render children?.()}
  </div>
  {#if error || note}
    <div class="slug-field__note-wrap" transition:grow>
      <Hint flush class={['slug-field__note', error && 'is-error']}>{error || note}</Hint>
    </div>
  {/if}
</Field>
{#if param}
  <Field
    label="Source"
    type="select"
    options={sources.map((s) => ({ value: s, label: editorName(s) }))}
    value={source}
    onvalue={onsource}
    help={sources.length ? 'The list its [param] is looked up in' : 'Add a list in Sources first'}
  />
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .slug-field__row {
    @include row(var(--space-1));
    min-height: var(--size-control);

    :global(.field__input) {
      flex: 1;
      min-width: 0;
      height: var(--size-control);
      box-sizing: border-box;
    }
  }

  .slug-field__base {
    @include muted;
    flex: none;
    font-size: var(--fs-base);
  }

  .slug-field__note-wrap {
    display: flow-root;
  }

  :global(.slug-field__note) {
    @include ellipsis;
  }

  :global(.slug-field__note.is-error) {
    color: var(--c-danger);
  }
</style>
