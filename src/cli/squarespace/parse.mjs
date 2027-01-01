const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);
const RAW = new Set(['script', 'style', 'textarea']);
const FILE_EXT =
  /\.(jpe?g|png|gif|webp|svg|ico|pdf|xml|zip|rar|7z|gz|tgz|mp[34]|mov|avi|webm|css|js|json|txt|docx?|xlsx?|pptx?|woff2?|ttf|eot)$/i;

export function decodeEntities(text) {
  return String(text ?? '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(raw))) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

export function parseHtml(html) {
  const root = { type: 'root', tag: '', attrs: {}, children: [], parent: null };
  const stack = [root];
  const src = String(html ?? '');
  let i = 0;
  const pushText = (text) => {
    if (!text) return;
    stack[stack.length - 1].children.push({ type: 'text', text, parent: stack[stack.length - 1] });
  };
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src[i] !== '<') {
      const next = src.indexOf('<', i);
      const chunk = src.slice(i, next < 0 ? src.length : next);
      pushText(chunk);
      i = next < 0 ? src.length : next;
      continue;
    }
    if (src.startsWith('<!', i) || src.startsWith('<?', i)) {
      const end = src.indexOf('>', i);
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    const close = src[i + 1] === '/';
    const start = i + (close ? 2 : 1);
    const nameMatch = /^[A-Za-z][A-Za-z0-9:-]*/.exec(src.slice(start));
    if (!nameMatch) {
      pushText('<');
      i += 1;
      continue;
    }
    const tag = nameMatch[0].toLowerCase();
    let j = start + nameMatch[0].length;
    let quote = '';
    while (j < src.length) {
      const c = src[j];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j += 1;
    }
    const raw = src.slice(start + nameMatch[0].length, j);
    i = j < src.length ? j + 1 : src.length;
    if (close) {
      for (let s = stack.length - 1; s > 0; s--) {
        if (stack[s].tag === tag) {
          stack.length = s;
          break;
        }
      }
      continue;
    }
    const self = /\/\s*$/.test(raw) || VOID.has(tag);
    const node = {
      type: 'element',
      tag,
      attrs: parseAttrs(raw.replace(/\/\s*$/, '')),
      children: [],
      parent: stack[stack.length - 1],
    };
    stack[stack.length - 1].children.push(node);
    if (self) continue;
    stack.push(node);
    if (RAW.has(tag)) {
      const endTag = `</${tag}`;
      const end = src.toLowerCase().indexOf(endTag, i);
      const text = src.slice(i, end < 0 ? src.length : end);
      if (text) node.children.push({ type: 'text', text, parent: node });
      if (end < 0) {
        i = src.length;
        stack.pop();
      } else {
        const gt = src.indexOf('>', end);
        i = gt < 0 ? src.length : gt + 1;
        stack.pop();
      }
    }
  }
  return root;
}

function classList(node) {
  return String(node.attrs?.class || '')
    .split(/\s+/)
    .filter(Boolean);
}

function hasClass(node, name) {
  return classList(node).includes(name);
}

function attr(node, name) {
  return node?.attrs?.[name] ?? '';
}

function walk(node, fn) {
  fn(node);
  for (const child of node.children || []) walk(child, fn);
}

function elements(root) {
  const out = [];
  walk(root, (n) => {
    if (n.type === 'element') out.push(n);
  });
  return out;
}

function textOf(node) {
  if (!node) return '';
  if (node.type === 'text') return decodeEntities(node.text);
  return (node.children || []).map(textOf).join('');
}

function innerHtml(node) {
  return (node.children || [])
    .map((child) => {
      if (child.type === 'text') return child.text;
      const attrs = Object.entries(child.attrs || {})
        .map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`)
        .join('');
      if (VOID.has(child.tag)) return `<${child.tag}${attrs}>`;
      return `<${child.tag}${attrs}>${innerHtml(child)}</${child.tag}>`;
    })
    .join('');
}

function matchesSimple(node, sel) {
  if (node.type !== 'element') return false;
  const parts = sel.match(/(^[a-zA-Z][\w:-]*)|(#[\w:-]+)|(\.[\w:-]+)|(\[[^\]]+\])/g) || [];
  if (!parts.length) return false;
  for (const part of parts) {
    if (part[0] === '#') {
      if (attr(node, 'id') !== part.slice(1)) return false;
    } else if (part[0] === '.') {
      if (!hasClass(node, part.slice(1))) return false;
    } else if (part[0] === '[') {
      const m = /^\[([^\s\]=*^$]+)(?:([*^$]?=)(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]$/.exec(part);
      if (!m) return false;
      const value = attr(node, m[1].toLowerCase());
      if (!m[2]) {
        if (!(m[1].toLowerCase() in (node.attrs || {}))) return false;
      } else {
        const want = decodeEntities(m[3] ?? m[4] ?? m[5] ?? '');
        if (m[2] === '=' && value !== want) return false;
        if (m[2] === '^=' && !value.startsWith(want)) return false;
        if (m[2] === '*=' && !value.includes(want)) return false;
        if (m[2] === '$=' && !value.endsWith(want)) return false;
      }
    } else if (node.tag !== part.toLowerCase()) return false;
  }
  return true;
}

function ancestors(node) {
  const out = [];
  let cur = node.parent;
  while (cur) {
    out.push(cur);
    cur = cur.parent;
  }
  return out;
}

export function queryAll(root, selector) {
  const groups = String(selector)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const found = [];
  const seen = new Set();
  for (const group of groups) {
    const steps = group.split(/\s+/).filter(Boolean);
    for (const node of elements(root)) {
      if (!matchesSimple(node, steps[steps.length - 1])) continue;
      let ok = true;
      let from = node;
      for (let s = steps.length - 2; s >= 0; s--) {
        const hit = ancestors(from).find((a) => matchesSimple(a, steps[s]));
        if (!hit) {
          ok = false;
          break;
        }
        from = hit;
      }
      if (ok && !seen.has(node)) {
        seen.add(node);
        found.push(node);
      }
    }
  }
  return found;
}

export function queryOne(root, selector) {
  return queryAll(root, selector)[0] || null;
}

function closest(node, pred) {
  let cur = node;
  while (cur) {
    if (cur.type === 'element' && pred(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}

export function parseJsonAttr(node, name) {
  const raw = attr(node, name);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(decodeEntities(raw));
    } catch {
      return null;
    }
  }
}

export function hostKey(hostname) {
  return String(hostname || '')
    .replace(/^www\./i, '')
    .toLowerCase();
}

export function sameHost(a, b) {
  try {
    return hostKey(new URL(a).hostname) === hostKey(new URL(b).hostname);
  } catch {
    return false;
  }
}

export function normalizePath(pathname) {
  let path = String(pathname || '/');
  try {
    path = decodeURI(path);
  } catch {
    // keep encoded
  }
  if (!path.startsWith('/')) path = `/${path}`;
  if (path !== '/' && !path.endsWith('/')) path += '/';
  return path.replace(/\/{2,}/g, '/');
}

export function isFilePath(pathname) {
  const last = String(pathname || '')
    .split('/')
    .filter(Boolean)
    .pop();
  return Boolean(last && FILE_EXT.test(last));
}

export function resolveUrl(href, base) {
  if (!href) return null;
  const trimmed = String(href).trim();
  if (
    !trimmed ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  )
    return null;
  try {
    return new URL(trimmed, base);
  } catch {
    return null;
  }
}

export function normalizeLink(href, pageUrl, baseUrl) {
  const url = resolveUrl(href, pageUrl);
  if (!url) return href || '';
  if (!sameHost(url.href, baseUrl)) return url.href;
  const path = normalizePath(url.pathname);
  const pagePath = normalizePath(new URL(pageUrl).pathname);
  if (url.hash && path === pagePath) return `${path}${url.hash}`;
  return path;
}

export function isSquarespace(html) {
  return /squarespace/i.test(html);
}

export function isVersion71(root) {
  if (queryAll(root, '.fe-block').length) return true;
  if (queryAll(root, '.gallery-section').length) return true;
  return queryAll(root, 'section[data-section-id]').some((n) => attr(n, 'data-sqsp-section'));
}

export function isVersion70(root) {
  return Boolean(
    queryOne(root, '#sections .sqs-layout') ||
    queryOne(root, '.sqs-row') ||
    queryOne(root, '.Index-page'),
  );
}

export function parseSitemap(xml, baseUrl) {
  const locs = [];
  for (const m of String(xml).matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)) {
    const url = resolveUrl(decodeEntities(m[1].trim()), baseUrl);
    if (url && sameHost(url.href, baseUrl) && !isFilePath(url.pathname))
      locs.push(normalizePath(url.pathname));
  }
  return [...new Set(locs)];
}

function seoFrom(root) {
  const meta = (sel) => attr(queryOne(root, sel), 'content');
  return {
    title: textOf(queryOne(root, 'title')).trim(),
    description: meta('meta[name="description"]'),
    ogTitle: meta('meta[property="og:title"]'),
    ogDescription: meta('meta[property="og:description"]'),
    ogImage: meta('meta[property="og:image"]'),
    canonical: attr(queryOne(root, 'link[rel="canonical"]'), 'href'),
    robots: meta('meta[name="robots"]'),
  };
}

function styleText(root) {
  return queryAll(root, 'style')
    .map((n) => textOf(n))
    .join('\n');
}

function extractMediaBlocks(css) {
  const desktop = [];
  let rest = '';
  let i = 0;
  const re = /@media\s*\(\s*min-width:\s*768px\s*\)\s*\{/gi;
  let m;
  while ((m = re.exec(css))) {
    rest += css.slice(i, m.index);
    let depth = 1;
    let j = m.index + m[0].length;
    while (j < css.length && depth) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    desktop.push(css.slice(m.index + m[0].length, j - 1));
    i = j;
    re.lastIndex = j;
  }
  rest += css.slice(i);
  return { desktop: desktop.join('\n'), phone: rest };
}

function gridAreaOf(css, id) {
  const re = new RegExp(
    `\\.fe-block-${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{[^}]*grid-area:\\s*([^;]+);`,
    'i',
  );
  const m = re.exec(css);
  if (!m) return null;
  const parts = m[1]
    .trim()
    .split('/')
    .map((p) => p.trim());
  if (parts.length < 4) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [rowStart, colStart, rowEnd, colEnd] = nums;
  return {
    col: colStart - 1,
    span: colEnd - colStart,
    row: rowStart,
    rows: rowEnd - rowStart,
  };
}

function columnCount(css, sectionId, fallback) {
  const re = new RegExp(
    `\\.fe-${sectionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{[^}]*repeat\\(\\s*(\\d+)`,
    'i',
  );
  const m = re.exec(css);
  return m ? Number(m[1]) : fallback;
}

function rowCount(css, sectionId) {
  const re = new RegExp(
    `\\.fe-${sectionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{[^}]*grid-template-rows:\\s*repeat\\(\\s*(\\d+)`,
    'i',
  );
  const m = re.exec(css);
  return m ? Number(m[1]) : 0;
}

export function parseGrid(html, sectionId) {
  const { desktop, phone } = extractMediaBlocks(styleText(parseHtml(html)));
  return {
    desktop: { columns: columnCount(desktop, sectionId, 24), rows: rowCount(desktop, sectionId) },
    phone: { columns: columnCount(phone, sectionId, 8), rows: rowCount(phone, sectionId) },
    areas: { desktop, phone },
  };
}

function blockIdOf(block) {
  const wrap = closest(block, (n) => classList(n).some((c) => c.startsWith('fe-block-')));
  if (!wrap) return attr(block, 'id').replace(/^block-/, '');
  const cls = classList(wrap).find((c) => c.startsWith('fe-block-') && c !== 'fe-block');
  return cls ? cls.slice('fe-block-'.length) : attr(block, 'id').replace(/^block-/, '');
}

function nestedBlock(block) {
  return Boolean(closest(block.parent, (n) => hasClass(n, 'sqs-block')));
}

function sqsSizeOf(node) {
  const cls = classList(node).find((c) => c.startsWith('sqsrte-'));
  return cls ? cls.slice('sqsrte-'.length) : '';
}

function alignOf(node) {
  const style = attr(node, 'style');
  const m = /text-align:\s*([a-z]+)/i.exec(style);
  if (!m) return '';
  const align = m[1].toLowerCase();
  return align === 'left' ? '' : align;
}

function mergeRun(runs, run) {
  const last = runs[runs.length - 1];
  if (
    last &&
    last.t != null &&
    run.t != null &&
    Boolean(last.bold) === Boolean(run.bold) &&
    Boolean(last.italic) === Boolean(run.italic) &&
    Boolean(last.underline) === Boolean(run.underline) &&
    Boolean(last.strike) === Boolean(run.strike) &&
    (last.href || '') === (run.href || '') &&
    Boolean(last.newTab) === Boolean(run.newTab)
  ) {
    last.t += run.t;
    return;
  }
  runs.push(run);
}

function collectRuns(node, pageUrl, baseUrl, marks, runs) {
  if (node.type === 'text') {
    const t = decodeEntities(node.text).replace(/\u00a0/g, ' ');
    if (!t) return;
    const run = { t };
    if (marks.bold) run.bold = true;
    if (marks.italic) run.italic = true;
    if (marks.underline) run.underline = true;
    if (marks.strike) run.strike = true;
    if (marks.href) run.href = marks.href;
    if (marks.newTab) run.newTab = true;
    mergeRun(runs, run);
    return;
  }
  if (node.type !== 'element') return;
  if (node.tag === 'br') {
    runs.push({ br: true });
    return;
  }
  const next = { ...marks };
  if (node.tag === 'strong' || node.tag === 'b') next.bold = true;
  if (node.tag === 'em' || node.tag === 'i') next.italic = true;
  if (node.tag === 'u') next.underline = true;
  if (node.tag === 's' || node.tag === 'strike' || node.tag === 'del') next.strike = true;
  if (node.tag === 'a') {
    next.href = normalizeLink(attr(node, 'href'), pageUrl, baseUrl);
    if (attr(node, 'target') === '_blank') next.newTab = true;
  }
  for (const child of node.children) collectRuns(child, pageUrl, baseUrl, next, runs);
}

function lineFrom(node, pageUrl, baseUrl, list) {
  const runs = [];
  collectRuns(node, pageUrl, baseUrl, {}, runs);
  const text = runs
    .map((r) => (r.br ? '\n' : r.t || ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  const line = { tag: node.tag, text, runs };
  const size = sqsSizeOf(node);
  if (size) line.sqsSize = size;
  const align = alignOf(node);
  if (align) line.align = align;
  if (list) line.list = list;
  return line;
}

export function parseLines(container, pageUrl, baseUrl) {
  const lines = [];
  const visit = (node, list) => {
    if (node.type !== 'element') return;
    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(node.tag)) {
      lines.push(lineFrom(node, pageUrl, baseUrl, list));
      return;
    }
    if (node.tag === 'li') {
      lines.push(lineFrom(node, pageUrl, baseUrl, list || 'ul'));
      return;
    }
    const nextList = node.tag === 'ul' || node.tag === 'ol' ? node.tag : list;
    for (const child of node.children) visit(child, nextList);
  };
  if (container) visit(container, '');
  if (!lines.length && container) {
    const text = textOf(container).replace(/\s+/g, ' ').trim();
    if (text) lines.push({ tag: 'p', text, runs: [{ t: text }] });
  }
  return lines;
}

function imageSource(img) {
  return attr(img, 'data-src') || attr(img, 'data-image') || attr(img, 'src');
}

function parseImageBlock(block, pageUrl, baseUrl) {
  const img = queryOne(block, 'img');
  const wrap = closest(block, (n) => n.tag === 'a') || queryOne(block, 'a');
  const captionNode =
    queryOne(block, '.image-caption') ||
    queryOne(block, 'figcaption') ||
    queryOne(block, '.sqs-image-caption');
  return {
    kind: 'image',
    source: imageSource(img) || '',
    alt: attr(img, 'alt'),
    dimensions: attr(img, 'data-image-dimensions'),
    focalPoint:
      attr(img, 'data-image-focal-point') ||
      attr(queryOne(block, '[data-media-focal-point]'), 'data-media-focal-point'),
    link: wrap && wrap !== block ? normalizeLink(attr(wrap, 'href'), pageUrl, baseUrl) : '',
    caption: captionNode ? textOf(captionNode).replace(/\s+/g, ' ').trim() : '',
  };
}

function parseButtonBlock(block, pageUrl, baseUrl) {
  const buttons = queryAll(block, 'a, button').map((el) => {
    const cls = classList(el).find((c) => c.startsWith('sqs-button-element--'));
    const sizeCls = classList(el).find((c) => c.startsWith('sqs-block-button-element--'));
    return {
      label: textOf(el).replace(/\s+/g, ' ').trim(),
      href: normalizeLink(attr(el, 'href'), pageUrl, baseUrl),
      newTab: attr(el, 'target') === '_blank',
      variant: cls ? cls.slice('sqs-button-element--'.length) : '',
      size:
        attr(el, 'data-button-size') ||
        (sizeCls ? sizeCls.slice('sqs-block-button-element--'.length) : ''),
    };
  });
  return { kind: 'button', buttons };
}

function looksLikePrice(cell) {
  return /(?:€|\$|£|¥)\s*\d|\d+[.,]\d{2}\s*(?:€|\$|£)|(?:EUR|USD|GBP)\s*\d/i.test(cell);
}

function parseCodeBlock(block) {
  const cloneKids = (block.children || []).filter(
    (n) => !(n.type === 'element' && n.tag === 'style'),
  );
  const html = cloneKids
    .map((child) => {
      if (child.type === 'text') return child.text;
      if (child.tag === 'style') return '';
      const attrs = Object.entries(child.attrs || {})
        .map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`)
        .join('');
      return `<${child.tag}${attrs}>${innerHtml(child)}</${child.tag}>`;
    })
    .join('')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  const table = [];
  for (const row of queryAll(block, 'tr')) {
    table.push({
      cells: queryAll(row, 'th, td').map((c) => textOf(c).replace(/\s+/g, ' ').trim()),
    });
  }
  const rec = {
    kind: 'code',
    html,
    text: textOf(block).replace(/\s+/g, ' ').trim(),
    hasScript: Boolean(queryOne(block, 'script') || queryOne(block, 'iframe')),
    table,
  };
  if (table.some((row) => row.cells.some(looksLikePrice))) rec.priceTable = true;
  return rec;
}

function parseMapBlock(block) {
  const data =
    parseJsonAttr(block, 'data-map-options') || parseJsonAttr(block, 'data-block-json') || {};
  const loc = data.location || data;
  return {
    kind: 'map',
    map: {
      mapLat: data.mapLat ?? loc.mapLat ?? null,
      mapLng: data.mapLng ?? loc.mapLng ?? null,
      location: data.location ?? loc.addressTitle ?? loc.location ?? '',
      address: data.address ?? loc.addressLine1 ?? loc.address ?? '',
    },
  };
}

function parseSocialBlock(block, pageUrl, baseUrl) {
  return {
    kind: 'social-links',
    links: queryAll(block, 'a').map((a) => ({
      href: normalizeLink(attr(a, 'href'), pageUrl, baseUrl) || attr(a, 'href'),
      label: attr(a, 'aria-label') || textOf(a).replace(/\s+/g, ' ').trim(),
    })),
  };
}

function parseFormBlock(block) {
  const fields = queryAll(block, 'label, .title, .form-item .title, legend')
    .map((n) => textOf(n).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return { kind: 'form', fields: [...new Set(fields)] };
}

function parseVideoBlock(block) {
  const iframe = queryOne(block, 'iframe');
  const data =
    attr(block, 'data-url') ||
    attr(queryOne(block, '[data-html]'), 'data-html') ||
    attr(iframe, 'src') ||
    '';
  return { kind: 'video', url: data };
}

function parseAccordionBlock(block, pageUrl, baseUrl) {
  const items = [];
  const nodes = queryAll(block, '.accordion-item, li');
  for (const item of nodes) {
    const titleNode =
      queryOne(item, '.accordion-item__title') ||
      queryOne(item, '.accordion-title') ||
      queryOne(item, 'button') ||
      queryOne(item, 'h3');
    const body =
      queryOne(item, '.accordion-item__description') ||
      queryOne(item, '.accordion-content') ||
      item;
    items.push({
      title: titleNode ? textOf(titleNode).replace(/\s+/g, ' ').trim() : '',
      lines: parseLines(body, pageUrl, baseUrl),
    });
  }
  return { kind: 'accordion', items };
}

function blockKind(block) {
  const named = attr(block, 'data-sqsp-block');
  if (named) return named;
  const cls = classList(block);
  if (cls.includes('html-block') || cls.includes('sqs-block-html')) return 'html';
  if (cls.includes('image-block') || cls.includes('sqs-block-image')) return 'image';
  if (cls.includes('button-block') || cls.includes('sqs-block-button')) return 'button';
  if (cls.includes('code-block') || cls.includes('sqs-block-code')) return 'code';
  if (cls.includes('horizontalrule-block') || cls.includes('sqs-block-horizontalrule'))
    return 'horizontalrule';
  if (cls.includes('spacer-block') || cls.includes('sqs-block-spacer')) return 'spacer';
  if (cls.includes('map-block') || cls.includes('sqs-block-map')) return 'map';
  if (cls.includes('socialaccountlinks-block') || cls.includes('sqs-block-socialaccountlinks'))
    return 'social-links';
  if (cls.includes('form-block') || cls.includes('sqs-block-form')) return 'form';
  if (cls.includes('video-block') || cls.includes('sqs-block-video')) return 'video';
  if (cls.includes('accordion-block') || cls.includes('sqs-block-accordion')) return 'accordion';
  return '';
}

function parseBlock(block, pageUrl, baseUrl, grid) {
  const id = blockIdOf(block);
  const kind = blockKind(block);
  let rec;
  if (kind === 'html' || kind === 'text') {
    const content = queryOne(block, '.sqs-html-content') || block;
    rec = { kind: 'text', lines: parseLines(content, pageUrl, baseUrl) };
  } else if (kind === 'image') rec = parseImageBlock(block, pageUrl, baseUrl);
  else if (kind === 'button') rec = parseButtonBlock(block, pageUrl, baseUrl);
  else if (kind === 'code') rec = parseCodeBlock(block);
  else if (kind === 'horizontalrule' || kind === 'line') rec = { kind: 'line' };
  else if (kind === 'spacer') rec = { kind: 'spacer' };
  else if (kind === 'map') rec = parseMapBlock(block);
  else if (kind === 'socialaccountlinks' || kind === 'social-links')
    rec = parseSocialBlock(block, pageUrl, baseUrl);
  else if (kind === 'form') rec = parseFormBlock(block);
  else if (kind === 'video') rec = parseVideoBlock(block);
  else if (kind === 'accordion') rec = parseAccordionBlock(block, pageUrl, baseUrl);
  else {
    rec = {
      kind: kind || 'unknown',
      text: textOf(block).replace(/\s+/g, ' ').trim().slice(0, 500),
    };
    const iframe = queryOne(block, 'iframe');
    if (iframe) rec.iframe = attr(iframe, 'src');
  }
  rec.id = id;
  if (grid) {
    const desktop = gridAreaOf(grid.areas.desktop, id);
    const phone = gridAreaOf(grid.areas.phone, id);
    if (desktop || phone) rec.grid = { desktop, phone };
  }
  return rec;
}

function parseListSection(section, pageUrl, baseUrl) {
  const list = queryOne(section, '[data-controller^="UserItemsList"]');
  const ctx = parseJsonAttr(list, 'data-current-context') || {};
  const controller = attr(list, 'data-controller');
  const items = (ctx.userItems || []).map((item) => {
    const rec = {
      title: item.title || '',
      lines: parseLines(parseHtml(item.description || ''), pageUrl, baseUrl),
    };
    if (item.image?.assetUrl) {
      rec.image = {
        source: item.image.assetUrl,
        alt: item.imageAltText || item.image.filename || '',
        dimensions: item.image.originalSize || item.image.systemDataVariants || '',
      };
    }
    if (item.button?.buttonText) {
      rec.button = {
        label: item.button.buttonText,
        href: normalizeLink(item.button.buttonLink, pageUrl, baseUrl),
        newTab: Boolean(item.button.buttonNewWindow),
      };
    }
    return rec;
  });
  const block = {
    kind: 'list',
    layout: /Carousel/i.test(controller) ? 'carousel' : 'grid',
    title: parseLines(parseHtml(ctx.sectionTitle || ''), pageUrl, baseUrl),
    items,
  };
  if (ctx.isSectionButtonEnabled && ctx.sectionButton) {
    block.button = {
      label: ctx.sectionButton.buttonText || '',
      href: normalizeLink(ctx.sectionButton.buttonLink, pageUrl, baseUrl),
      newTab: Boolean(ctx.sectionButton.buttonNewWindow),
    };
  } else block.button = null;
  return block;
}

function parseGallerySection(section) {
  const images = [];
  const seen = new Set();
  for (const img of queryAll(section, 'img')) {
    const source = imageSource(img);
    if (!source || seen.has(source)) continue;
    seen.add(source);
    images.push({
      source,
      alt: attr(img, 'alt'),
      dimensions: attr(img, 'data-image-dimensions'),
    });
  }
  return { kind: 'gallery', images };
}

function backgroundOf(section) {
  const styles = parseJsonAttr(section, 'data-current-styles') || {};
  const img = queryOne(section, '.section-background img');
  const image = styles.backgroundImage?.assetUrl || imageSource(img) || '';
  if (!image && styles.imageOverlayOpacity == null) return null;
  return {
    image,
    filename: styles.backgroundImage?.filename || '',
    overlayOpacity: styles.imageOverlayOpacity ?? null,
  };
}

function dividerOf(section) {
  const ctx = parseJsonAttr(section, 'data-current-context') || {};
  const divider = ctx.divider;
  if (!divider?.enabled) return null;
  return {
    type: divider.type || '',
    height: divider.height ?? null,
    width: divider.width ?? null,
  };
}

function parseSection(section, pageUrl, baseUrl, html) {
  const id = attr(section, 'data-section-id');
  const type =
    attr(section, 'data-sqsp-section') || (hasClass(section, 'gallery-section') ? 'gallery' : '');
  const styles = parseJsonAttr(section, 'data-current-styles') || {};
  const grid = parseGrid(html, id);
  let blocks;
  if (queryOne(section, '[data-controller^="UserItemsList"]')) {
    blocks = [parseListSection(section, pageUrl, baseUrl)];
  } else if (hasClass(section, 'gallery-section') || type === 'gallery') {
    blocks = [parseGallerySection(section)];
  } else {
    blocks = queryAll(section, '.sqs-block')
      .filter((b) => !nestedBlock(b))
      .map((b) => parseBlock(b, pageUrl, baseUrl, grid));
  }
  return {
    id,
    type,
    theme: attr(section, 'data-section-theme'),
    height: styles.sectionHeight || '',
    contentWidth: styles.contentWidth || '',
    background: backgroundOf(section),
    divider: dividerOf(section),
    animation: attr(section, 'data-animation') || styles.sectionAnimation || '',
    grid: {
      desktop: grid.desktop,
      phone: grid.phone,
    },
    blocks,
  };
}

function menuFrom(header, pageUrl, baseUrl) {
  const nav = queryOne(header, '.header-nav-list') || queryOne(header, 'nav');
  if (!nav) return [];
  const items = [];
  const childHrefs = new Set();
  for (const folder of queryAll(nav, '.header-nav-item--folder, .header-nav-folder')) {
    for (const a of queryAll(folder, 'a'))
      childHrefs.add(normalizeLink(attr(a, 'href'), pageUrl, baseUrl));
  }
  const nodes = queryAll(nav, '.header-nav-item');
  for (const item of nodes) {
    if (closest(item.parent, (n) => hasClass(n, 'header-nav-folder-content'))) continue;
    if (hasClass(item, 'header-nav-item--folder') || queryOne(item, '.header-nav-folder-content')) {
      const label = textOf(queryOne(item, '.header-nav-folder-title-text') || item)
        .replace(/\s+/g, ' ')
        .trim();
      const children = queryAll(
        item,
        '.header-nav-folder-item a, .header-nav-folder-content a',
      ).map((a) => ({
        label: textOf(a).replace(/\s+/g, ' ').trim(),
        href: normalizeLink(attr(a, 'href'), pageUrl, baseUrl),
      }));
      items.push({ label, folder: true, children });
      continue;
    }
    const a = queryOne(item, 'a');
    if (!a) continue;
    const href = normalizeLink(attr(a, 'href'), pageUrl, baseUrl);
    if (
      childHrefs.has(href) &&
      items.some((it) => it.folder && it.children.some((c) => c.href === href))
    )
      continue;
    items.push({ label: textOf(a).replace(/\s+/g, ' ').trim(), href });
  }
  return items;
}

export function parseHeader(root, pageUrl, baseUrl) {
  const header = queryOne(root, 'header');
  if (!header) return null;
  const styles = parseJsonAttr(header, 'data-current-styles') || {};
  const logoImg = queryOne(header, '.header-title-logo img, img');
  const social = queryAll(header, '.header-actions-action--social a, .header-icon').map((a) => ({
    href: attr(a, 'href'),
    label: attr(a, 'aria-label') || textOf(a).replace(/\s+/g, ' ').trim(),
  }));
  const ctaEl = queryOne(header, '.header-actions-action--cta a');
  const phone =
    classList(header).find((c) => c.startsWith('header-mobile-layout-')) ||
    classList(queryOne(header, '[class*="header-mobile-layout-"]') || header).find((c) =>
      c.startsWith('header-mobile-layout-'),
    );
  const iconNode = queryOne(root, '[class*="header-menu-icon-"]');
  const icon = iconNode ? classList(iconNode).find((c) => c.startsWith('header-menu-icon-')) : '';
  return {
    layout: styles.layout || '',
    style: styles.headerStyle || '',
    logo: logoImg ? imageSource(logoImg) : '',
    menu: menuFrom(header, pageUrl, baseUrl),
    social,
    showSocial: Boolean(styles.showSocial),
    cta: ctaEl
      ? {
          label: textOf(ctaEl).replace(/\s+/g, ' ').trim(),
          href: attr(ctaEl, 'href'),
          newTab: attr(ctaEl, 'target') === '_blank',
        }
      : styles.action
        ? {
            label: styles.action.buttonText || '',
            href: styles.action.href || '',
            newTab: Boolean(styles.action.newWindow),
          }
        : null,
    phoneLayout: phone
      ? phone.replace(/^header-mobile-layout-/, '')
      : styles.mobileOptions?.layout || '',
    phoneMenuIcon: icon ? icon.replace(/^header-menu-icon-/, '') : '',
    border: styles.borderOptions || null,
    dropShadow: styles.dropShadowOptions || null,
  };
}

function blogOf(root) {
  const item =
    queryOne(root, '[data-sqsp-section="blog-item"]') || queryOne(root, '.blog-item-wrapper');
  if (!item) return null;
  const title = textOf(
    queryOne(root, '.blog-item-title, h1.entry-title, .entry-title') || queryOne(root, 'h1'),
  )
    .replace(/\s+/g, ' ')
    .trim();
  const date =
    attr(queryOne(root, 'time'), 'datetime') ||
    textOf(queryOne(root, 'time, .blog-date, .entry-date')).trim();
  const categories = queryAll(root, '.blog-categories a, .entry-categories a').map((a) =>
    textOf(a).trim(),
  );
  const tags = queryAll(root, '.blog-tags a, .entry-tags a').map((a) => textOf(a).trim());
  return { title, date, categories, tags };
}

export function extractLinks(root, pageUrl, baseUrl) {
  const links = [];
  for (const a of queryAll(root, 'a[href]')) {
    const href = attr(a, 'href');
    const url = resolveUrl(href, pageUrl);
    if (!url || !sameHost(url.href, baseUrl)) continue;
    if (isFilePath(url.pathname)) continue;
    links.push(normalizePath(url.pathname));
  }
  return [...new Set(links)];
}

export function extractDownloads(root, pageUrl, baseUrl) {
  const files = [];
  for (const a of queryAll(root, 'a[href]')) {
    const url = resolveUrl(attr(a, 'href'), pageUrl);
    if (!url || !sameHost(url.href, baseUrl)) continue;
    if (url.pathname.startsWith('/s/') || isFilePath(url.pathname)) files.push(url.href);
  }
  return [...new Set(files)];
}

export function extractEmbeds(html, root) {
  const thirdParty = [];
  const add = (what, src, id, company) => {
    const rec = { what, src: src || '', id: id || '' };
    if (company) rec.company = company;
    if (!thirdParty.some((t) => t.what === rec.what && t.src === rec.src && t.id === rec.id))
      thirdParty.push(rec);
  };
  const text = String(html);
  for (const m of text.matchAll(/googletagmanager\.com\/gtm\.js\?id=([A-Z0-9-]+)/gi))
    add('Google Tag Manager', m[0], m[1]);
  for (const m of text.matchAll(/googletagmanager\.com\/gtag\/js\?id=([A-Z0-9-]+)/gi))
    add(m[1].startsWith('AW-') ? 'Google Ads' : 'Google Analytics', m[0], m[1]);
  for (const m of text.matchAll(/GTM-[A-Z0-9]+/g)) add('Google Tag Manager', '', m[0]);
  const salon = queryOne(root, '.salonized-booking, [data-company]');
  if (salon || /salonized/i.test(text))
    add(
      'Salonized booking',
      attr(queryOne(root, 'script[src*="salonized"]'), 'src'),
      '',
      attr(salon, 'data-company'),
    );
  if (/gtranslate/i.test(text))
    add('GTranslate', attr(queryOne(root, 'script[src*="gtranslate"]'), 'src'), '');
  if (/fbq\(|facebook\.net\/.*fbevents|connect\.facebook\.net/i.test(text))
    add('Meta pixel', '', (text.match(/fbq\(\s*'init'\s*,\s*'(\d+)'/) || [])[1] || '');
  if (/clarity\.ms|microsoft.?clarity/i.test(text)) add('Microsoft Clarity', '', '');
  if (/hotjar/i.test(text)) add('Hotjar', '', '');
  const trackingIds = [...new Set(text.match(/\b(?:GTM|G|AW)-[A-Z0-9]+\b/g) || [])];
  return { thirdParty, trackingIds };
}

export function collectImageUrls(root, extras = []) {
  const urls = [];
  const add = (src) => {
    if (src) urls.push(src);
  };
  for (const img of queryAll(root, 'img')) add(imageSource(img));
  for (const extra of extras) add(extra);
  return urls;
}

export function parsePage(html, pageUrl, baseUrl) {
  const root = parseHtml(html);
  const main = queryOne(root, 'main') || root;
  const footerRoot = queryOne(root, '#footer-sections');
  const sections = queryAll(main, 'section[data-section-id]').map((s) =>
    parseSection(s, pageUrl, baseUrl, html),
  );
  const footer = footerRoot
    ? queryAll(footerRoot, 'section[data-section-id]').map((s) =>
        parseSection(s, pageUrl, baseUrl, html),
      )
    : [];
  const page = {
    seo: seoFrom(root),
    sections,
    footer,
    links: extractLinks(root, pageUrl, baseUrl),
    downloads: extractDownloads(root, pageUrl, baseUrl),
    images: collectImageUrls(root),
  };
  const blog = blogOf(root);
  if (blog) page.blog = blog;
  return { root, page };
}

export function parseSiteJson(data, homeSeo) {
  const website = data?.website || {};
  const settings = data?.websiteSettings || {};
  return {
    siteTitle: website.siteTitle || '',
    siteDescription: website.siteDescription || homeSeo?.description || '',
    language: website.language || '',
    location: website.location || null,
    socialAccounts: website.socialAccounts || [],
    logoImageUrl: website.logoImageUrl || '',
    businessHours: website.businessHours || settings.businessHours || null,
  };
}

export function pageSlug(path) {
  if (path === '/') return 'index';
  return (
    String(path)
      .replace(/^\/|\/$/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'page'
  );
}

export function systemMark(path) {
  if (path === '/404/') return '404';
  const decoded = path;
  if (/^\/blog\/tag\//i.test(decoded) || /^\/blog\/tag\//i.test(encodeURI(path))) return 'tag';
  if (/^\/blog\/category\//i.test(decoded)) return 'category';
  try {
    const raw = decodeURIComponent(path);
    if (/^\/blog\/tag\//i.test(raw)) return 'tag';
    if (/^\/blog\/category\//i.test(raw)) return 'category';
  } catch {
    // keep
  }
  return '';
}
