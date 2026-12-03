<!--
  A page's Style tab (ContentPanel.svelte, ui.pageTab 'style'): the page's own palette, its page
  file's "palette" (src/render/colors.js pagePaletteOf: 5 slots, each its own color or null, the
  site's; left out: all the site's). Five full-width cards (ColorSlot.svelte, as an image's): the
  swatch, its name (Background end, Near background, Middle, Near text, Text end), "Site
  color · #hex" while it follows the site or "Custom · #hex" for a page's own (the swatch
  always at full color), a droplet and the reset arrow; the swatch or the droplet opens the
  color picker. A slot of its own has the reset arrow (back to the site's). The preview takes
  it at once (../theme-vars.js applyPagePalette, no reload); the time the picker is open is one
  undo step (ColorPickerPopover holds the store key until it closes).
    live  reactive store; file  the page file
-->
<script>
  import ColorSlot from './ColorSlot.svelte';
  import { PALETTE_SIZE, PALETTE_SLOT_NAMES } from '../../render/colors.js';
  import { THEME } from '../../render/files.js';
  import { pagePaletteEdit, pagePaletteShown, paletteShown } from '../lib/role-colors.js';
  import Hint from './Hint.svelte';

  let { live, file } = $props();

  const page = () => live.get(file, '') || {};
  const slots = $derived(pagePaletteShown(live.get(THEME, '') || {}, page()));
  const site = $derived(paletteShown(live.get(THEME, '') || {}));
  const SLOTS = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1);

  // unsaved: the slot differs from the saved one (null and left out are both the site's)
  const ptr = (i) => `/palette/${i}`;
  const unsaved = (i) =>
    (live.get(file, ptr(i)) ?? null) !== (live.store.getBase(file, ptr(i)) ?? null);

  function setSlot(i, hex) {
    const v = pagePaletteEdit(page(), i, hex);
    if (v !== null)
      live.store.set(file, '/palette', v, { key: `color:${file}#/palette/${i}`, source: 'panel' });
  }
</script>

<div class="element">
  <Hint flush>
    This page's 5 colors. They follow the site palette until you set them. A reset arrow marks a
    slot with its own color.
  </Hint>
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
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .element {
    @include stack(var(--space-3));
  }

</style>
