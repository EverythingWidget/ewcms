<!--
  A section's Style tab (SectionPopup.svelte): its role colors (RoleColorsPicker, following the
  site's), its background image (an image Field: the Media window), then, only once an image is
  set: Fit (Cover | Contain | Repeat; Repeat adds Tile, each copy's width), Shade (the role
  Background over the image) and Place (where it sits: the Position popover). One per row; the
  sliders a row each (Field type="slider"). The format: src/render/layout/background.js; the
  writes: ../layout-ops.js setSectionBackground (one undo step per slider drag).
    live, file, at (its index), sections (the page's, a fresh copy after every edit)
-->
<script>
  import Field from './Field.svelte';
  import RoleColorsPicker from './RoleColorsPicker.svelte';
  import { setSectionBackground } from '../layout-ops.js';
  import { FIT_OPTIONS, SHADE_RANGE, TILE_RANGE, backgroundFields } from '../section-style.js';
  import { PLACES } from '../../render/layout/place.js';
  import { siteRoleColorsOf } from '../../render/colors.js';
  import { THEME } from '../../render/files.js';

  let { live, file, at, sections } = $props();

  const bg = $derived(backgroundFields(sections[at]));
  const site = $derived(siteRoleColorsOf(live.current(THEME)));
  const ptr = (key) => `/sections/${at}/background${key ? `/${key}` : ''}`;
  const changed = (key) => live.changed(file, ptr(key));
  const set = (patch, key) =>
    setSectionBackground(live.store, file, at, patch, key && `section:${file}#${at}/background/${key}`);
</script>

<div class="fields">
  <RoleColorsPicker
    {live}
    {file}
    ptr="/sections/{at}/roleColorsName"
    fallback={site}
    follow="site"
    label="Role colors"
    help="Text, buttons and the background color of this section"
  />

  <Field
    edit="{file}#{ptr('image')}"
    label="Background image"
    type="image"
    value={bg.image}
    help={bg.image ? '' : "Without one, the role colors' Background shows"}
    unsaved={changed('image')}
    onvalue={(image) => set({ image: image || undefined })}
  >
    {#snippet tip()}<b>Background image</b>: an image behind the section, under its widgets.
      Without one, the role colors' Background shows.{/snippet}
  </Field>

  {#if bg.showFields}
    <Field
      edit="{file}#{ptr('fit')}"
      label="Fit"
      type="seg"
      options={FIT_OPTIONS}
      value={bg.fit}
      unsaved={changed('fit')}
      onvalue={(fit) => set({ fit })}
    >
      {#snippet tip()}<b>Cover</b> fills the section, cropping the image. <b>Contain</b> shows all
        of it (the role colors' Background fills the rest). <b>Repeat</b> tiles it.{/snippet}
    </Field>

    {#if bg.showTile}
      <Field
        edit="{file}#{ptr('tile')}"
        label="Tile"
        type="slider"
        {...TILE_RANGE}
        value={bg.tile}
        unsaved={changed('tile')}
        onvalue={(tile) => set({ tile }, 'tile')}
      >
        {#snippet tip()}<b>Tile</b>: each copy's width, a share of the section's. 25% is four
          across.{/snippet}
      </Field>
    {/if}

    <Field
      edit="{file}#{ptr('shade')}"
      label="Shade"
      type="slider"
      {...SHADE_RANGE}
      value={bg.shade}
      unsaved={changed('shade')}
      onvalue={(shade) => set({ shade }, 'shade')}
    >
      {#snippet tip()}<b>Shade</b>: the role colors' Background over the image, so the section's
        text stays readable. 0% is the image as it is.{/snippet}
    </Field>

    <Field
      edit="{file}#{ptr('place')}"
      label="Place"
      type="spot"
      options={PLACES}
      value={bg.place}
      unsaved={changed('place')}
      onvalue={(place) => set({ place })}
    >
      {#snippet tip()}<b>Place</b>: {bg.fit === 'repeat'
          ? 'where the tiles start from'
          : bg.fit === 'contain'
            ? 'where the image sits in the section'
            : 'which part of the image stays in view when it is cropped'}.{/snippet}
    </Field>
  {/if}
</div>
