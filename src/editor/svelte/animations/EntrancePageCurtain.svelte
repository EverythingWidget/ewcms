<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { setCurtainMode } from './entrance-curtain.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { CURTAIN_MODES, curtainMode } from '../../../client/anim/curtain.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Hint from '../controls/Hint.svelte';

  let { live, onsettings } = $props();

  const LABELS = { global: 'Site default', off: 'Off' };
  const route = $derived(live.routeOf(ui.path));
  const page = $derived(route ? splitEdit(route.transitionEdit) : null);
  const text = $derived(route ? splitEdit(route.curtainEdit) : null);
  const stored = $derived.by(() => {
    return text ? live.get(text.file, text.ptr) : undefined;
  });
  const textChanged = $derived(!!text && live.changed(text.file, text.ptr));
  const title = $derived(
    String(route?.title || '')
      .split('|')[0]
      .trim(),
  );
  const textLabel = $derived(route?.template ? 'Curtain text (this item)' : 'Curtain text');
  const setText = (v) =>
    live.store.set(text.file, text.ptr, v, {
      source: 'panel',
      key: `curtain-text:${route.curtainEdit}`,
    });

  const mode = $derived.by(() => {
    return page ? curtainMode(live.get(page.file, page.ptr)) : 'global';
  });
</script>

{#if page}
  <h3 class="grp__title">Curtain</h3>
  <div class="fields">
    <Field
      label={route.template ? 'On every item page' : 'On this page'}
      unsaved={live.changed(page.file, page.ptr)}
    >
      {#snippet tip()}<b>Curtain</b>: a panel that covers the screen while a visitor goes from one
        page to the next. <b>Site default</b> uses the site’s curtain (Animations > Page entrance),
        <b>Off</b> skips it on this page: a page fade instead.{/snippet}
      <SegmentedControl
        label="Curtain on this page"
        options={CURTAIN_MODES.map((m) => ({ value: m, text: LABELS[m] }))}
        value={mode}
        onchange={(m) => setCurtainMode(live.store, page, m)}
      />
    </Field>
    <Hint flush class="entrance-page-curtain__note">
      {#if mode === 'off'}
        No curtain when you navigate here: a page fade.
      {:else}
        The site’s curtain; its timing is one setting for every page.
      {/if}
      <Button variant="link" onclick={onsettings}>Page entrance settings</Button>
    </Hint>
    {#if stored === ''}
      <Field label={textLabel} unsaved={textChanged}>
        <div class="entrance-page-curtain__row">
          <span class="entrance-page-curtain__none">No label</span>
          <Button icon="rotate-left" onclick={() => setText(undefined)}>
            Use the title
          </Button>
        </div>
      </Field>
    {:else}
      <div class="entrance-page-curtain__field">
        <Field
          edit={route.curtainEdit}
          label={textLabel}
          placeholder={title}
          value={stored}
          unsaved={textChanged}
          onvalue={(v) => setText(v === '' ? undefined : v)}
        />
        <Button
          variant="ghost"
          icon="xmark"
          aria-label="Clear the curtain text"
          title="Clear the curtain text: the curtain shows no text"
          onclick={() => setText('')}
        />
      </div>
    {/if}
  </div>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .entrance-page-curtain__field {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--space-2);
  }

  .entrance-page-curtain__row {
    @include row;
    justify-content: space-between;
    height: var(--size-control);
  }

  .entrance-page-curtain__none {
    color: var(--c-text-quiet);
  }

  :global(.entrance-page-curtain__note) {
    min-height: var(--size-control);
  }
</style>
