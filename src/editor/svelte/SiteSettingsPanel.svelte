<!--
  Site settings (ui.panel 'site-settings', an area: ../areas.js): what is the same on every page.
  Under its head (AreaHead.svelte: Back to areas) the site's name and details (site.json), its
  search and share defaults (SEO: titles, description, share image, address, robots, language;
  a page's own are in its Settings tab), where contact forms send (Forms), where uploaded images are
  served from (site.json mediaUrl). Typography and Layout are in Theme (ThemePanel.svelte).
  Per-page things stay on the page (sections; Motion: its animations, scroll backdrop and
  curtain; Settings); the header's menu and labels are the Header site part in Pages
  (HeaderPart.svelte). redirects.json is in Redirects (RedirectSettings.svelte). The default
  timing, the Animations library and the Page entrance are in Animations (AnimationsPanel.svelte).
-->
<script>
  import Field from './Field.svelte';
  import RedirectSettings from './RedirectSettings.svelte';
  import Collapsible from './Collapsible.svelte';
  import Select from './Select.svelte';
  import AreaHead from './AreaHead.svelte';
  import { SEO_SETTINGS, SITE_SETTINGS } from './content-groups.js';
  import { languageOptions, langHint } from '../lib/languages.js';
  import { TARGETS } from '../../widgets/form/index.js';
  import { SITE } from '../../render/files.js';
  import Hint from './Hint.svelte';
  import CustomCodeSlots from './CustomCodeSlots.svelte';
  import { SITE_SLOTS } from '../../render/custom-code.js';
  import { DEFAULT_BANNER_TEXT, BANNER_LOOK, bannerLook, bannerOffWarning } from '../../render/consent.js';

  // live: reactive store (live.svelte.js); actions: setPanel (main.js)
  let { live, actions } = $props();

  const uid = $props.id();

  function set(key, value) {
    live.store.set(SITE, `/${key}`, value, { key: `text:${SITE}#/${key}`, source: 'panel' });
  }

  // the banner's look: [key, label, options]; a default value is left out of site.json
  const BANNER_FIELDS = [
    ['cookieBannerStyle', 'Style', [['bar', 'Bar'], ['box', 'Box']]],
    ['cookieBannerPlace', 'Place', [['bottom', 'Bottom'], ['top', 'Top']]],
    ['cookieBannerSide', 'Side', [['right', 'Right'], ['left', 'Left']]],
  ];
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);
  const bannerStyle = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerStyle'));
  const offWarning = $derived(bannerOffWarning(live.get(SITE, '')));
  const setLook = (key, value) => set(key, value === BANNER_LOOK[key][0] ? undefined : value);

  // the (i) tips of Name & Details and SEO fields, by key (the snippets below)
  const TIPS = { name: nameTip, title: titleTip };

</script>

{#snippet nameTip()}<b>Site name</b>: your site's name, for the header's logo text, share cards and
  search engines. It also fills <b>{'{site}'}</b> in the other pages' titles, and is Home's title
  while <b>Home page title</b> (SEO) is empty.{/snippet}
{#snippet titleTip()}<b>Home page title</b>: the browser tab and search result of your Home page,
  used as written. Empty: the <b>Site name</b>. Home's own Title (its Settings tab) wins over both.{/snippet}

<section class="ed-body" aria-label="Site settings">
  <AreaHead id="site-settings" {actions} />

  <Collapsible key="site-settings:site" title="Name & Details">
    <Hint>
      Used on every page: search engines' details about you. The preview shows them
      after Save.
    </Hint>
    {#each SITE_SETTINGS as [key, label, type] (key)}
      <Field
        edit="{SITE}#/{key}"
        {label}
        {type}
        tip={TIPS[key]}
        value={live.get(SITE, `/${key}`)}
        unsaved={live.changed(SITE, `/${key}`)}
        onvalue={(value) => set(key, value)}
      />
    {/each}
    <Field label="Language" labelFor="{uid}-lang" unsaved={live.changed(SITE, '/lang')}>
      <Select
        id="{uid}-lang"
        value={live.get(SITE, '/lang') || 'en'}
        options={languageOptions(live.get(SITE, '/lang'))}
        onchange={(value) => set('lang', value)}
      />
      <!-- its lines kept free: the hint moves nothing -->
      <Hint class="lang-note">{langHint(live.get(SITE, '/lang') || 'en')}</Hint>
    </Field>
  </Collapsible>

  <Collapsible key="site-settings:seo" title="SEO">
    <Hint>
      What search engines and share cards show. Pages can set their own in their Settings tab; these are
      the defaults.
    </Hint>
    {#each SEO_SETTINGS as [key, label, type] (key)}
      <Field
        edit="{SITE}#/{key}"
        {label}
        {type}
        tip={TIPS[key]}
        placeholder={key === 'title' ? live.get(SITE, '/name') || undefined : undefined}
        value={live.get(SITE, `/${key}`)}
        unsaved={live.changed(SITE, `/${key}`)}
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
  </Collapsible>

  <Collapsible key="site-settings:forms" title="Forms">
    <Hint>
      Where contact forms send (a form can pick its own in Content). The Cloudflare function emails
      through Resend with the keys set in the Cloudflare Pages project, never here (see the README,
      "Contact form"). In npm run dev it only logs the message.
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
      label="Turnstile site key (optional spam check; empty: off)"
      value={live.get(SITE, '/forms/turnstileSiteKey')}
      unsaved={live.changed(SITE, '/forms/turnstileSiteKey')}
      onvalue={(value) => set('forms/turnstileSiteKey', value.trim() || undefined)}
    />
    <Hint>
      Email link: the visitor's mail app, to the site email ({live.get(SITE, '/email') ||
        'not set'}).
    </Hint>
  </Collapsible>

  <RedirectSettings {live} />

  <Collapsible key="site-settings:media" title="Images">
    <Hint>
      Images you upload in the editor go to Cloudflare R2 (keys in .env.local, see the README). The
      site shows them from this address once it is set. Local images keep working.
    </Hint>
    <Field
      edit="{SITE}#/mediaUrl"
      label="Image address (R2 public URL)"
      placeholder="https://photos.eeliyarasta.com"
      value={live.get(SITE, '/mediaUrl')}
      unsaved={live.changed(SITE, '/mediaUrl')}
      onvalue={(value) => set('mediaUrl', value.trim())}
    />
  </Collapsible>

  <Collapsible
    key="site-settings:cookies"
    title="Cookie banner"
    unsaved={Object.keys(BANNER_LOOK).some((k) => live.changed(SITE, `/${k}`)) ||
      live.changed(SITE, '/cookieBanner') ||
      live.changed(SITE, '/cookieBannerText')}
  >
    <Hint>
      Asks visitors to accept or decline on the published site. It works with Google Consent
      Mode: Google tags in Custom code load at once with consent denied, and are granted on Accept.
      Other Custom code marked Needs consent runs only after Accept. Map, Video and Embed load either
      way. Off by default.
    </Hint>
    <Field
      label="Cookie banner"
      type="boolean"
      value={bannerOn}
      unsaved={live.changed(SITE, '/cookieBanner')}
      onvalue={(on) => set('cookieBanner', on ? true : undefined)}
    />
    {#if offWarning}
      <Hint tone="warn" flush>{offWarning}</Hint>
    {/if}
    {#if bannerOn}
      <Field
        edit="{SITE}#/cookieBannerText"
        label="Banner text"
        type="multiline"
        placeholder={DEFAULT_BANNER_TEXT}
        value={live.get(SITE, '/cookieBannerText') || ''}
        unsaved={live.changed(SITE, '/cookieBannerText')}
        onvalue={(value) => {
          const t = typeof value === 'string' ? value.trim() : '';
          set('cookieBannerText', !t || t === DEFAULT_BANNER_TEXT ? undefined : value);
        }}
      />
      {#each BANNER_FIELDS as [key, label, options] (key)}
        {#if key !== 'cookieBannerSide' || bannerStyle === 'box'}
          <Field
            edit="{SITE}#/{key}"
            {label}
            type="seg"
            {options}
            value={bannerLook(live.get(SITE, ''), key)}
            unsaved={live.changed(SITE, `/${key}`)}
            onvalue={(value) => setLook(key, value)}
          />
        {/if}
      {/each}
    {/if}
  </Collapsible>

  <Collapsible
    key="site-settings:custom-code"
    title="Custom code"
    unsaved={SITE_SLOTS.some((s) => live.changed(SITE, `/customCode/${s}`))}
  >
    <CustomCodeSlots
      {live}
      hint="Runs on the published site, not in the editor preview. Once per visit, not when the visitor opens another page."
    />
  </Collapsible>

</section>

<style lang="scss">
  :global(.lang-note) {
    min-height: 48px;
    margin: var(--space-1) 0 0;
  }
</style>
