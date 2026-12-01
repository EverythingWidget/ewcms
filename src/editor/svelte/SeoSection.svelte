<!--
  A page's Settings tab (Pages, the page open, ui.pageTab 'page-settings'): two Collapsible
  cards. SEO holds the address (PageAddress.svelte: renames it) and what search engines and
  share cards say about the page in the preview, from its file's "meta" (src/render/seo.js).
  A page: title, description, share photo, noindex and canonical. A [param] page: its template's
  defaults for every item page (an item's own name, summary and cover come first). Then a search
  result and a share card as the build makes them, with the character counts search engines show.
  Empty fields fall back to the site's defaults (Site settings > SEO). Custom code holds the
  page's two slots (head, bodyEnd). Every change is one undo step; the preview's page itself does
  not change.
-->
<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import PageAddress from './PageAddress.svelte';
  import { ui } from './ui.svelte.js';
  import { photoSrcset, photoUrl, media } from './media.svelte.js';
  import { DESCRIPTION_MAX, TITLE_MAX, fillTitle, seoOf } from '../../render/seo.js';
  import { SITE, contentFromFiles, isTemplate, pageIdOf } from '../../render/files.js';
  import Hint from './Hint.svelte';
  import Collapsible from './Collapsible.svelte';
  import CustomCodeSlots from './CustomCodeSlots.svelte';
  import { PAGE_SLOTS } from '../../render/custom-code.js';

  // live: reactive store (live.svelte.js); file: the page file of the preview
  // actions: pagesOp (main.js: the Address renames the page on disk)
  let { live, file, actions } = $props();

  const uid = $props.id();
  const template = $derived(isTemplate(pageIdOf(file) || ''));

  // the preview's page as the build sees it, with the editor's changes
  const seo = $derived.by(() => {
    const route = live.routeOf(ui.path);
    if (!route) return null;
    const content = contentFromFiles(live.files);
    const ctx = { ...content, media: media.manifest, photos: media.photos };
    return { ...seoOf(ctx, route), src: route.photo || content.site?.ogPhoto || '' };
  });
  const host = $derived(seo ? seo.url.replace(/^\w+:\/\//, '').replace(/\/$/, '') : '');

  // what the site adds to every title (its titleTemplate: "… | Site name")
  const added = $derived.by(() => {
    const site = live.get(SITE, '') || {};
    return site.name ? fillTitle(site, '…') : '';
  });
  const get = (key) => live.get(file, `/meta/${key}`);
  const changed = (key) => live.changed(file, `/meta/${key}`);
  // an empty value is removed: the page uses its default
  const set = (key, value) =>
    live.store.set(file, `/meta/${key}`, value === '' || value === false ? undefined : value, {
      key: `text:${file}#/meta/${key}`,
      source: 'panel',
    });
</script>

<Collapsible key={`page-settings:${file}:seo`} title="SEO">
  <Hint flush>
    {template
      ? 'Defaults for every item page. Each item page is titled with its name and uses its own summary and cover first.'
      : 'Search engines and share cards. Empty fields use the site defaults (Site settings > SEO).'}
  </Hint>
  {#snippet tip()}<b>Title</b>: the browser tab and search result. The site name is added
    automatically ({added ? `“${added}”` : 'Site settings › Name'}), so leave it out; typed anyway,
    it is not added twice.{/snippet}
  <PageAddress {live} {file} {actions} />
  {#if !template}
    <Field
      edit="{file}#/meta/title"
      label="Title"
      placeholder="The page's heading"
      value={get('title')}
      unsaved={changed('title')}
      onvalue={(v) => set('title', v.trim())}
      {tip}
    />
  {/if}
  <Field
    edit="{file}#/meta/description"
    label={template ? 'Description (items without a summary)' : 'Description'}
    type="multiline"
    placeholder="The site's description"
    value={get('description')}
    unsaved={changed('description')}
    onvalue={(v) => set('description', v.trim())}
  />
  <Field
    edit="{file}#/meta/photo"
    label={template ? 'Share photo (items without a cover)' : 'Share photo'}
    type="photo"
    value={get('photo')}
    unsaved={changed('photo')}
    onvalue={(v) => set('photo', v)}
  />
  {#if get('photo')}
    <div class="seo__row">
      <Button size="small" icon="xmark" onclick={() => set('photo', '')}>
        Use the site's share photo
      </Button>
    </div>
  {/if}
  <Field
    label={template ? 'Hide every item page from search' : 'Hide from search'}
    type="boolean"
    value={!!get('noindex')}
    unsaved={changed('noindex')}
    onvalue={(v) => set('noindex', v)}
  />
  <Hint flush>Noindex: search engines skip it and it leaves sitemap.xml.</Hint>
  {#if !template}
    <Field
      edit="{file}#/meta/canonical"
      label="Canonical URL (when this page copies another)"
      placeholder={seo?.url || ''}
      value={get('canonical')}
      unsaved={changed('canonical')}
      onvalue={(v) => set('canonical', v.trim())}
    />
  {/if}

  {#if seo}
    <h4 class="seo__head" id="{uid}-serp">Search result</h4>
    <div class="seo__serp" aria-labelledby="{uid}-serp">
      <span class="seo__url">{host.replaceAll('/', ' › ')}</span>
      <span class="seo__title">{seo.title}</span>
      <span class="seo__desc">{seo.description || 'No description'}</span>
    </div>
    <Hint flush>
      Title <span class={[seo.title.length > TITLE_MAX && 'seo__over']}
        >{seo.title.length} / {TITLE_MAX}</span
      >
      · Description
      <span class={[seo.description.length > DESCRIPTION_MAX && 'seo__over']}
        >{seo.description.length} / {DESCRIPTION_MAX}</span
      >
      {#if seo.noindex}· <span class="seo__over">noindex: not in search</span>{/if}
    </Hint>
    <h4 class="seo__head" id="{uid}-card">Share card</h4>
    <div class="seo__card" aria-labelledby="{uid}-card">
      {#if seo.src}
        <img
          class="seo__img"
          src={photoUrl(seo.src)}
          srcset={photoSrcset(seo.src) || undefined}
          sizes="368px"
          alt=""
        />
      {/if}
      <span class="seo__domain">{host.split('/')[0]}</span>
      <span class="seo__title">{seo.title}</span>
      <span class="seo__desc">{seo.description}</span>
    </div>
  {/if}

</Collapsible>

<Collapsible
  key={`page-settings:${file}:custom-code`}
  title="Custom code"
  unsaved={PAGE_SLOTS.some((s) => live.changed(file, `/customCode/${s}`))}
>
  <CustomCodeSlots
    {live}
    {file}
    slots={PAGE_SLOTS}
    hint="Only this page. Runs on the published site, not in the editor preview. Opening or leaving this page does a full load, so the code starts clean."
  />
</Collapsible>

<style lang="scss">
  @use '../styles/mixins' as *;

  .seo__row {
    display: flex;
    justify-content: flex-end;
    margin-block-start: -4px;
  }

  .seo__head {
    margin: 0;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
    font-weight: 400;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  // a search result: address, title (one line), description (two lines)
  .seo__serp,
  .seo__card {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    @include surface(var(--c-surface-2), $quiet: 45%);
    background: var(--c-surface-2);
  }

  .seo__url,
  .seo__domain {
    @include muted;
  }

  .seo__title {
    @include ellipsis;
    color: var(--c-link);
    font-size: var(--fs-md);
  }

  .seo__desc {
    display: -webkit-box;
    overflow: hidden;
    color: var(--c-text);
    font-size: var(--fs-base);
    line-height: 1.5;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  // a share card: the photo (1.91:1, as most sites crop it) above the text
  .seo__card {
    padding: 0 0 var(--space-3);
    overflow: hidden;

    > :not(img) {
      padding: 0 var(--space-3);
    }
  }

  .seo__img {
    width: 100%;
    aspect-ratio: 1.91;
    margin-bottom: var(--space-2);
    object-fit: cover;
  }

  .seo__over {
    color: var(--c-notice);
  }
</style>
