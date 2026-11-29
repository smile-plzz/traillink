'use client';

import React from 'react';
import {
  OFFLINE_WARNING_COPY,
  OFFICIAL_ACCESS_STATUS_TOKENS,
  type FreshnessState,
  type OfficialAccessStatus,
  type VerificationLabel,
} from '@design/tokens';
import { formatDhakaDateTime, useI18n } from '../../i18n';
import { AccessStatusBadge } from './AccessStatusBadge';
import { TrustBadge } from './TrustBadge';
import { FreshnessBadge } from './FreshnessBadge';

export interface OfficialNoticeBannerData {
  restriction_type: OfficialAccessStatus;
  verification_status: VerificationLabel;
  freshness_state: FreshnessState;
  is_expired?: boolean;
  summary_en: string;
  summary_bn: string;
  clearance_notes_en?: string | null;
  clearance_notes_bn?: string | null;
  source_reference?: string | null;
  verified_at?: string | null;
  effective_from?: string | null;
  effective_until?: string | null;
}

export function OfficialNoticeBanner({
  notice,
  offlineLastSyncedAt,
  onFlagAccessChange,
}: {
  notice: OfficialNoticeBannerData;
  offlineLastSyncedAt?: string | null;
  onFlagAccessChange?: () => void;
}): React.JSX.Element {
  const { locale, t } = useI18n();
  const statusToken = OFFICIAL_ACCESS_STATUS_TOKENS[notice.restriction_type];
  const summary = locale === 'bn' ? notice.summary_bn : notice.summary_en;
  const clearance =
    locale === 'bn'
      ? (notice.clearance_notes_bn ?? notice.clearance_notes_en)
      : (notice.clearance_notes_en ?? notice.clearance_notes_bn);

  return (
    <section
      aria-label={t('notices.banner_title')}
      data-testid="official-notice-banner"
      className={`rounded-xl p-4 shadow-sm ${statusToken.bannerClassName}`}
    >
      {offlineLastSyncedAt && (
        <div
          role="alert"
          data-testid="cached-offline-notice-warning"
          className={`mb-3 rounded-lg px-3 py-2 text-xs font-bold ${OFFLINE_WARNING_COPY.className}`}
        >
          {OFFLINE_WARNING_COPY.message[locale]} · {t('common.timestamps.last_synced_at')}:{' '}
          {formatDhakaDateTime(offlineLastSyncedAt, locale)}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {t('notices.banner_title')}
          </span>
          <AccessStatusBadge status={notice.restriction_type} />
          <TrustBadge label={notice.verification_status} />
        </div>
        <FreshnessBadge
          freshness={notice.freshness_state}
          timestampIso={notice.verified_at}
          kind="verified"
        />
      </div>

      <p className="mt-3 text-sm font-medium leading-relaxed text-slate-900">{summary}</p>

      {clearance && (
        <p className="mt-2 rounded-lg bg-white/75 px-3 py-2 text-xs leading-relaxed text-slate-800">
          <span className="font-bold">{t('notices.fields.clearance_notes')}: </span>
          {clearance}
        </p>
      )}

      {(notice.is_expired || notice.freshness_state === 'stale') && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-900"
        >
          {t('notices.lifecycle.needs_reverification_banner')}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-2.5 text-xs text-slate-700">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {notice.source_reference && (
            <span>
              <strong>{t('notices.fields.source_reference')}:</strong> {notice.source_reference}
            </span>
          )}
          {notice.verified_at && (
            <span>
              <strong>{t('notices.fields.verified_at')}:</strong>{' '}
              {formatDhakaDateTime(notice.verified_at, locale)}
            </span>
          )}
          {notice.effective_until && (
            <span>
              <strong>{t('notices.fields.effective_until')}:</strong>{' '}
              {formatDhakaDateTime(notice.effective_until, locale)}
            </span>
          )}
        </div>

        {onFlagAccessChange && (
          <button
            type="button"
            onClick={onFlagAccessChange}
            className="min-h-[36px] rounded-md border border-slate-400 bg-white/90 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-white"
          >
            {t('notices.alert.flag_outdated_cta')}
          </button>
        )}
      </div>
    </section>
  );
}
