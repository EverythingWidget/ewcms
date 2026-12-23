<script>
  import Field from '../fields/Field.svelte';
  import RedirectSettings from './RedirectSettings.svelte';
  import SocialLinks from './SocialLinks.svelte';
  import Form from '../fields/Form.svelte';
  import Select from '../controls/Select.svelte';
  import { argsOf, openSiteSettings } from '../dialogs/dialogs.svelte.js';
  import { readFormSchema } from '../../forms/schema.js';
  import siteSettings from '../../forms/site-settings.form.schema.json';
  import { SEO_SETTINGS, SITE_SETTINGS } from '../fields/content-groups.js';
  import { languageLabel, languageOptions, langHint, LANGUAGES } from '../../lib/languages.js';
  import ListItem from '../controls/ListItem.svelte';
  import Button from '../controls/Button.svelte';
  import { TARGETS } from '../../../widgets/form/index.js';
  import { SITE, siteFileOf } from '../../../render/content/files.js';
  import Hint from '../controls/Hint.svelte';
  import CustomCodeSlots from './CustomCodeSlots.svelte';
  import { DEFAULT_BANNER_TEXT, BANNER_LOOK, bannerLook } from '../../../render/consent.js';
  import Switch from '../controls/Switch.svelte';
  import ThumbChoice from '../controls/ThumbChoice.svelte';

  let { live, actions } = $props();

  const SCHEMA = readFormSchema(siteSettings);
  const tab = $derived(argsOf('siteSettings')?.tab || undefined);

  const uid = $props.id();

  // a text key is the default language's (content/<lang>/site.json), the rest is shared
  function set(key, value) {
    const file = siteFileOf(key);
    live.store.set(file, `/${key}`, value, { key: `text:${file}#/${key}`, source: 'panel' });
  }

  const PLACE_OPTIONS = [
    ['bottom', 'Bottom'],
    ['top', 'Top'],
  ];
  const SIDE_OPTIONS = [
    ['right', 'Right'],
    ['left', 'Left'],
  ];
  const STYLE_OPTIONS = [
    { value: 'bar', text: 'Bar' },
    { value: 'pill', text: 'Pill' },
  ];
  // site.json languages: with more than one, Language is the default one of them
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
  const setLook = (key, value) => set(key, value === BANNER_LOOK[key][0] ? undefined : value);

  const TIPS = { name: nameTip, title: titleTip };
</script>

{#snippet nameTip()}<b>Site name</b>: your site’s name, for the header’s logo text, social cards and
  search engines. It also fills <b>{'{site}'}</b> in the other pages’ titles, and is Home’s title
  while <b>Home page title</b> (SEO) is empty.{/snippet}
{#snippet titleTip()}<b>Home page title</b>: the browser tab and search result of your Home page,
  used as written. (empty: the <b>Site name</b>) Home’s own Title (its page settings) wins over
  both.{/snippet}

<Form schema={SCHEMA} {live} name="siteSettings" size="l" {tab} ontab={openSiteSettings} transient>
  {#snippet children(open)}
    {#if open === 'general'}
      <Hint>
        Used on every page: search engines' details about you. The preview shows them after Save.
      </Hint>
      {#each SITE_SETTINGS as [key, label, type] (key)}
        <Field
          edit="{siteFileOf(key)}#/{key}"
          {label}
          {type}
          helpContent={TIPS[key]}
          value={live.get(siteFileOf(key), `/${key}`)}
          unsaved={live.changed(siteFileOf(key), `/${key}`)}
          onvalue={(value) => set(key, value)}
        />
      {/each}
      <Field
        label={languageLabel(languages)}
        labelFor="{uid}-lang"
        unsaved={live.changed(SITE, '/lang')}
      >
        <Select
          id="{uid}-lang"
          value={live.get(SITE, '/lang') || 'en'}
          options={languageOptions(live.get(SITE, '/lang'), languages)}
          onchange={(value) => set('lang', value)}
        />
        <Hint class="lang-note">{langHint(live.get(SITE, '/lang') || 'en', languages)}</Hint>
      </Field>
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
    {:else if open === 'seo'}
      <Hint>
        What search engines and social cards show. Pages can set their own in page settings; these
        are the defaults.
      </Hint>
      {#each SEO_SETTINGS as [key, label, type] (key)}
        <Field
          edit="{siteFileOf(key)}#/{key}"
          {label}
          {type}
          helpContent={TIPS[key]}
          placeholder={key === 'title'
            ? live.get(siteFileOf('name'), '/name') || undefined
            : undefined}
          value={live.get(siteFileOf(key), `/${key}`)}
          unsaved={live.changed(siteFileOf(key), `/${key}`)}
          onvalue={(value) => set(key, value)}
        />
      {/each}
      <Field
        label="Search engines"
        type="select"
        options={[
          { value: 'index', label: 'Index the site' },
          { value: 'noindex', label: 'Keep the whole site out (noindex)' },
        ]}
        value={live.get(SITE, '/robots') || 'index'}
        unsaved={live.changed(SITE, '/robots')}
        onvalue={(value) => set('robots', value)}
      />
    {:else if open === 'forms'}
      <Hint>
        Where contact forms send (a form can pick its own in Content). The Cloudflare function
        emails through Resend with the keys set in the Cloudflare Pages project, never here (see
        docs/agents.md). In bun run dev it only logs the message.
      </Hint>
      <Field
        label="Forms send to"
        type="select"
        options={TARGETS.map(([value, label]) => ({ value, label }))}
        value={live.get(SITE, '/forms/target') || 'function'}
        unsaved={live.changed(SITE, '/forms/target')}
        onvalue={(value) => set('forms/target', value)}
      />
      <Field
        edit="{SITE}#/forms/endpoint"
        label="External endpoint (https://…, e.g. Formspree)"
        placeholder="https://formspree.io/f/…"
        value={live.get(SITE, '/forms/endpoint')}
        unsaved={live.changed(SITE, '/forms/endpoint')}
        onvalue={(value) => set('forms/endpoint', value.trim() || undefined)}
      />
      <Field
        edit="{SITE}#/forms/turnstileSiteKey"
        label="Turnstile site key (optional spam check) (empty: off)"
        value={live.get(SITE, '/forms/turnstileSiteKey')}
        unsaved={live.changed(SITE, '/forms/turnstileSiteKey')}
        onvalue={(value) => set('forms/turnstileSiteKey', value.trim() || undefined)}
      />
      <Hint>
        Email link: the visitor’s mail app, to the site email ({live.get(SITE, '/email') ||
          'not set'}).
      </Hint>
    {:else if open === 'social'}
      <SocialLinks {live} />
    {:else if open === 'redirects'}
      <RedirectSettings {live} />
    {:else if open === 'images'}
      <Hint>
        Images you upload in the editor go to Cloudflare R2 (keys in .env.local, see
        docs/agents.md). The site shows them from this address once it is set. Local images keep
        working.
      </Hint>
      <Field
        edit="{SITE}#/mediaUrl"
        label="Image address (R2 public URL)"
        placeholder="https://photos.eeliyarasta.com"
        value={live.get(SITE, '/mediaUrl')}
        unsaved={live.changed(SITE, '/mediaUrl')}
        onvalue={(value) => set('mediaUrl', value.trim())}
      />
    {:else if open === 'cookies'}
      <Switch
        label="Cookie banner"
        title={bannerOn ? 'Shown to visitors' : 'Off'}
        checked={bannerOn}
        onchange={(on) => set('cookieBanner', on ? true : undefined)}
      />
      <Hint>
        Asks visitors to accept or decline on the published site. It works with Google Consent Mode:
        Google tags in Custom code load at once with consent denied, and are granted on Accept.
        Other Custom code marked Needs consent runs only after Accept. Map, Video and Embed load
        either way. Off by default.
      </Hint>
      <div
        class={[
          'site-settings-panel__cookie-fields',
          !bannerOn && 'is-disabled',
          !bannerOn && 'is-seg-disabled',
        ]}
        inert={!bannerOn}
      >
        <Field
          edit="{siteFileOf('cookieBannerText')}#/cookieBannerText"
          label="Banner text"
          type="multiline"
          placeholder={DEFAULT_BANNER_TEXT}
          value={live.get(siteFileOf('cookieBannerText'), '/cookieBannerText') || ''}
          unsaved={live.changed(siteFileOf('cookieBannerText'), '/cookieBannerText')}
          onvalue={(value) => {
            const t = typeof value === 'string' ? value.trim() : '';
            set('cookieBannerText', !t || t === DEFAULT_BANNER_TEXT ? undefined : value);
          }}
        />
        <Field label="Style" unsaved={live.changed(SITE, '/cookieBannerStyle')}>
          <ThumbChoice
            label="Style"
            options={STYLE_OPTIONS}
            value={bannerStyle}
            disabled={!bannerOn}
            onchange={(value) => setLook('cookieBannerStyle', value)}
          >
            {#snippet thumb(o)}
              <svg viewBox="0 0 96 72">
                <rect
                  class="site-settings-panel__mini-page"
                  x="1"
                  y="1"
                  width="94"
                  height="70"
                  rx="4"
                />
                <path class="site-settings-panel__mini-lines" d={LINES} />
                {#if o.value === 'bar'}
                  <rect
                    class="site-settings-panel__mini-banner"
                    x="1"
                    y={BAR_Y}
                    width="94"
                    height="13"
                  />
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
        <Field
          edit="{SITE}#/cookieBannerPlace"
          label="Place"
          type="seg"
          options={PLACE_OPTIONS}
          value={bannerPlace}
          unsaved={live.changed(SITE, '/cookieBannerPlace')}
          onvalue={(value) => setLook('cookieBannerPlace', value)}
        />
        {#if bannerStyle === 'pill'}
          <Field
            edit="{SITE}#/cookieBannerSide"
            label="Side"
            type="seg"
            options={SIDE_OPTIONS}
            value={bannerSide}
            unsaved={live.changed(SITE, '/cookieBannerSide')}
            onvalue={(value) => setLook('cookieBannerSide', value)}
          />
        {/if}
      </div>
    {:else if open === 'custom-code'}
      <CustomCodeSlots
        {live}
        hint="Runs on the published site, not in the editor preview. Once per visit, not when the visitor opens another page."
      />
    {/if}
  {/snippet}
</Form>

<style lang="scss">
  :global(.lang-note) {
    min-height: var(--size-row);
  }

  .site-settings-panel__cookie-fields {
    display: grid;
    gap: var(--space-3);
  }

  .site-settings-panel__cookie-fields.is-disabled {
    :global(.field__label),
    :global(.field__name) {
      color: var(--c-text-faint);
    }

    :global(textarea.field__input) {
      background: var(--field-bg-dim);
      color: var(--c-text-faint);
    }
  }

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

  .site-settings-panel__cookie-fields.is-disabled .site-settings-panel__mini-page {
    stroke: var(--c-text-faint);
  }

  .site-settings-panel__cookie-fields.is-disabled .site-settings-panel__mini-banner {
    fill: var(--c-text-quiet);
  }
</style>
