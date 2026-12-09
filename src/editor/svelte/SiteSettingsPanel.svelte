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
  import { DEFAULT_BANNER_TEXT, BANNER_LOOK, bannerLook } from '../../render/consent.js';
  import Switch from './Switch.svelte';
  import ThumbChoice from './ThumbChoice.svelte';

  // live: reactive store (live.svelte.js); actions: setPanel (main.js)
  let { live, actions } = $props();

  const uid = $props.id();

  function set(key, value) {
    live.store.set(SITE, `/${key}`, value, { key: `text:${SITE}#/${key}`, source: 'panel' });
  }

  // the banner's look: a default value is left out of site.json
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
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);
  const bannerStyle = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerStyle'));
  // the Style thumbnails show where the banner will sit: Place (top or bottom) and, for the
  // pill, Side (left or right). Mini page 96×72; the bar spans it, the pill floats 8px in.
  const bannerPlace = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerPlace'));
  const bannerSide = $derived(bannerLook(live.get(SITE, ''), 'cookieBannerSide'));
  const atTop = $derived(bannerPlace === 'top');
  const BAR_Y = $derived(atTop ? 1 : 58);
  const PILL = $derived({ x: bannerSide === 'left' ? 8 : 58, y: atTop ? 8 : 48 });
  // the page's text lines sit at the end away from the banner
  const LINES = $derived(atTop ? 'M12 42h40M12 50h28M12 58h34' : 'M12 14h40M12 22h28M12 30h34');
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
      Used on every page: search engines' details about you. The preview shows them after Save.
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
      What search engines and share cards show. Pages can set their own in their Settings tab; these
      are the defaults.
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
    {#snippet bar()}
      <Switch
        label="Cookie banner"
        title={bannerOn ? 'Shown to visitors' : 'Off'}
        checked={bannerOn}
        onchange={(on) => set('cookieBanner', on ? true : undefined)}
      />
    {/snippet}
    <Hint>
      Asks visitors to accept or decline on the published site. It works with Google Consent Mode:
      Google tags in Custom code load at once with consent denied, and are granted on Accept. Other
      Custom code marked Needs consent runs only after Accept. Map, Video and Embed load either way.
      Off by default.
    </Hint>
    <!-- always shown; while the banner is off, disabled with quiet colours -->
    <div
      class={['cookie-fields', !bannerOn && 'is-disabled', !bannerOn && 'is-seg-disabled']}
      inert={!bannerOn}
    >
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
      <Field label="Style" unsaved={live.changed(SITE, '/cookieBannerStyle')}>
        <ThumbChoice
          label="Style"
          options={STYLE_OPTIONS}
          value={bannerStyle}
          disabled={!bannerOn}
          onchange={(value) => setLook('cookieBannerStyle', value)}
        >
          {#snippet thumb(o)}
            <!-- a mini page outline: the bar across the top or bottom, or the pill in a corner -->
            <svg viewBox="0 0 96 72">
              <rect class="mini__page" x="1" y="1" width="94" height="70" rx="4" />
              <path class="mini__lines" d={LINES} />
              {#if o.value === 'bar'}
                <rect class="mini__banner" x="1" y={BAR_Y} width="94" height="13" />
              {:else}
                <rect class="mini__banner" x={PILL.x} y={PILL.y} width="30" height="16" rx="8" />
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
        <!-- last in the card: showing or hiding it only grows or shrinks the card's end -->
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

  // the banner's fields while the banner is off: disabled with quiet colours, the
  // same size and place as when enabled
  .cookie-fields {
    display: grid;
    gap: var(--space-3);
  }

  .cookie-fields.is-disabled {
    // Place and Side: SegmentedControl's disabled colours (the is-seg-disabled class above)

    :global(.tf__label),
    :global(.tf__name) {
      color: var(--c-text-faint);
    }

    :global(textarea.tf__input) {
      background: var(--field-bg-dim);
      color: var(--c-text-faint);
    }
  }

  // the mini page outline in the Style thumbnails
  .mini__page {
    fill: none;
    stroke: var(--c-text-muted);
    stroke-width: 1.5;
  }

  .mini__lines {
    fill: none;
    stroke: var(--c-text-faint);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .mini__banner {
    fill: var(--c-text);
  }

  .cookie-fields.is-disabled .mini__page {
    stroke: var(--c-text-faint);
  }

  .cookie-fields.is-disabled .mini__banner {
    fill: var(--c-text-muted);
  }
</style>
