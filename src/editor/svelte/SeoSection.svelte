<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import PageAddress from './PageAddress.svelte';
  import { ui } from './ui.svelte.js';
  import { imageSrcset, imageUrl, media } from './media.svelte.js';
  import { DESCRIPTION_MAX, TITLE_MAX, fillTitle, seoOf } from '../../render/seo.js';
  import { SITE, contentFromFiles, isTemplate, pageIdOf } from '../../render/files.js';
  import Hint from './Hint.svelte';
  import Collapsible from './Collapsible.svelte';

  let { live, file, actions } = $props();

  const uid = $props.id();
  const template = $derived(isTemplate(pageIdOf(file, live.files) || ''));

  const seo = $derived.by(() => {
    const route = live.routeOf(ui.path);
    if (!route) return null;
    const content = contentFromFiles(live.files);
    const ctx = { ...content, media: media.manifest, images: media.images };
    return { ...seoOf(ctx, route), src: route.image || content.site?.ogImage || '' };
  });
  const host = $derived(seo ? seo.url.replace(/^\w+:\/\//, '').replace(/\/$/, '') : '');

  const added = $derived.by(() => {
    const site = live.get(SITE, '') || {};
    return site.name ? fillTitle(site, '…') : '';
  });
  const get = (key) => live.get(file, `/meta/${key}`);
  const changed = (key) => live.changed(file, `/meta/${key}`);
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
    edit="{file}#/meta/image"
    label={template ? 'Share image (items without a cover)' : 'Share image'}
    type="image"
    value={get('image')}
    unsaved={changed('image')}
    onvalue={(v) => set('image', v)}
  />
  {#if get('image')}
    <div class="seo__row">
      <Button icon="xmark" onclick={() => set('image', '')}>
        Use the site's share image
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
          src={imageUrl(seo.src)}
          srcset={imageSrcset(seo.src) || undefined}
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
