import { describe, expect, test } from 'bun:test';
import { checkType, googleFontError, normalizeGoogleFont } from '../../src/render/layout/type.js';

const typography = (family) => ({ families: [{ family, weights: [400, 700] }] });

describe('Google Fonts catalog validation', () => {
  test('known families pass checkType offline', () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error('network used');
    };
    try {
      expect(checkType(typography('Montserrat'))).toEqual([]);
      expect(checkType(typography('Work Sans'))).toEqual([]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('unknown or misspelled families fail checkType with a clear message', () => {
    for (const family of ['Montserat', 'NotARealFont']) {
      const [error] = checkType(typography(family));
      expect(error).toContain('typography.families[0].family');
      expect(error).toContain(`"${family}" is not a Google Fonts family`);
    }
  });

  test('wrong casing is rejected with the canonical name', () => {
    expect(checkType(typography('work sans'))[0]).toContain('should be written "Work Sans"');
  });

  test('the Add font flow canonicalises known names and rejects unknown ones', () => {
    expect(normalizeGoogleFont('  work sans ')).toBe('Work Sans');
    expect(normalizeGoogleFont('Montserat')).toBeUndefined();
    expect(googleFontError('NotARealFont')).toContain('"NotARealFont" is not a Google Fonts family');
  });
});
