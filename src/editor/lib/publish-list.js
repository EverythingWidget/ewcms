export const GROUP_LABELS = {
  content: 'Content',
  sources: 'Sources',
  templates: 'Templates',
  theme: 'Theme',
  media: 'Media',
  other: 'Other files',
};

export const groupOfName = (name) =>
  name.startsWith('templates/') ? 'templates' : name.startsWith('sources/') ? 'sources' : 'content';

export function groupFiles(files) {
  return Object.entries(GROUP_LABELS)
    .map(([group, label]) => ({
      group,
      label,
      files: files.filter((f) => (f.group || groupOfName(f.name || '')) === group),
    }))
    .filter((g) => g.files.length);
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function defaultMessage(names, others = []) {
  if (!others.length)
    return names.length
      ? `Content: update ${names.map((f) => f.replace(/^.*\//, '').replace(/\.json$/, '')).join(', ')} (visual editor)`
      : '';
  const count = (group) => others.filter((f) => f.group === group).length;
  const parts = [
    names.length && n(names.length, 'content file'),
    count('media') && n(count('media'), 'image'),
    count('theme') && n(count('theme'), 'theme file'),
    count('other') && n(count('other'), 'other file'),
  ].filter(Boolean);
  return `Update ${parts.join(', ')} (visual editor)`;
}
