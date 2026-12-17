export const conflictToast = (conflicts) => [
  'Edit not kept: changed on disk',
  {
    kind: 'error',
    timeout: 0,
    files: [...new Set(conflicts.map((c) => c.file))],
    note: 'the version on disk was kept',
  },
];
