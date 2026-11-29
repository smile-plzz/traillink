'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import enMessages from './messages/en.json';
import bnMessages from './messages/bn.json';

export type Locale = 'en' | 'bn';

const DICTIONARIES: Record<Locale, typeof enMessages> = {
  en: enMessages,
  bn: bnMessages,
};

export const LOCALE_COOKIE = 'tl_locale';
export const LOCALE_STORAGE_KEY = 'traillink.locale';

function resolvePath(obj: unknown, path: string): string | undefined {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const primary = resolvePath(DICTIONARIES[locale], key);
  const fallback = primary ?? resolvePath(DICTIONARIES[locale === 'bn' ? 'en' : 'bn'], key);
  let text = fallback ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export function formatDhakaDateTime(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return translate(locale, 'common.timestamps.never_synced');
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const intlLocale = locale === 'bn' ? 'bn-BD-u-ca-gregory' : 'en-GB';
  const formatted = new Intl.DateTimeFormat(intlLocale, {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${formatted} BST`;
}

export function formatRelativeAge(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = date.getTime() - Date.now();
  const diffHours = Math.round(diffMs / 3600000);
  const rtf = new Intl.RelativeTimeFormat(locale === 'bn' ? 'bn-BD' : 'en', {
    numeric: 'auto',
  });
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, 'hour');
  }
  const diffDays = Math.round(diffMs / 86400000);
  return rtf.format(diffDays, 'day');
}

export function pickLocalizedField<T extends Record<string, unknown>>(
  record: T,
  baseField: string,
  locale: Locale,
): { text: string; fallbackTag?: 'EN' | 'বাংলা' } {
  const primary = record[`${baseField}_${locale}`];
  if (typeof primary === 'string' && primary.trim().length > 0) {
    return { text: primary };
  }
  const otherLocale: Locale = locale === 'bn' ? 'en' : 'bn';
  const fallback = record[`${baseField}_${otherLocale}`];
  if (typeof fallback === 'string' && fallback.trim().length > 0) {
    return { text: fallback, fallbackTag: otherLocale === 'en' ? 'EN' : 'বাংলা' };
  }
  return { text: '' };
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale = 'en',
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}): React.JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    try {
      const urlLang = new URLSearchParams(window.location.search).get('lang');
      if (urlLang === 'en' || urlLang === 'bn') {
        setLocaleState(urlLang);
        document.documentElement.lang = urlLang;
        return;
      }
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored === 'en' || stored === 'bn') {
        setLocaleState(stored);
        document.documentElement.lang = stored;
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      document.documentElement.lang = next;
      document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', next);
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Safe offline/SSR fallback
    }
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'en',
      setLocale: () => {},
      t: (key, params) => translate('en', key, params),
    };
  }
  return ctx;
}
