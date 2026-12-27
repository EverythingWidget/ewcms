<script>
  import { onMount } from 'svelte';
  import { createEditor } from 'prism-code-editor';
  import 'prism-code-editor/layout.css';
  import 'prism-code-editor/prism/languages/markup';
  import 'prism-code-editor/languages/html';
  import 'prism-code-editor/languages/css';

  let { value = '', onvalue, label = 'Custom code', describedBy, language = 'html' } = $props();

  let root = $state();
  let editor;

  onMount(() => {
    let opened = false;
    const initial = value ?? '';
    editor = createEditor(root, {
      language,
      value: initial,
      lineNumbers: false,
      wordWrap: true,
      onUpdate(v) {
        if (!opened) {
          opened = true;
          if (v === initial) return;
        }
        onvalue?.(v);
      },
    });
    editor.textarea.setAttribute('aria-label', label);
    if (describedBy) editor.textarea.setAttribute('aria-describedby', describedBy);
    return () => {
      editor?.remove();
      editor = null;
    };
  });

  $effect(() => {
    const v = value ?? '';
    if (editor && v !== editor.value) editor.setOptions({ value: v });
  });
  $effect(() => {
    if (!editor) return;
    if (describedBy) editor.textarea.setAttribute('aria-describedby', describedBy);
    else editor.textarea.removeAttribute('aria-describedby');
  });
</script>

<div class="code-editor" bind:this={root}></div>

<style lang="scss">
  .code-editor {
    display: grid;
    min-height: 260px;
    border-radius: var(--radius-md);
    overflow: auto;
    background: var(--c-control-hover);
    color: var(--c-text);
    font-family: var(--f-mono);
    font-size: var(--fs-base);
    line-height: var(--lh-18);
    --pce-bg: var(--c-control-hover);
    --pce-cursor: var(--c-accent);
    --pce-selection: var(--c-list-item-sel);
  }

  .code-editor :global(.prism-code-editor) {
    font-family: var(--f-mono);
    font-size: var(--fs-base);
    min-height: 260px;
  }

  .code-editor :global(.token.comment),
  .code-editor :global(.token.prolog),
  .code-editor :global(.token.doctype) {
    color: var(--c-text-quiet);
  }

  .code-editor :global(.token.tag) {
    color: var(--c-link);
  }

  .code-editor :global(.token.attr-name) {
    color: var(--c-widget-accent);
  }

  .code-editor :global(.token.attr-value),
  .code-editor :global(.token.string) {
    color: var(--c-warning);
  }

  .code-editor :global(.token.keyword) {
    color: var(--c-accent);
  }

  .code-editor :global(.token.function) {
    color: var(--c-success);
  }

  .code-editor :global(.token.punctuation),
  .code-editor :global(.token.operator) {
    color: var(--c-text-soft);
  }
</style>
