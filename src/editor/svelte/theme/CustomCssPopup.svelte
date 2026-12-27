<script>
  import { onDestroy } from 'svelte';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import CodeEditor from '../controls/CodeEditor.svelte';
  import Hint from '../controls/Hint.svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import { ui, closeCustomCss } from '../state/ui.svelte.js';
  import { CUSTOM_CSS } from '../../../render/content/files.js';

  let { live } = $props();

  const popup = createPopup();
  const HINT = 'theme/custom.css · loaded last, updates preview live';

  function card() {
    const wrap = document.querySelector('[data-popup-source="custom-css"]');
    return wrap?.querySelector('.list-item') || wrap;
  }

  function put(value) {
    live.store.set(CUSTOM_CSS, '', typeof value === 'string' ? value : '', {
      key: `text:${CUSTOM_CSS}`,
      source: 'panel',
    });
  }

  onDestroy(closeCustomCss);
</script>

{#if ui.customCss}
  <SettingsPopup
    tone="section"
    id="custom-css"
    title="Custom CSS"
    icon="code"
    iconTitle="Custom CSS"
    showLocate={false}
    {popup}
    onclose={closeCustomCss}
    {card}
  >
    <CodeEditor
      language="css"
      label="Custom CSS"
      value={live.get(CUSTOM_CSS, '') ?? ''}
      onvalue={put}
    />
    <Hint>{HINT}</Hint>
  </SettingsPopup>
{/if}
