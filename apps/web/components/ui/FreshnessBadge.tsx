'use client';

import React from 'react';
import type { FreshnessState } from '@design/tokens';
import { formatDhakaDateTime, formatRelativeAge, useI18n } from '../../i18n';

const FRESHNESS_STYLE: Record<FreshnessState, string> = {
  fresh: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  aging: 'bg-amber-50 text-amber-900 border-amber-300',
  stale: 'bg-rose-50 text-rose-900 border-rose-300',
};

export function FreshnessBadge({
  freshness,
  timestampIso,
  kind = 'observed',
  className = '',
}: {
  freshness: FreshnessState;
  timestampIso: string | null | undefined;
  kind?: 'observed' | 'verified' | 'synced';
  className?: string;
}): React.JSX.Element {
  const { locale, t } = useI18n();
  const labelKey =
    freshness === 'fresh'
      ? 'availability.freshness.fresh'
      : freshness === 'aging'
        ? 'availability.freshness.aging'
        : 'availability.freshness.stale_needs_update';

  const prefixKey =
    kind === 'verified'
      ? 'common.timestamps.verified_at'
      : kind === 'synced'
        ? 'common.timestamps.last_synced_at'
        : 'common.timestamps.observed_at';

  const age = formatRelativeAge(timestampIso, locale);
  const full = formatDhakaDateTime(timestampIso, locale);

  return (
    <span
      title={full}
      data-testid={`freshness-badge-${freshness}`}
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs leading-normal ${FRESHNESS_STYLE[freshness]} ${className}`}
    >
      <span className="font-semibold">{t(labelKey)}</span>
      <span aria-hidden="true">·</span>
      <span>
        {t(prefixKey)}: {age || full}
      </span>
    </span>
  );
}
