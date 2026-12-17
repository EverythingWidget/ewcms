const SIZE = 5;
const HEX = /^#[0-9a-f]{6}$/i;

export function applyPalette(value, doc = document) {
  doc.getElementById('page-palette')?.remove();
  const root = doc.documentElement;
  const slots = String(value || '').split(',');
  for (let i = 0; i < SIZE; i++) {
    const c = slots[i]?.trim();
    if (c && HEX.test(c)) root.style.setProperty(`--palette-${i + 1}`, c);
    else root.style.removeProperty(`--palette-${i + 1}`);
  }
}
