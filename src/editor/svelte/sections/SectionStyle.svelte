<script>
  import Field from '../fields/Field.svelte';
  import RoleColorsPicker from '../fields/RoleColorsPicker.svelte';
  import { setSectionBackground } from '../../overlay/layout-ops.js';
  import { SIZE_OPTIONS, SHADE_RANGE, TILE_RANGE, backgroundFields } from '../../lib/section-style.js';
  import { PLACES } from '../../../render/layout/place.js';
  import { siteRoleColorsOf } from '../../../render/theme/colors.js';
  import { THEME } from '../../../render/content/files.js';

  let { live, file, at, sections } = $props();

  const bg = $derived(backgroundFields(sections[at]));
  const site = $derived(siteRoleColorsOf(live.current(THEME)));
  const ptr = (key) => `/sections/${at}/background${key ? `/${key}` : ''}`;
  const changed = (key) => live.changed(file, ptr(key));
  const set = (patch, key) =>
    setSectionBackground(
      live.store,
      file,
      at,
      patch,
      key && `section:${file}#${at}/background/${key}`,
    );
</script>

<div class="fields">
  <RoleColorsPicker
    {live}
    {file}
    ptr="/sections/{at}/roleColorsName"
    fallback={site}
    follow="site"
    label="Role colors"
    hint="Text, buttons and the background color of this section"
  />

  <Field
    edit="{file}#{ptr('image')}"
    label="Background image"
    type="image"
    value={bg.image}
    hint={bg.image ? '' : "Without one, the role colors' Background shows"}
    unsaved={changed('image')}
    onvalue={(image) => set({ image: image || undefined })}
  >
    {#snippet tip()}<b>Background image</b>: an image behind the section, under its widgets. Without
      one, the role colors' Background shows.{/snippet}
  </Field>

  {#if bg.showFields}
    <Field
      edit="{file}#{ptr('size')}"
      label="Size"
      type="seg"
      options={SIZE_OPTIONS}
      value={bg.size}
      unsaved={changed('size')}
      onvalue={(size) => set({ size })}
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
        {#snippet tip()}<b>Tile</b>: each copy’s width, a share of the section’s. 25% is four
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
      {#snippet tip()}<b>Shade</b>: the role colors' Background over the image, so the section’s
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
      {#snippet tip()}<b>Place</b>: {bg.size === 'repeat'
          ? 'where the tiles start from'
          : bg.size === 'contain'
            ? 'where the image sits in the section'
            : 'which part of the image stays in view when it is cropped'}.{/snippet}
    </Field>
  {/if}
</div>

