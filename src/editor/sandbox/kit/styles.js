import * as sass from 'sass';
import appSrc from '../../svelte/shell/App.svelte?raw';
import listSrc from '../../svelte/sections/SectionsList.svelte?raw';
import mixins from '../../styles/_mixins.scss?raw';

const styleOf = (src) => src.match(/<style lang="scss">([\s\S]*?)<\/style>/)?.[1] || '';
// :global(x) → x (balanced parens: one level of nesting is enough for these files)
const unglobal = (scss) => scss.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1');
// a @use can't sit inside the scope rule: the mixins are defined before it instead
const unuse = (scss) => scss.replace(/@use '[^']*mixins'[^;]*;/g, '');

function inject(scope, src) {
  const css = sass.compileString(`${mixins}\n${scope} { ${unuse(unglobal(styleOf(src)))} }`).css;
  const el = document.createElement('style');
  el.dataset.kit = scope;
  el.textContent = css;
  document.head.append(el);
}

inject('.kit-app', appSrc);
inject('.kit-list', listSrc);

export const APP = 'kit-app';
export const LIST = 'kit-list';
