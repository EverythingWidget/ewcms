<script>
  import Collapsible from '../controls/Collapsible.svelte';
  import ColorSlot from './ColorSlot.svelte';
  import Hint from '../controls/Hint.svelte';
  import { THEME } from '../../../render/content/files.js';
  import { PALETTE_SIZE, PALETTE_SLOT_NAMES } from '../../../render/theme/colors.js';
  import {
    defaultPaletteOf,
    isCustomSlot,
    pagePaletteEdit,
    pagePaletteShown,
    paletteEdit,
    paletteShown,
  } from '../../lib/role-colors.js';

  let { f, live, context = {} } = $props();

  const SLOTS = $derived(context.SLOTS || Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1));
  const pageOwn = $derived(f.file !== THEME);
  const theme = () => live.get(THEME, '') || {};
  const page = () => live.get(f.file, '') || {};
  const palette = $derived(
    pageOwn ? context.slots || pagePaletteShown(theme(), page()) : paletteShown(theme()),
  );
  const site = $derived(context.site || paletteShown(theme()));
  const defaults = $derived(defaultPaletteOf(theme()));
  const ptr = (i) => `${f.ptr}/${i}`;
  const unsaved = (i) =>
    pageOwn
      ? (live.get(f.file, ptr(i)) ?? null) !== (live.store.getBase(f.file, ptr(i)) ?? null)
      : live.changed(f.file, ptr(i));

  function setSlot(i, hex) {
    if (pageOwn) {
      const v = pagePaletteEdit(page(), i, hex);
      if (v !== null)
        live.store.set(f.file, f.ptr, v, { key: `color:${f.file}#${ptr(i)}`, source: 'panel' });
      return;
    }
    const v = paletteEdit(theme(), i, hex);
    if (v !== null)
      live.store.set(f.file, f.ptr, v, { key: `color:${f.file}#${ptr(i)}`, source: 'panel' });
  }
</script>

{#if pageOwn}
  <Hint flush>
    This page’s 5 colors. They follow the site palette until you set them. A reset arrow marks a
    slot with its own color.
  </Hint>
  <div class="fields">
    {#each SLOTS as slot, i (slot)}
      <ColorSlot
        {live}
        edit="{f.file}#{ptr(i)}"
        name={PALETTE_SLOT_NAMES[i]}
        hex={palette[i].hex}
        follows={!palette[i].own}
        unsaved={unsaved(i)}
        onpick={(hex) => setSlot(i, hex)}
        reset={{
          on: palette[i].own,
          label: `${PALETTE_SLOT_NAMES[i]}: follow the site palette`,
          title: `Follow the site palette (${site[i]})`,
          run: () => setSlot(i, undefined),
        }}
      />
    {/each}
  </div>
{:else}
  <Collapsible key="theme-color:palette" title="Palette" unsaved={live.changed(f.file, f.ptr)}>
    <div class="fields">
      {#each SLOTS as slot, i (slot)}
        <ColorSlot
          {live}
          edit="{f.file}#{ptr(i)}"
          name={PALETTE_SLOT_NAMES[i]}
          hex={palette[i]}
          unsaved={unsaved(i)}
          onpick={(hex) => setSlot(i, hex)}
          reset={{
            on: isCustomSlot(theme(), i),
            label: `${PALETTE_SLOT_NAMES[i]}: use the default`,
            title: `Use the default (${defaults[i]})`,
            run: () => setSlot(i, undefined),
          }}
        />
      {/each}
    </div>
  </Collapsible>
{/if}
