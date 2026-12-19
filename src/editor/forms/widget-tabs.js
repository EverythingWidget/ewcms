export const WIDGET_TABS = [
  ['content', 'Content'],
  ['layout', 'Layout'],
];

export const GAP_TAB = ['gap', 'Technical Gap'];

export function widgetTabOf(form) {
  const [id, tab] = String(form || '').split('/');
  return id.startsWith('wdg-') && [...WIDGET_TABS, GAP_TAB].some(([t]) => t === tab)
    ? tab
    : 'content';
}
