// Language configuration for the mobile app.
//
// Deliberately the same three languages, the same codes and the same default as
// the web WMS (`frontend/src/i18n/config.ts`), so a user's language means the
// same thing on both. English is the fallback.

export const LOCALES = ['en', 'th', 'zh-CN'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Shown in the picker — always written in the language itself. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  th: 'ไทย',
  'zh-CN': '简体中文',
};

/** Short code for the header chip. */
export const LOCALE_SHORT: Record<Locale, string> = {
  en: 'EN',
  th: 'TH',
  'zh-CN': '中文',
};

/**
 * BCP-47 tag for Intl. Thai keeps the Gregorian calendar on purpose: dates have
 * to line up with transaction codes, exports and the web app, which do the same.
 */
export const INTL_LOCALE: Record<Locale, string> = {
  en: 'en-GB',
  th: 'th-TH-u-ca-gregory',
  'zh-CN': 'zh-CN',
};

export const DEFAULT_CURRENCY = 'THB';

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}
