<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import EntranceCurtainTimeline from './EntranceCurtainTimeline.svelte';
  import EasePicker from './EasePicker.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { CURTAIN, CURTAIN_ROWS, TOTAL_MAX, curtainEdits } from './entrance-curtain.js';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import ListItemRow from '../controls/ListItemRow.svelte';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import { createPopup } from '../../lib/widget-popup.js';

  let { live, bridge, gsap } = $props();

  const edit = $derived(curtainEdits(live.store, ANIMATIONS, CURTAIN));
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
  const changed = (rel) => rel !== '/stay' && live.changed(edit.file, edit.base + rel);

  const STEPS_ID = 'curtain:steps';
  const popup = createPopup();
  const stepsOpen = $derived(ui.sections[STEPS_ID] ?? false);
  const toggleSteps = () => (ui.sections[STEPS_ID] = !stepsOpen);
  const closeSteps = () => (ui.sections[STEPS_ID] = false);
  const rowEl = () =>
    document.querySelector(`[data-popup-source="${STEPS_ID}"]`)?.querySelector('.list-item-row') ??
    null;
</script>

<h3 class="grp__title">Curtain <InfoHelp label="About Curtain" help="curtain" /></h3>
<div class="entrance-curtain__fields">
  <Field label="Total duration (s)" unsaved={changed('/total')}>
    {#snippet actions()}
      <Button
        variant="ghost"
        icon="rotate-right"
        aria-label="Replay"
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
      help="curtain"
      helpButton={false}
      onvalue={(v) => edit.setField('total', v)}
    />
  </Field>

  <EntranceCurtainTimeline {plan} {edit} />

  <Field label="Ease" bare class={individual && 'is-individual'} help="curtain" helpButton={false}>
    <EasePicker
      {gsap}
      value={shared}
      compact
      empty={individual ? 'Individual' : null}
      onpick={edit.setSharedEase}
    />
  </Field>

  <div class="entrance-curtain__steps" data-popup-source={STEPS_ID}>
    <ListItemRow
      icon="sliders"
      name="Step timings"
      meta={`8 steps · ${individual ? 'individual eases' : 'shared ease'}`}
      go
      selected={stepsOpen}
      aria-expanded={stepsOpen}
      onclick={toggleSteps}
    />
  </div>
</div>

{#if stepsOpen}
  <SettingsPopup
    tone="section"
    id={STEPS_ID}
    title="Step timings"
    icon="sliders"
    showLocate={false}
    {popup}
    onclose={closeSteps}
    card={rowEl}
  >
    <div class="entrance-curtain__steps-body">
      <InfoHelp label="About Step timings" help="curtainSteps" />
      {#each CURTAIN_ROWS as row (row.label)}
        {#if row.pair}
          {@const ease = row.pair + '/ease'}
          <Field
            label={row.label}
            unsaved={changed(row.pair + '/duration') || changed(ease)}
            class={!individual && 'is-ease-inactive'}
          >
            <div class="field__pair">
              <Field
                bare
                type="number"
                label="{row.label}: duration"
                min={0}
                max={TOTAL_MAX}
                step={0.05}
                value={value(row.pair + '/duration')}
                help="curtainSteps"
                helpButton={false}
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
              help="curtainSteps"
              helpButton={false}
              onvalue={(v) => edit.setField(row.rel.slice(1), v)}
            />
          </Field>
        {/if}
      {/each}
    </div>
  </SettingsPopup>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .entrance-curtain__fields {
    @include stack(var(--space-3));
  }

  .entrance-curtain__steps-body {
    @include stack(var(--space-2));
  }
</style>
