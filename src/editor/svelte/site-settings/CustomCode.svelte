<script>
  import ListItem from '../controls/ListItem.svelte';
  import Hint from '../controls/Hint.svelte';
  import Form from '../fields/Form.svelte';
  import { customCodeFormSchema } from '../../forms/panels.js';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import { ui, openCustomCode, closeCustomCode } from '../state/ui.svelte.js';
  import {
    SITE_CODE_LOCATIONS,
    CODE_LOCATION_LABELS,
    customCodeMeta,
    codeLocationRecord,
    codeLocationStored,
  } from '../../../render/custom-code.js';
  import { bannerOffWarning } from '../../../render/consent.js';
  import { SITE } from '../../../render/content/files.js';

  let { live, hint = '' } = $props();

  const popup = createPopup();
  const open = $derived(ui.customCode ? ui.customCode.codeLocation : null);
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);
  const offWarning = $derived(bannerOffWarning(live.get(SITE, '')));

  function record(codeLocation) {
    return codeLocationRecord(live.get(SITE, `/customCode/${codeLocation}`));
  }

  let needsDraft = $state(false);

  function openCodeLocation(codeLocation) {
    if (open === codeLocation) {
      closeCustomCode();
      return;
    }
    needsDraft = record(codeLocation).needsConsent;
    openCustomCode(codeLocation);
  }

  function codeLocationId(codeLocation) {
    return `custom-code:${SITE}:${codeLocation}`;
  }

  function card() {
    if (!open) return null;
    const wrap = document.querySelector(
      `[data-custom-code-location="${CSS.escape(codeLocationId(open))}"]`,
    );
    return wrap?.querySelector('.list-item') || wrap;
  }

  const title = $derived(open ? CODE_LOCATION_LABELS[open] : '');
</script>

{#if hint}<Hint>{hint}</Hint>{/if}
{#if offWarning}
  <Hint tone="warn">{offWarning}</Hint>
{/if}
<ul class="custom-code">
  {#each SITE_CODE_LOCATIONS as codeLocation (codeLocation)}
    <li data-custom-code-location={codeLocationId(codeLocation)}>
      <ListItem
        icon="code"
        name={CODE_LOCATION_LABELS[codeLocation]}
        meta={customCodeMeta(live.get(SITE, `/customCode/${codeLocation}`))}
        go
        unsaved={live.changed(SITE, `/customCode/${codeLocation}`)}
        selected={open === codeLocation}
        onclick={() => openCodeLocation(codeLocation)}
      />
    </li>
  {/each}
</ul>

{#if open}
  <SettingsPopup
    tone="section"
    id={codeLocationId(open)}
    {title}
    icon="code"
    iconTitle="Custom code"
    showLocate={false}
    {popup}
    onclose={closeCustomCode}
    {card}
  >
    <Form
      schema={customCodeFormSchema(
        open,
        { html: record(open).html, needsConsent: needsDraft },
        title,
      )}
      {live}
      transient
      context={{
        codeLocation: open,
        html: record(open).html,
        needsConsent: needsDraft,
        codeLocationStored,
      }}
      onsave={() => {
        needsDraft = record(open).needsConsent;
      }}
    />
    {#if needsDraft && bannerOn}
      <Hint flush>
        Google tags in this code load at once with Consent Mode (denied until the visitor accepts).
        Anything else runs only after Accept. Decline, or no choice yet: it does not run.
      </Hint>
    {/if}
  </SettingsPopup>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .custom-code {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .custom-code :global(.list-item) {
    background: var(--c-code-card);
  }

  .custom-code :global(.list-item.is-selected) {
    background: var(--c-list-item-sel);
    box-shadow: none;
  }
</style>
