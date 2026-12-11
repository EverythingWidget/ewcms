<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import MotionField from '../animations/MotionField.svelte';
  import Popover from '../controls/Popover.svelte';
  import Select from '../controls/Select.svelte';
  import { ui } from '../state/ui.svelte.js';
  import {
    GENERIC_TYPES,
    GROUPS,
    TIMING,
    dig,
    formatValue,
    inherited,
    isTiming,
    keepFor,
    propFields,
    widgetModel,
  } from '../animations/motion.js';
  import { compile } from '../../lib/pointer.js';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge, gsap, cfg, file, at, j, el = null, onlibrary } = $props();

  const base = $derived(`/sections/${at}/widgets/${j}`);
  const ptr = $derived(`${base}/motion`);
  const motion = $derived.by(() => {
    const m = live.get(file, ptr);
    return m && typeof m === 'object' ? { ...m } : null;
  });
  const m = $derived(widgetModel(cfg, motion));
  const known = $derived(!!motion?.animation && !!cfg.animations[m.animationName]);
  const options = $derived([
    { value: '', label: 'none', hint: 'no motion' },
    ...Object.entries(cfg.animations)
      .filter(([name, p]) => GENERIC_TYPES.has(p.type) || name === m.animationName)
      .map(([name, p]) => ({ value: name, label: name, hint: p.type })),
  ]);

  function setAnimation(animation) {
    if (!animation) live.store.remove(file, ptr, { keep: 4, source: 'motion-structure' });
    else live.store.set(file, ptr, { ...motion, animation }, { source: 'motion-structure' });
  }

  let propsAt = $state();
  let propsOpen = $state(false);
  const short = (label) => label.replace(/^Distance /, '');
  const props = $derived.by(() => {
    const from = m.animation.from || {};
    const to = m.animation.to || {};
    return propFields('from', { ...from, ...to }).map((def) => {
      const key = def.path[1];
      return [short(def.label), formatValue(def, from[key]), formatValue(def, to[key])];
    });
  });

  const pathsOf = (def) => def.paths || [def.path];
  const each = (def, fn) => (def.paths ? def.paths.map(fn) : fn(def.path));
  const defs = $derived(
    (GROUPS[m.type] || [TIMING])
      .filter((g) => Array.isArray(g))
      .flatMap(([, list]) => list)
      .filter((def) => isTiming(def)),
  );
  const several = $derived.by(() => {
    if (m.type === 'split') return true;
    return live.read(() => {
      if (!el) return false;
      try {
        const sel = m.spec.children;
        return (sel ? el.querySelectorAll(sel) : el.children).length > 1;
      } catch {
        return false;
      }
    });
  });
  const own = (def) => pathsOf(def).some((p) => dig(m.layers.widget, p) !== undefined);
  const GSAP = { duration: 0.5, ease: 'power1.out', delay: 0, stagger: 0 };
  const fallback = (p) => cfg.defaults?.[p.at(-1)] ?? GSAP[p.at(-1)];
  const inheritedOf = (p) => inherited(m, 'widget', p)[0] ?? fallback(p);
  const valueOf = (def) => each(def, (p) => dig(m.layers.widget, p) ?? inheritedOf(p));
  const unsavedOf = (def) => pathsOf(def).some((p) => live.changed(file, ptr + compile(p)));

  const timingOpen = $derived(!!ui.sections['motion:timing']);
  const shown = $derived(
    defs.filter((def) => {
      if (def.when && !def.when(m.spec)) return false;
      if (def.path?.[0] === 'stagger' && !several && !own(def)) return false;
      return timingOpen || own(def);
    }),
  );
  const scrolls = $derived(
    !!el && shown.some((def) => ['start', 'scrub'].includes(def.path?.at(-1))),
  );

  function setValue(path, value) {
    live.store.set(file, ptr + compile(path), value, {
      key: `anim:${ptr}:${path.join('.')}`,
      keep: keepFor('widget'),
      source: 'motion',
    });
  }
  const reset = (def) =>
    live.store.batch(
      () =>
        pathsOf(def).forEach((p) =>
          live.store.remove(file, ptr + compile(p), { keep: keepFor('widget') }),
        ),
      { source: 'motion' },
    );

  const scrolled = () => (el ? Math.round(bridge.scrubProgress(el) * 100) : 0);
  let progress = $state(scrolled());

  $effect(() => () => bridge.settle?.());
</script>

<div class="widget-motion">
  <Field class="mf" label="Animation">
    {#snippet actions()}
      {#if known}
        <Button
          variant="ghost"
          icon="pen-to-square"
          aria-label="Edit {m.animationName} in Animations"
          onclick={() => onlibrary(m.animationName)}
        />
      {/if}
    {/snippet}
    <div class="widget-motion__anim-row">
      <Select
        aria-label="Animation"
        value={motion?.animation ?? ''}
        {options}
        onchange={setAnimation}
      />
      <span class="widget-motion__anim-props" bind:this={propsAt}>
        <Button
          variant="ghost"
          icon="circle-info"
          aria-label="Start and end properties"
          disabled={!known}
          aria-expanded={propsOpen}
          onclick={() => (propsOpen = !propsOpen)}
        />
      </span>
    </div>
  </Field>
  <Popover
    open={propsOpen && known}
    anchor={propsAt}
    width={320}
    label="Start and end properties"
    class="widget-motion__props-pop"
    onclose={() => (propsOpen = false)}
  >
    <span class="widget-motion__props-head">{m.animationName}</span>
    <table class="widget-motion__props">
      <thead>
        <tr>
          <th>Property</th>
          <th>Start</th>
          <th>End</th>
        </tr>
      </thead>
      <tbody>
        {#each props as [label, start, end] (label)}
          <tr>
            <th scope="row">{label}</th>
            <td>{start}</td>
            <td>{end}</td>
          </tr>
        {:else}
          <tr>
            <th scope="row">None</th>
            <td>–</td>
            <td>–</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </Popover>

  {#if motion?.animation && !known}
    <Hint>
      There is no animation “{motion.animation}” in the library: pick another one, or Save will
      refuse it.
    </Hint>
  {:else if known && defs.length}
    <Button
      variant="link"
      class="widget-motion__timing-link"
      aria-expanded={timingOpen}
      onclick={() => (ui.sections['motion:timing'] = !timingOpen)}
    >
      Customize timing
      <i
        class="fa-solid fa-chevron-{timingOpen ? 'down' : 'right'} widget-motion__timing-link-caret"
        aria-hidden="true"
      ></i>
    </Button>
    {#if shown.length}
      <div class="widget-motion__timing">
        {#each shown as def (def.label)}
          {@const mine = own(def)}
          <MotionField
            {def}
            {gsap}
            view={mine ? 'edit' : 'dim'}
            value={valueOf(def)}
            unsaved={unsavedOf(def)}
            onvalue={setValue}
            reset={{
              on: mine,
              title: 'Use the animation’s value',
              label: `${def.label}: use the animation’s value`,
              run: () => reset(def),
            }}
          />
        {/each}
        {#if scrolls}
          <Field
            class="mf"
            label="Scroll"
            type="number"
            unit="%"
            min={0}
            max={100}
            step={0.5}
            value={progress}
            onvalue={(v) => {
              progress = v;
              bridge.scrubTo(el, v / 100);
            }}
          />
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-motion {
    padding: var(--space-1) var(--space-3) var(--space-3);
  }

  .widget-motion__anim-row {
    @include row(var(--space-2));
    min-width: 0;
  }

  .widget-motion__anim-props {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--size-control);
    height: var(--size-control);
  }

  :global(.widget-motion__props-pop) .widget-motion__props-head {
    display: block;
    padding: 0;
    color: var(--c-text-soft);
    @include micro-caps;
    line-height: var(--lh-12);
    white-space: nowrap;
  }

  :global(.widget-motion__props-pop) .widget-motion__props {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-2xs);
    line-height: var(--lh-12);

    th,
    td {
      padding: var(--space-1) 0;
      font-weight: var(--fw-regular);
      text-align: left;
      vertical-align: baseline;
    }

    thead th {
      padding-top: 0;
      color: var(--c-text-soft);
      @include micro-caps;
      border-bottom: 1px solid transparent;
    }

    tbody tr:last-child th,
    tbody tr:last-child td {
      padding-bottom: 0;
    }

    thead th:not(:first-child),
    td {
      text-align: right;
      padding-left: var(--space-2);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    tbody th {
      color: var(--c-text);
      white-space: nowrap;
    }
  }

  :global(.widget-motion__timing-link) {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0 0 var(--space-3);
  }

  .widget-motion__timing-link-caret {
    flex: none;
    // the mock's 2px between the link and its caret (its 8px gap + 2px)
    // stylelint-disable-next-line local/grid-4px
    margin-left: 2px;
    font-size: var(--fs-xs);
  }

  .widget-motion__timing {
    min-width: 0;
  }
</style>
