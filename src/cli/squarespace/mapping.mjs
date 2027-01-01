export const MAPPING = [
  { from: 'text', to: 'text' },
  { from: 'image', to: 'image' },
  { from: 'button', to: 'button' },
  { from: 'code-price', to: 'list' },
  { from: 'code-iframe', to: 'embed' },
  { from: 'code-script', to: 'note' },
  { from: 'code-other', to: 'text' },
  { from: 'code-table', to: 'table' },
  { from: 'list', to: 'list' },
  { from: 'gallery', to: 'list' },
  { from: 'map', to: 'map' },
  { from: 'social-links', to: 'social-icons' },
  { from: 'video', to: 'video' },
  { from: 'accordion', to: 'text' },
  { from: 'line', to: 'divider' },
  { from: 'spacer', to: 'none' },
  { from: 'form', to: 'note' },
  { from: 'unknown', to: 'note' },
];

const THEME_ROLE = {
  bright: 'dark',
  dark: 'dark',
  black: 'darkest',
  'black-bold': 'darkest',
  'bright-inverse': 'accent',
};

const DIVIDER_SHAPE = {
  wavy: 'wave',
  'soft-corners': 'rounded',
  rounded: 'rounded',
  slanted: 'slant',
  jagged: 'jagged',
};

function mapCols(col, span, gridCols, targetCols) {
  const cols = Number(gridCols) > 0 ? Number(gridCols) : targetCols;
  let mappedCol = Math.round(((Number(col) || 1) - 1) * targetCols / cols) + 1;
  let mappedSpan = Math.max(1, Math.round((Number(span) || 1) * targetCols / cols));
  mappedCol = Math.min(Math.max(1, mappedCol), targetCols);
  if (mappedCol + mappedSpan - 1 > targetCols) mappedSpan = Math.max(1, targetCols - mappedCol + 1);
  return { col: mappedCol, span: mappedSpan };
}

export function layoutOf(block, section) {
  const grid = block?.grid;
  if (!grid?.desktop && !grid?.phone) return undefined;
  const layout = {};
  if (grid.desktop) {
    const mapped = mapCols(
      grid.desktop.col,
      grid.desktop.span,
      section?.grid?.desktop?.columns || 24,
      120,
    );
    layout.base = { ...mapped, row: Math.max(1, Number(grid.desktop.row) || 1) };
  }
  if (grid.phone) {
    const mapped = mapCols(
      grid.phone.col,
      grid.phone.span,
      section?.grid?.phone?.columns || 8,
      60,
    );
    layout.phone = { ...mapped, row: Math.max(1, Number(grid.phone.row) || 1) };
  }
  if (!layout.base && layout.phone) layout.base = { col: 1, span: 120, row: layout.phone.row };
  return layout;
}

export function roleColorsNameOf(theme) {
  return THEME_ROLE[String(theme || '')] || '';
}

export function dividerShapeOf(type) {
  const key = String(type || '');
  if (DIVIDER_SHAPE[key]) return { shape: DIVIDER_SHAPE[key], note: '' };
  return { shape: 'wave', note: key ? `divider type "${key}" mapped to wave` : '' };
}

export function shadeOf(opacity) {
  if (opacity == null || opacity === '') return undefined;
  const n = Number(opacity);
  if (!Number.isFinite(n)) return undefined;
  const shade = Math.round(n <= 1 ? n * 100 : n);
  if (shade === 50) return undefined;
  return Math.max(0, Math.min(100, shade));
}

function marksOf(run) {
  const marks = [];
  if (run.bold) marks.push('b');
  if (run.italic) marks.push('i');
  if (run.strike) marks.push('s');
  return marks;
}

function styleOf(line) {
  const tag = String(line.tag || 'p').toLowerCase();
  if (tag === 'h1') return 'title';
  if (tag === 'h2') return 'heading';
  if (/^h[3-6]$/.test(tag)) return 'subheading';
  if (line.sqsSize === 'large') return 'statement';
  if (line.sqsSize === 'small') return 'small';
  return 'paragraph';
}

export function textBodyOf(lines, linkOf) {
  const body = [];
  for (const line of Array.isArray(lines) ? lines : []) {
    const style = styleOf(line);
    const extra = {};
    if (line.list === 'ol') extra.list = 'number';
    else if (line.list === 'ul' || line.tag === 'li') extra.list = 'bullet';
    if (line.tag === 'blockquote' && !extra.list) extra.quote = true;
    if (line.align === 'center' || line.align === 'right') extra.align = line.align;
    let runs = [];
    const flush = () => {
      body.push({
        style,
        ...extra,
        text: runs.length ? runs : [{ t: line.text || '' }],
      });
      runs = [];
    };
    for (const run of Array.isArray(line.runs) ? line.runs : [{ t: line.text || '' }]) {
      if (run?.br) {
        flush();
        continue;
      }
      const next = { t: String(run?.t ?? '') };
      const marks = marksOf(run || {});
      if (marks.length) next.marks = marks;
      if (run?.href) {
        const link = linkOf(run.href, run.newTab);
        if (link) next.link = link;
      }
      runs.push(next);
    }
    flush();
  }
  return body.filter((line) => line.text.some((r) => String(r.t || '').trim() || r.link));
}

export function headingText(lines) {
  for (const line of Array.isArray(lines) ? lines : []) {
    if (/^h[1-6]$/.test(String(line.tag || '')) && line.text) return line.text;
  }
  return '';
}

export function iframeOf(html) {
  const m = /<iframe\b[^>]*>[\s\S]*?<\/iframe>|<iframe\b[^>]*\/?>/i.exec(String(html || ''));
  return m ? m[0] : '';
}

export function isVideoUrl(url) {
  return /(?:youtube\.com|youtu\.be|vimeo\.com)/i.test(String(url || ''));
}

export function codeKind(block) {
  if (block?.priceTable) return 'code-price';
  if (iframeOf(block?.html) || block?.iframe) return 'code-iframe';
  if (block?.hasScript) return 'code-script';
  if (Array.isArray(block?.table) && block.table.length) return 'code-table';
  return 'code-other';
}

export function dropTitleSuffix(title, siteTitle) {
  const raw = String(title || '').trim();
  const site = String(siteTitle || '').trim();
  if (!raw || !site) return raw;
  const escaped = site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return raw.replace(new RegExp(`\\s*[|—–-]\\s*${escaped}\\s*$`), '').trim() || raw;
}

export function pageSlugOf(path) {
  if (path === '/' || path === '') return 'home';
  return String(path)
    .replace(/^\/|\/$/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'page';
}

export function pxOf(value) {
  const n = Number.parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : null;
}

export function weightOf(value) {
  const n = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(n)) return 400;
  const rounded = Math.round(n / 100) * 100;
  return Math.min(700, Math.max(300, rounded));
}

export function fontFamilyOf(value) {
  return String(value ?? '')
    .split(',')[0]
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

export function lightnessOf(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
}
