<script>
  import RedirectSettings from './RedirectSettings.svelte';
  import SocialLinks from './SocialLinks.svelte';
  import Form from '../fields/Form.svelte';
  import Select from '../controls/Select.svelte';
  import { argsOf, openSiteSettings } from '../dialogs/dialogs.svelte.js';
  import { siteSettingsFormSchema } from '../../forms/panels.js';
  import { LANGUAGES } from '../../lib/languages.js';
  import ListItem from '../controls/ListItem.svelte';
  import Button from '../controls/Button.svelte';
  import { SITE } from '../../../render/content/files.js';
  import CustomCodeSlots from './CustomCodeSlots.svelte';
  import { BANNER_LOOK, bannerLook } from '../../../render/consent.js';
  import Field from '../fields/Field.svelte';
  import ThumbChoice from '../controls/ThumbChoice.svelte';

  let { live, actions } = $props();

  const tab = $derived(argsOf('siteSettings')?.tab || undefined);

  const languages = $derived(live.get(SITE, '/languages'));
  const defaultLang = $derived(String(live.get(SITE, '/lang') || 'en'));
  const extraLanguages = $derived(
    (Array.isArray(languages) ? languages : []).filter((code) => code && code !== defaultLang),
  );
  const addable = $derived(
    LANGUAGES.filter(([code]) => code !== defaultLang && !extraLanguages.includes(code)).map(
      ([value, label]) => ({ value, label, hint: value }),
    ),
  );
  let adding = $state('');
  async function addLanguage() {
    const code = adding || addable[0]?.value;
    if (!code) return;
    await actions?.languagesOp?.({ op: 'add', lang: code });
    adding = '';
  }
  async function removeLanguage(code) {
    await actions?.languagesOp?.({ op: 'remove', lang: code });
  }
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);
  const bannerStyle = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerStyle'));
  const bannerPlace = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerPlace'));
  const bannerSide = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerSide'));
  const atTop = $derived(bannerPlace === 'top');
  const BAR_Y = $derived(atTop ? 1 : 58);
  const PILL = $derived({ x: bannerSide === 'left' ? 8 : 58, y: atTop ? 8 : 48 });
  const LINES = $derived(atTop ? 'M12 42h40M12 50h28M12 58h34' : 'M12 14h40M12 22h28M12 30h34');
  const STYLE_OPTIONS = [
    { value: 'bar', text: 'Bar' },
    { value: 'pill', text: 'Pill' },
  ];
  const setLook = (value) =>
    live.store.set(
      SITE,
      '/cookieBannerStyle',
      value === BANNER_LOOK.cookieBannerStyle[0] ? undefined : value,
      {
        source: 'panel',
      },
    );

  const schema = $derived(
    siteSettingsFormSchema(live, { help: { name: nameTip, title: titleTip } }),
  );
</script>

{#snippet nameTip()}<b>Site name</b>: your site’s name, for the header’s logo text, social cards and
  search engines. It also fills <b>{'{site}'}</b> in the other pages’ titles, and is Home’s title
  while <b>Home page title</b> (SEO) is empty.{/snippet}
{#snippet titleTip()}<b>Home page title</b>: the browser tab and search result of your Home page,
  used as written. (empty: the <b>Site name</b>) Home’s own Title (its page settings) wins over
  both.{/snippet}

{#snippet languagesSlot()}
  <Field label="Languages" unsaved={live.changed(SITE, '/languages')}>
    {#each extraLanguages as code (code)}
      <ListItem
        tone="dialog"
        name={LANGUAGES.find(([l]) => l === code)?.[1] ?? code}
        meta={code}
        onremove={() => removeLanguage(code)}
        removeLabel="Remove {code}"
      />
    {/each}
    {#if addable.length}
      <Select
        value={adding || addable[0].value}
        options={addable}
        onchange={(value) => (adding = value)}
      />
      <Button onclick={addLanguage}>Add language</Button>
    {/if}
  </Field>
{/snippet}

{#snippet social()}
  <SocialLinks {live} />
{/snippet}

{#snippet redirects()}
  <RedirectSettings {live} />
{/snippet}

{#snippet cookieStyle()}
  <Field label="Style" unsaved={live.changed(SITE, '/cookieBannerStyle')}>
    <ThumbChoice
      label="Style"
      options={STYLE_OPTIONS}
      value={bannerStyle}
      disabled={!bannerOn}
      onchange={setLook}
    >
      {#snippet thumb(o)}
        <svg viewBox="0 0 96 72">
          <rect class="site-settings-panel__mini-page" x="1" y="1" width="94" height="70" rx="4" />
          <path class="site-settings-panel__mini-lines" d={LINES} />
          {#if o.value === 'bar'}
            <rect class="site-settings-panel__mini-banner" x="1" y={BAR_Y} width="94" height="13" />
          {:else}
            <rect
              class="site-settings-panel__mini-banner"
              x={PILL.x}
              y={PILL.y}
              width="30"
              height="16"
              rx="8"
            />
          {/if}
        </svg>
      {/snippet}
    </ThumbChoice>
  </Field>
{/snippet}

{#snippet customCode()}
  <CustomCodeSlots
    {live}
    hint="Runs on the published site, not in the editor preview. Once per visit, not when the visitor opens another page."
  />
{/snippet}

<Form
  {schema}
  {live}
  name="siteSettings"
  size="l"
  {tab}
  ontab={openSiteSettings}
  transient
  slots={{
    languages: languagesSlot,
    social,
    redirects,
    cookieStyle,
    customCode,
  }}
/>

<style lang="scss">
  .site-settings-panel__mini-page {
    fill: none;
    stroke: var(--c-text-quiet);
    stroke-width: 1.5;
  }

  .site-settings-panel__mini-lines {
    fill: none;
    stroke: var(--c-text-faint);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .site-settings-panel__mini-banner {
    fill: var(--c-text);
  }
</style>
