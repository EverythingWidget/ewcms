<script>
  import Button from '../controls/Button.svelte';
  import Form from '../fields/Form.svelte';
  import { curtainFormSchema, curtainStepsFormSchema } from '../../forms/panels.js';
  import EntranceCurtainTimeline from './EntranceCurtainTimeline.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { CURTAIN, curtainEdits } from './entrance-curtain.js';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import ListItem from '../controls/ListItem.svelte';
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

  const STEPS_ID = 'curtain:steps';
  const popup = createPopup();
  const stepsOpen = $derived(ui.sections[STEPS_ID] ?? false);
  const toggleSteps = () => (ui.sections[STEPS_ID] = !stepsOpen);
  const closeSteps = () => (ui.sections[STEPS_ID] = false);
  const cardEl = () =>
    document.querySelector(`[data-popup-source="${STEPS_ID}"]`)?.querySelector('.list-item') ??
    null;
  const curtainSchema = $derived(
    curtainFormSchema(ANIMATIONS, CURTAIN, { total: value('/total'), ease: shared }),
  );
  const stepsSchema = $derived(
    curtainStepsFormSchema(ANIMATIONS, CURTAIN, edit, { individual, shared }),
  );
</script>

<h3 class="grp__title">Curtain <InfoHelp label="About Curtain" help="curtain" /></h3>
<div class="entrance-curtain__fields">
  <div class="entrance-curtain__total">
    <Form
      schema={curtainSchema}
      {live}
      transient
      context={{ edit, gsap }}
      slots={{ timeline: curtainTimeline }}
    />
    <Button
      variant="ghost"
      icon="rotate-right"
      aria-label="Replay"
      title="Replay: play the curtain over this page with these values (no navigation)"
      onclick={() => bridge.api?.replayCurtain?.(undefined, edit.get(edit.base) ?? true)}
    />
  </div>
</div>

{#snippet curtainTimeline()}
  <EntranceCurtainTimeline {plan} {edit} />
{/snippet}

<div class="entrance-curtain__fields">
  <div class="entrance-curtain__steps" data-popup-source={STEPS_ID}>
    <ListItem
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
    card={cardEl}
  >
    <div class="entrance-curtain__steps-body">
      <InfoHelp label="About Step timings" help="curtainSteps" />
      <Form schema={stepsSchema} {live} transient context={{ edit, gsap }} />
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
