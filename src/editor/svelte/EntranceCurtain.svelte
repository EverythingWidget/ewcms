<!--
  A page entrance curtain: a fixed total duration, the timeline (EntranceCurtainTimeline), one ease
  for every step or per-step eases (Advanced), and every value as a number under Advanced.
  All edits go through entrance-curtain.js. Animations' Page entrance section, under a
  "Curtain" heading: the one curtain every page uses
  (animations.json); a page only turns it off (Pages > a page > Page motion > Page entrance, EntrancePageCurtain.svelte).
-->
<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import EntranceCurtainTimeline from './EntranceCurtainTimeline.svelte';
  import EasePicker from './EasePicker.svelte';
  import { ui } from './ui.svelte.js';
  import { CURTAIN, CURTAIN_ROWS, TOTAL_MAX, curtainEdits } from './entrance-curtain.js';
  import { ANIMATIONS } from '../../render/files.js';
  import Hint from './Hint.svelte';

  // gsap: the preview's, for the ease curves
  let { live, bridge, gsap } = $props();

  const edit = $derived(curtainEdits(live.store, ANIMATIONS, CURTAIN));
  // Re-read after every store change.
  const plan = $derived.by(() => {
    return live.read(() => edit.plan());
  });
  const individual = $derived.by(() => {
    return live.read(() => edit.easeMode()) === 'individual';
  });
  const shared = $derived.by(() => {
    return live.read(() => edit.sharedEase());
  });
  const value = (rel) => live.read(() => edit.shown(rel));
  // "stay" is not stored (it is the gap before textOutStart): never marked changed.
  const changed = (rel) => rel !== '/stay' && live.changed(edit.file, edit.base + rel);

  // Advanced open/closed: kept while switching tabs and across a refresh, like the sections.
  const advanced = $derived(ui.sections['curtain:advanced'] ?? false);
  const advancedId = $props.id();
</script>

<h3 class="grp__title">Curtain</h3>
<Hint>
  The curtain every page uses, unless a page turns it off (a page's Page motion tab: Page entrance).
  Drag the bar ends or type the values. Changes apply to the next page change in the preview.
</Hint>

<div class="entrance__box">
  <Field label="Total duration (s)" unsaved={changed('/total')}>
    <!-- at the end of the first row, like a grid's Source edit button -->
    {#snippet actions()}
      <Button
        size="small"
        icon="rotate-right"
        iconOnly
        label="Replay"
        title="Replay: play the curtain over this page with these values (no navigation)"
        onclick={() => bridge.api?.replayCurtain?.(undefined, edit.get(edit.base) ?? true)}
      />
    {/snippet}
    <Field
      bare
      type="number"
      label="Total duration (s)"
      min={0}
      max={TOTAL_MAX}
      step={0.05}
      value={value('/total')}
      onvalue={(v) => edit.setField('total', v)}
    />
    <Hint class="entrance__note">
      Fixed length of the timeline. The curtain-out bar is pinned to the end. Dragging bars will not
      grow this.
    </Hint>
  </Field>

  <EntranceCurtainTimeline {plan} {edit} />

  <Field label="Ease" bare class={individual && 'is-individual'}>
    <EasePicker
      {gsap}
      value={shared}
      compact
      empty={individual ? 'Individual' : null}
      onpick={edit.setSharedEase}
    />
    <Hint class="entrance__note">
      {individual
        ? 'Per-step eases in Advanced. Pick an ease here to use one for all.'
        : 'One ease for every step. Set a step ease in Advanced to use separate eases.'}
    </Hint>
  </Field>

  <div class="entrance__advanced">
    <button
      type="button"
      class="entrance__toggle"
      aria-expanded={advanced}
      aria-controls="{advancedId}-advanced"
      onclick={() => (ui.sections['curtain:advanced'] = !advanced)}
    >
      <i class="fa-solid fa-chevron-right entrance__caret" aria-hidden="true"></i>
      Advanced
    </button>
    <div class="entrance__advanced-body" id="{advancedId}-advanced" hidden={!advanced}>
      {#each CURTAIN_ROWS as row (row.label)}
        {#if row.pair}
          {@const ease = row.pair + '/ease'}
          <Field
            label={row.label}
            unsaved={changed(row.pair + '/duration') || changed(ease)}
            class={!individual && 'is-ease-inactive'}
          >
            <div class="tf__pair">
              <Field
                bare
                type="number"
                label="{row.label}: duration"
                min={0}
                max={TOTAL_MAX}
                step={0.05}
                value={value(row.pair + '/duration')}
                onvalue={(v) => edit.setField(row.pair.slice(1) + '/duration', v)}
              />
              <EasePicker
                {gsap}
                value={individual ? edit.get(edit.base + ease) || shared : shared}
                compact
                title={individual
                  ? ''
                  : 'Not in effect — shared ease is active. Pick an ease to switch to per-step.'}
                onpick={(v) => edit.setStepEase(ease, v)}
              />
            </div>
          </Field>
        {:else}
          <Field label={row.label} unsaved={changed(row.rel)}>
            <Field
              bare
              type="number"
              label={row.label}
              min={0}
              max={TOTAL_MAX}
              step={0.05}
              value={value(row.rel)}
              onvalue={(v) => edit.setField(row.rel.slice(1), v)}
            />
            {#if row.hint}<Hint class="entrance__note">{row.hint}</Hint>{/if}
          </Field>
        {/if}
      {/each}
    </div>
  </div>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  /* Transition: timeline (EntranceCurtain.svelte) */
  :global(.entrance__note) {
    margin: var(--space-2) 0 0;
  }

  /* One bordered curtain group: total, timeline, ease, Advanced (edge to edge: the box has no
     side padding, its other parts 8px each). */
  .entrance__box {
    position: relative;
    margin: 0 0 var(--space-4);
    padding: var(--space-2) 0 0;
    border-radius: var(--radius-lg);
    @include surface(var(--c-card), $quiet: 45%);
    background: var(--c-card);
    @include stack(var(--space-3));

    > :global(:not(.entrance__advanced)) {
      padding-inline: var(--space-2);
    }
  }

  /* Advanced sits on the bottom edge of the curtain box (same border). */
  .entrance__advanced {
    margin: 0;
    padding: 0;
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
    box-shadow: inset 0 1px 0 var(--c-line);
    background: var(--black-a18);
  }

  // caret + "Advanced", 40px tall; the caret turns down when open
  .entrance__toggle {
    display: block;
    width: 100%;
    padding: var(--space-3);
    border: 0;
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
    background: none;
    font: inherit;
    @include muted;
    line-height: 16px;
    letter-spacing: 0.04em;
    text-align: left;
    cursor: pointer;
    user-select: none;

    &[aria-expanded='true'] {
      margin-bottom: var(--space-2);
      color: var(--c-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .entrance__caret {
    width: 1em;
    margin-right: var(--space-1);
    color: var(--c-text-faint);
    font-size: 0.95em;
    transition: rotate var(--dur-fast);

    [aria-expanded='true'] > & {
      rotate: 90deg;
    }
  }

  .entrance__advanced-body {
    @include stack(var(--space-2));
    // Same 6px rhythm as .tf__label → control and .entrance__note (title / field / help).
    padding: 0 var(--space-3) var(--space-3);
  }
</style>
