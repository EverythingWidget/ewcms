const OPEN_TAG = /^<([a-zA-Z][\w:-]*)(\s[\s\S]*?)?(\s*\/?)>/;
const CLASS_ATTR = /\bclass="([^"]*)"/;
const STYLE_ATTR = /\bstyle="([^"]*)"/;

function joinStyle(a, b) {
  const left = a.replace(/;+\s*$/, '');
  const right = b.replace(/^\s*;+/, '');
  return left && right ? `${left};${right}` : left || right;
}

export function withRootAttrs(markup, { cls = '', style = '', attrs = '' } = {}) {
  const trimmed = typeof markup === 'string' ? markup.trim() : '';
  const cleanCls = cls.trim();
  const cleanStyle = style.trim();
  if (!trimmed) {
    return `<div${cleanCls ? ` class="${cleanCls}"` : ''}${cleanStyle ? ` style="${cleanStyle}"` : ''}${attrs}></div>`;
  }
  const match = OPEN_TAG.exec(trimmed);
  if (!match) return trimmed;
  let tagAttrs = (match[2] || '').replace(/\s+$/, '');
  if (cleanCls) {
    if (CLASS_ATTR.test(tagAttrs)) {
      tagAttrs = tagAttrs.replace(
        CLASS_ATTR,
        (_, existing) => `class="${cleanCls}${existing ? ` ${existing}` : ''}"`,
      );
    } else {
      tagAttrs = ` class="${cleanCls}"${tagAttrs}`;
    }
  }
  if (cleanStyle) {
    if (STYLE_ATTR.test(tagAttrs)) {
      tagAttrs = tagAttrs.replace(
        STYLE_ATTR,
        (_, existing) => `style="${joinStyle(cleanStyle, existing)}"`,
      );
    } else {
      tagAttrs = `${tagAttrs} style="${cleanStyle}"`;
    }
  }
  if (attrs) tagAttrs = `${tagAttrs}${attrs}`;
  const close = match[3].includes('/') ? ' /' : '';
  return `<${match[1]}${tagAttrs}${close}>${trimmed.slice(match[0].length)}`;
}
