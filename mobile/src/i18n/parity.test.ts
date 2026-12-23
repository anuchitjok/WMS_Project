import * as fs from 'fs';
import * as path from 'path';

/**
 * The three locales must carry the same keys.
 *
 * A missing key does not crash — it renders as whatever the lookup falls back
 * to, which on a warehouse floor means a Thai or Chinese speaker reading an
 * English string, or worse a bare key, on a screen they use to move stock. The
 * frontend guards this with scripts/check-i18n.mjs; the app had nothing.
 *
 * Note the locale is `zh-CN`, not `zh`.
 */

const MESSAGES = path.join(__dirname, 'messages');
const LOCALES = ['en', 'th', 'zh-CN'] as const;
const MODULES = ['common', 'ops', 'scan', 'shell'] as const;

/**
 * Keys of the string entries in one message module, counted.
 *
 * Counted, not a set: these files nest, so `title` legitimately appears under
 * several groups. Comparing sets let a removal hide behind a namesake elsewhere
 * in the file — the first version of this test did exactly that and passed
 * while a Thai key was missing.
 */
function keyCounts(locale: string, mod: string): Record<string, number> {
  const file = path.join(MESSAGES, locale, `${mod}.ts`);
  const src = fs.readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '');
  const out: Record<string, number> = {};
  for (const m of src.matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*['"`]/g)) {
    out[m[1]] = (out[m[1]] ?? 0) + 1;
  }
  return out;
}

describe('locale parity', () => {
  test('every locale has every module', () => {
    const missing: string[] = [];
    for (const l of LOCALES) {
      for (const m of MODULES) {
        if (!fs.existsSync(path.join(MESSAGES, l, `${m}.ts`))) missing.push(`${l}/${m}.ts`);
      }
    }
    expect(missing).toEqual([]);
  });

  test.each(MODULES)('%s has identical keys in all three locales', (mod) => {
    const en = keyCounts('en', mod);
    expect(Object.keys(en).length).toBeGreaterThan(0);
    for (const locale of LOCALES.filter((l) => l !== 'en')) {
      const theirs = keyCounts(locale, mod);
      const short = Object.entries(en)
        .filter(([k, n]) => (theirs[k] ?? 0) < n)
        .map(([k, n]) => `${k} (en ${n}, ${locale} ${theirs[k] ?? 0})`);
      const over = Object.entries(theirs)
        .filter(([k, n]) => (en[k] ?? 0) < n)
        .map(([k, n]) => `${k} (en ${en[k] ?? 0}, ${locale} ${n})`);
      expect({ locale, mod, missing: short }).toEqual({ locale, mod, missing: [] });
      expect({ locale, mod, extra: over }).toEqual({ locale, mod, extra: [] });
    }
  });

  test('no translation was left as the English string in th or zh-CN', () => {
    // A key copied across untranslated is easy to miss in review. This does not
    // flag every one — proper nouns and codes legitimately match — but a module
    // where most values equal English is a module nobody translated.
    for (const locale of ['th', 'zh-CN'] as const) {
      for (const mod of MODULES) {
        const en = fs.readFileSync(path.join(MESSAGES, 'en', `${mod}.ts`), 'utf8');
        const other = fs.readFileSync(path.join(MESSAGES, locale, `${mod}.ts`), 'utf8');
        const enVals = [...en.matchAll(/:\s*'([^']{4,})'/g)].map((m) => m[1]);
        const otherVals = new Set([...other.matchAll(/:\s*'([^']{4,})'/g)].map((m) => m[1]));
        const identical = enVals.filter((v) => otherVals.has(v));
        const ratio = enVals.length ? identical.length / enVals.length : 0;
        expect({ locale, mod, ratio: ratio > 0.5 }).toEqual({ locale, mod, ratio: false });
      }
    }
  });
});
