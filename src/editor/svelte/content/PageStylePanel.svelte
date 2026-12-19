<script>
  import ColorSlot from '../fields/ColorSlot.svelte';
  import Form from '../fields/Form.svelte';
  import { pageStyleFormSchema } from '../../forms/panels.js';
  import { PALETTE_SIZE, PALETTE_SLOT_NAMES } from '../../../render/theme/colors.js';
  import { THEME } from '../../../render/content/files.js';
  import { pagePaletteEdit, pagePaletteShown, paletteShown } from '../../lib/role-colors.js';
  import Hint from '../controls/Hint.svelte';

  let { live, file } = $props();

  const page = () => live.get(file, '') || {};
  const slots = $derived(pagePaletteShown(live.get(THEME, '') || {}, page()));
  const site = $derived(paletteShown(live.get(THEME, '') || {}));
  const SLOTS = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1);

  const ptr = (i) => `/palette/${i}`;
  const unsaved = (i) =>
    (live.get(file, ptr(i)) ?? null) !== (live.store.getBase(file, ptr(i)) ?? null);

  function setSlot(i, hex) {
    const v = pagePaletteEdit(page(), i, hex);
    if (v !== null)
      live.store.set(file, '/palette', v, { key: `color:${file}#/palette/${i}`, source: 'panel' });
  }
</script>

<div class="page-style-panel__element">
  <Hint flush>
    This page’s 5 colors. They follow the site palette until you set them. A reset arrow marks a
    slot with its own color.
  </Hint>
  <Form schema={pageStyleFormSchema(file)} {live} transient slots={{ palette: paletteSlots }} />
</div>

{#snippet paletteSlots()}
  <div class="fields">
    {#each SLOTS as slot, i (slot)}
      <ColorSlot
        {live}
        edit="{file}#/palette/{i}"
        name={PALETTE_SLOT_NAMES[i]}
        hex={slots[i].hex}
        follows={!slots[i].own}
        unsaved={unsaved(i)}
        onpick={(hex) => setSlot(i, hex)}
        reset={{
          on: slots[i].own,
          label: `${PALETTE_SLOT_NAMES[i]}: follow the site palette`,
          title: `Follow the site palette (${site[i]})`,
          run: () => setSlot(i, undefined),
        }}
      />
    {/each}
  </div>
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-style-panel__element {
    @include stack(var(--space-3));
  }

</style>
