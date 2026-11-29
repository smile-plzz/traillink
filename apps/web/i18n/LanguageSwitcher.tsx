'use client';

import React from 'react';
import { useI18n, type Locale } from './I18nProvider';

export function LanguageSwitcher({ className = '' }: { className?: string }): React.JSX.Element {
  const { locale, setLocale, t } = useI18n();
  const nextLocale: Locale = locale === 'en' ? 'bn' : 'en';

  return (
    <button
      type="button"
      onClick={() => setLocale(nextLocale)}
      aria-label={t('common.language.current_locale_aria')}
      data-testid="language-switcher"
      className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-600 ${className}`}
    >
      <span className={locale === 'bn' ? 'text-emerald-700 underline' : 'text-slate-500'}>
        বাং
      </span>
      <span aria-hidden="true" className="text-slate-300">
        /
      </span>
      <span className={locale === 'en' ? 'text-emerald-700 underline' : 'text-slate-500'}>EN</span>
    </button>
  );
}
