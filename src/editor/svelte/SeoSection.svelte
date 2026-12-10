<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import PageSlug from './PageSlug.svelte';
  import { ui } from './ui.svelte.js';
  import { imageSrcset, imageUrl, media } from './media.svelte.js';
  import { DESCRIPTION_MAX, TITLE_MAX, fillTitle, seoOf } from '../../render/seo.js';
  import { SITE, contentFromFiles, isTemplate, pageIdOf, pidOfFile } from '../../render/files.js';
  import { seoFallbacks } from '../lib/seo-fallback.js';
  import Hint from './Hint.svelte';
  import Collapsible from './Collapsible.svelte';

  let { live, file, actions } = $props();

  const uid = $props.id();
  const template = $derived(isTemplate(pageIdOf(file, live.files) || ''));

  const seo = $derived.by(() => {
    // the dialog can open from the Pages list while the preview shows another page: use this file's
    const pid = pidOfFile(file);
    const route = (pid && live.routes.find((r) => r.pid === pid)) || live.routeOf(ui.path);
    if (!route) return null;
    const content = contentFromFiles(live.files);
    const ctx = { ...content, media: media.manifest, images: media.images };
    return { ...seoOf(ctx, route), src: route.image || content.site?.socialImage || '' };
  });
  const host = $derived(seo ? seo.url.replace(/^\w+:\/\//, '').replace(/\/$/, '') : '');

  const added = $derived.by(() => {
    const site = live.get(SITE, '') || {};
    return site.name ? fillTitle(site, '…') : '';
  });
  const fallbacks = $derived(seoFallbacks(live.files, file));
  const get = (key) => live.get(file, `/meta/${key}`);
  const changed = (key) => live.changed(file, `/meta/${key}`);
  const set = (key, value) =>
    live.store.set(file, `/meta/${key}`, value === '' || value === false ? undefined : value, {
      key: `text:${file}#/meta/${key}`,
      source: 'panel',
    });
</script>

<PageSlug {live} {file} {actions} />

<Collapsible key={`page-settings:${file}:seo`} title="SEO">
  {#snippet tip()}<b>Title</b>: the browser tab and search result. The site name is added
    automatically ({added ? `“${added}”` : 'Site settings › Name'}), so leave it out; typed anyway,
    it is not added twice.{/snippet}
  {#if !template}
    <Field
      edit="{file}#/meta/title"
      label="Title"
      placeholder={fallbacks.title}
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
    placeholder={fallbacks.description}
    value={get('description')}
    unsaved={changed('description')}
    onvalue={(v) => set('description', v.trim())}
  />
  <Field
    edit="{file}#/meta/socialImage"
    label={template ? 'Social image (items without a cover)' : 'Social image'}
    type="image"
    value={get('socialImage')}
    fallbackImage={fallbacks.image.src}
    fallbackNote={fallbacks.image.text}
    unsaved={changed('socialImage')}
    onvalue={(v) => set('socialImage', v)}
  />
  {#if get('socialImage')}
    <div class="seo-section__row">
      <Button icon="xmark" onclick={() => set('socialImage', '')}>
        Use the site’s social image
      </Button>
    </div>
  {/if}

  {#if seo}
    <h4 class="seo-section__head" id="{uid}-serp">Search result</h4>
    <div class="seo-section__serp" aria-labelledby="{uid}-serp">
      <span class="seo-section__url">{host.replaceAll('/', ' › ')}</span>
      <span class="seo-section__title">{seo.title}</span>
      <span class="seo-section__desc">{seo.description || 'No description'}</span>
    </div>
    <Hint flush>
      Title <span class={[seo.title.length > TITLE_MAX && 'seo-section__over']}
        >{seo.title.length} / {TITLE_MAX}</span
      >
      · Description
      <span class={[seo.description.length > DESCRIPTION_MAX && 'seo-section__over']}
        >{seo.description.length} / {DESCRIPTION_MAX}</span
      >
      {#if seo.noindex}· <span class="seo-section__over">noindex: not in search</span>{/if}
    </Hint>
    <h4 class="seo-section__head" id="{uid}-card">Social card</h4>
    <div class="seo-section__card" aria-labelledby="{uid}-card">
      {#if seo.src}
        <img
          class="seo-section__img"
          src={imageUrl(seo.src)}
          srcset={imageSrcset(seo.src) || undefined}
          sizes="368px"
          alt=""
        />
      {/if}
      <span class="seo-section__domain">{host.split('/')[0]}</span>
      <span class="seo-section__title">{seo.title}</span>
      <span class="seo-section__desc">{seo.description}</span>
    </div>
  {/if}

  <h4 class="seo-section__head">Advanced</h4>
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
</Collapsible>

<style lang="scss">
  @use '../styles/mixins' as *;

  .seo-section__row {
    display: flex;
    justify-content: flex-end;
    margin-block-start: -4px;
  }

  .seo-section__head {
    margin: 0;
    color: var(--c-text-muted);
    @include heading-caps;
  }

  .seo-section__serp,
  .seo-section__card {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    @include surface(var(--c-surface-2), $quiet: 45%);
    background: var(--c-surface-2);
  }

  .seo-section__url,
  .seo-section__domain {
    @include muted;
  }

  .seo-section__title {
    @include ellipsis;
    color: var(--c-link);
    font-size: var(--fs-md);
  }

  .seo-section__desc {
    display: -webkit-box;
    overflow: hidden;
    color: var(--c-text);
    font-size: var(--fs-base);
    line-height: 1.5;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .seo-section__card {
    padding: 0 0 var(--space-3);
    overflow: hidden;

    > :not(img) {
      padding: 0 var(--space-3);
    }
  }

  .seo-section__img {
    width: 100%;
    aspect-ratio: 1.91;
    margin-bottom: var(--space-2);
    object-fit: cover;
  }

  .seo-section__over {
    color: var(--c-notice);
  }
</style>
