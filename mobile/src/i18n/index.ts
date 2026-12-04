// Centralised i18n for the mobile app.
//
//   const { m, t, fmt } = useT();
//   <Text>{m.receiving.title}</Text>
//   Alert.alert(m.putaway.doneTitle, t(m.putaway.doneBody, { product, slot }));
//   fmt.date(row.createdAt) · fmt.number(qty) · fmt.relative(event.at)
//
// Messages live in ./messages/<locale>/. English is the source of truth for the
// key structure; Thai and Chinese are typed against it, so a missing or extra
// key fails `tsc`. An empty string falls back to English at runtime, which is
// what a half-finished translation should do on a warehouse floor.
//
// Only display text is translated. Product codes, serials, slot codes, refNumbers
// and the enum values sent to the API are never passed through here.

import { useMemo } from 'react';
import { DEFAULT_CURRENCY, DEFAULT_LOCALE, INTL_LOCALE, type Locale } from './config';
import { currentLocale, useLocaleStore } from './store';
import { en, type Messages } from './messages/en';
import { th } from './messages/th';
import { zhCN } from './messages/zh-CN';

export * from './config';
export { useLocaleStore, currentLocale } from './store';
export type { Messages } from './messages/en';

const RAW: Record<Locale, Messages> = { en, th, 'zh-CN': zhCN };

type Tree = { [k: string]: string | Tree };

/** Fill blanks and gaps in `lang` from English. */
function withFallback(base: Tree, lang: Tree | undefined): Tree {
  const out: Tree = {};
  for (const [k, v] of Object.entries(base)) {
    const lv = lang?.[k];
    if (typeof v === 'string') out[k] = typeof lv === 'string' && lv.trim() !== '' ? lv : v;
    else out[k] = withFallback(v, typeof lv === 'object' ? lv : undefined);
  }
  return out;
}

const RESOLVED: Partial<Record<Locale, Messages>> = {};
export function getMessages(locale: Locale = currentLocale()): Messages {
  if (!RESOLVED[locale]) {
    RESOLVED[locale] =
      locale === DEFAULT_LOCALE
        ? en
        : (withFallback(en as unknown as Tree, RAW[locale] as unknown as Tree) as unknown as Messages);
  }
  return RESOLVED[locale]!;
}

export type Params = Record<string, string | number | null | undefined>;

/** Replace `{name}` placeholders. An unknown placeholder is left as it is. */
export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = params[key];
    return v === undefined || v === null ? whole : String(v);
  });
}

/** `PENDING_INSPECTION` → `Pending Inspection`, for an enum with no translation. */
export function humanize(key: string): string {
  return key
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Look a label up by a dynamic key (an enum value); falls back to a readable form. */
export function labelOf(dict: Record<string, string> | undefined, key: string | null | undefined): string {
  if (!key) return '';
  return dict?.[key] ?? humanize(key);
}

// ─── Formatting ────────────────────────────────────────────────────────────────
//
// Hermes ships Intl.DateTimeFormat, NumberFormat and Collator but NOT
// RelativeTimeFormat, so relative time is built from translated strings below.
// Every Intl call is guarded: a device with a trimmed ICU must still show a
// date rather than crash a screen a worker is standing in front of.

type DateIn = string | number | Date | null | undefined;
const EMPTY = '—';

function toDate(d: DateIn): Date | null {
  if (d === null || d === undefined || d === '') return null;
  const x = d instanceof Date ? d : new Date(d);
  return Number.isNaN(x.getTime()) ? null : x;
}

const cache = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();

function dtf(locale: Locale, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat | null {
  const k = `d|${locale}|${JSON.stringify(opts)}`;
  if (!cache.has(k)) {
    try {
      cache.set(k, new Intl.DateTimeFormat(INTL_LOCALE[locale], opts));
    } catch {
      return null;
    }
  }
  return (cache.get(k) as Intl.DateTimeFormat) ?? null;
}

function nf(locale: Locale, opts: Intl.NumberFormatOptions): Intl.NumberFormat | null {
  const k = `n|${locale}|${JSON.stringify(opts)}`;
  if (!cache.has(k)) {
    try {
      cache.set(k, new Intl.NumberFormat(INTL_LOCALE[locale], opts));
    } catch {
      return null;
    }
  }
  return (cache.get(k) as Intl.NumberFormat) ?? null;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function makeFormatters(locale: Locale) {
  const m = getMessages(locale);
  const fmtDate = (d: DateIn, opts: Intl.DateTimeFormatOptions, plain: (x: Date) => string) => {
    const x = toDate(d);
    if (!x) return EMPTY;
    return dtf(locale, opts)?.format(x) ?? plain(x);
  };

  return {
    /** 04 Nov 2026, 14:05 */
    dateTime: (d: DateIn) =>
      fmtDate(
        d,
        { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
        (x) => `${x.toISOString().slice(0, 10)} ${pad(x.getHours())}:${pad(x.getMinutes())}`,
      ),
    /** 04 Nov 2026 */
    date: (d: DateIn) =>
      fmtDate(d, { day: '2-digit', month: 'short', year: 'numeric' }, (x) => x.toISOString().slice(0, 10)),
    /** 14:05 */
    time: (d: DateIn) =>
      fmtDate(d, { hour: '2-digit', minute: '2-digit' }, (x) => `${pad(x.getHours())}:${pad(x.getMinutes())}`),
    /** 1,234 */
    number: (n: number | null | undefined, maxFractionDigits = 2) =>
      n === null || n === undefined || Number.isNaN(n)
        ? EMPTY
        : (nf(locale, { maximumFractionDigits: maxFractionDigits })?.format(n) ?? String(n)),
    /** ฿1,234.00 */
    currency: (n: number | null | undefined, currency = DEFAULT_CURRENCY) =>
      n === null || n === undefined || Number.isNaN(n)
        ? EMPTY
        : (nf(locale, { style: 'currency', currency })?.format(n) ?? `${currency} ${n}`),
    /** 85% */
    percent: (fraction: number | null | undefined, maxFractionDigits = 0) =>
      fraction === null || fraction === undefined || Number.isNaN(fraction)
        ? EMPTY
        : (nf(locale, { style: 'percent', maximumFractionDigits: maxFractionDigits })?.format(fraction) ??
          `${Math.round(fraction * 100)}%`),
    /** "3 min ago" — built from messages, because Hermes has no RelativeTimeFormat. */
    relative: (d: DateIn, now: number = Date.now()) => {
      const x = toDate(d);
      if (!x) return EMPTY;
      const sec = Math.round((x.getTime() - now) / 1000);
      const abs = Math.abs(sec);
      const r = m.relative;
      if (abs < 10) return r.now;
      if (abs < 60) return interpolate(sec < 0 ? r.secondsAgo : r.inSeconds, { n: abs });
      if (abs < 3600) return interpolate(sec < 0 ? r.minutesAgo : r.inMinutes, { n: Math.round(abs / 60) });
      if (abs < 86400) return interpolate(sec < 0 ? r.hoursAgo : r.inHours, { n: Math.round(abs / 3600) });
      return interpolate(sec < 0 ? r.daysAgo : r.inDays, { n: Math.round(abs / 86400) });
    },
  };
}
export type Formatters = ReturnType<typeof makeFormatters>;

/** Non-React access: services, event handlers, error mappers. */
export function getT(locale: Locale = currentLocale()) {
  return { m: getMessages(locale), t: interpolate, fmt: makeFormatters(locale), locale };
}

/** React hook — re-renders on a language change, with no reload and no lost form state. */
export function useT() {
  const locale = useLocaleStore((s) => s.locale);
  return useMemo(() => getT(locale), [locale]);
}
