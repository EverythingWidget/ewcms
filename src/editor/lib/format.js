export const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
