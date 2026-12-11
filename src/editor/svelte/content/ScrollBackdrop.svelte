<script>
  import { plural } from '../../lib/format.js';
  import Field from '../fields/Field.svelte';
  import ImageList from '../fields/ImageList.svelte';
  import { undoToast } from '../state/toasts.svelte.js';
  import { openMedia } from '../state/media.svelte.js';
  import {
    BACKDROP_DEFAULTS,
    DIRECTIONS,
    SHADE_MAX,
    THROUGH,
    EFFECTS,
  } from '../../../render/backdrop.js';
  import { isObject } from '../../../render/is.js';
  import Switch from '../controls/Switch.svelte';
  import Hint from '../controls/Hint.svelte';

  let { live, file } = $props();

  const b = $derived.by(() => {
    const v = live.get(file, '/backdrop');
    return isObject(v) ? { ...v } : {};
  });
  const images = $derived(Array.isArray(b.images) ? [...b.images] : []);
  const has = $derived(images.some(Boolean));
  const valueOf = (key, list) => (list.includes(b[key]) ? b[key] : BACKDROP_DEFAULTS[key]);
  const LABELS = {
    scroll: 'Scroll',
    fade: 'Fade',
    none: 'Direct',
    black: 'Through black',
    vertical: 'Vertical',
    horizontal: 'Horizontal',
  };
  const options = (list) => list.map((v) => [v, LABELS[v]]);
  const effect = $derived(valueOf('effect', EFFECTS));
  const on = $derived(b.enabled !== false);
  const shade = $derived(
    Math.round((typeof b.shade === 'number' ? b.shade : BACKDROP_DEFAULTS.shade) * 100),
  );
  const items = $derived(
    images.map((_, i) => [
      {
        edit: `${file}#/backdrop/images/${i}`,
        file,
        ptr: `/backdrop/images/${i}`,
        type: 'image',
        label: `Image ${i + 1}`,
      },
    ]),
  );
  const changed = (key) => live.changed(file, `/backdrop/${key}`);

  function set(key, value) {
    const ptr = `/backdrop/${key}`;
    if (value === BACKDROP_DEFAULTS[key]) live.store.remove(file, ptr, { source: 'panel' });
    else live.store.set(file, ptr, value, { source: 'panel', key: `backdrop:${file}${ptr}` });
  }
  const setImages = (list) => live.store.set(file, '/backdrop/images', list, { source: 'panel' });
  function move(from, to) {
    const list = [...images];
    list.splice(to, 0, ...list.splice(from, 1));
    setImages(list);
  }
  function removeAt(i) {
    const list = [...images];
    list.splice(i, 1);
    setImages(list);
    undoToast(live.store, 'Image removed');
  }
  function add() {
    openMedia({ multi: { list: `${file}#/backdrop/images`, item: '', image: '' } });
  }

  const name = $derived(has ? `${plural(images.length, 'image')} · ${LABELS[effect]}` : '');
</script>

{#snippet choice(key, title, options, now)}
  <Field
    edit="{file}#/backdrop/{key}"
    label={title}
    type="seg"
    {options}
    value={now}
    unsaved={changed(key)}
    onvalue={(v) => set(key, v)}
  />
{/snippet}

<h3 class={['pane__head', live.changed(file, '/backdrop') && 'is-unsaved']} id="backdrop">
  Backdrop
  {#if name}<span class="pane__name">{name}</span>{/if}
  <Switch
    label="Show the backdrop"
    title={!has ? 'Add an image first' : on ? 'Shown behind the sections' : 'Hidden'}
    disabled={!has}
    checked={has && on}
    onchange={(v) => set('enabled', v)}
  />
</h3>
<div class={['fields', has && !on && 'scroll-backdrop--off']}>
  {#if !has}
    <Hint flush>
      Images behind the sections, one after another: the first at the top, the last until the end.
      Section backgrounds sit on top.
    </Hint>
  {/if}
  <ImageList
    label="Images"
    {items}
    addLabel="Add image"
    onmove={move}
    onremove={removeAt}
    onadd={add}
  >
    {#snippet row(fields, i, ctl)}
      {@const f = fields[0]}
      <Field
        {...f}
        value={images[i]}
        unsaved={live.changed(file, f.ptr)}
        grab={ctl.grab}
        remove={ctl.remove}
        onvalue={(v) => (v ? live.store.set(file, f.ptr, v, { source: 'panel' }) : removeAt(i))}
      />
    {/snippet}
  </ImageList>
  {#if has}
    <hr class="scroll-backdrop__line" />
    {@render choice('effect', 'Effect', options(EFFECTS), effect)}
    <Field
      label="Shade"
      type="number"
      unit="%"
      min={0}
      max={Math.round(SHADE_MAX * 100)}
      step={5}
      value={shade}
      unsaved={changed('shade')}
      onvalue={(v) => set('shade', Math.round(v) / 100)}
    />
    <div class="scroll-backdrop__slot">
      {#if effect === 'fade'}
        {@render choice('through', 'Fade', options(THROUGH), valueOf('through', THROUGH))}
        <div class="scroll-backdrop__pair">
          <Field
            edit="{file}#/backdrop/parallax"
            label="Parallax"
            type="boolean"
            value={b.parallax === true}
            unsaved={changed('parallax')}
            onvalue={(v) => set('parallax', v)}
          />
          <Field
            edit="{file}#/backdrop/scrub"
            label="Scrub"
            type="boolean"
            value={b.scrub === true}
            unsaved={changed('scrub')}
            onvalue={(v) => set('scrub', v)}
          />
        </div>
      {:else}
        {@render choice(
          'direction',
          'Direction',
          options(DIRECTIONS),
          valueOf('direction', DIRECTIONS),
        )}
        <Hint flush class="scroll-backdrop__note">
          The images scroll by with the page; the last is fully in view at its end.
        </Hint>
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  .scroll-backdrop--off :global(:is(.field__label, .segmented-control__btn)) {
    color: var(--c-text-faint);
  }

  .scroll-backdrop__line {
    margin: 0;
    border: 0;
    border-top: 1px solid transparent;
  }

  .scroll-backdrop__slot {
    display: grid;
    grid-template-rows: auto 40px;
    gap: var(--space-3);
  }

  :global(.scroll-backdrop__note) {
    align-self: center;
  }

  .scroll-backdrop__pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }
</style>
