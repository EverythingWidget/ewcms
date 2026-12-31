const MAX = 999;

export function spaceRows(v) {
  return Number.isInteger(v) && v >= 0 && v <= MAX ? v : null;
}

export function siteSectionSpaceOf(theme) {
  return spaceRows(theme?.layout?.sectionSpace) ?? 0;
}

export function spaceBelowOf(section) {
  return spaceRows(section?.spaceBelow) ?? 0;
}

export function spaceBelowPhoneOf(section) {
  const own = spaceRows(section?.phone?.spaceBelow);
  return own !== null ? own : spaceBelowOf(section);
}

export function siteSectionSpacePhoneOf(theme) {
  return spaceRows(theme?.layout?.sectionSpacePhone) ?? siteSectionSpaceOf(theme);
}

export function clampSpaceRows(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(MAX, Math.max(0, Math.round(v)));
}

export function layoutSpaceVars(theme) {
  const out = [];
  const space = spaceRows(theme?.layout?.sectionSpace);
  if (space) out.push(`--section-space: ${space}`);
  const phone = spaceRows(theme?.layout?.sectionSpacePhone);
  if (phone !== null) out.push(`--section-space-phone: ${phone}`);
  return out;
}
