'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import {
  Button,
  Card,
  EmptyState,
  OfficialNoticeBanner,
  type OfficialNoticeBannerData,
} from '../../components/ui';
import { formatDhakaDateTime, useI18n } from '../../i18n';
import { OFFLINE_BUDGET_BYTES, type OfflineDestinationPack } from '../../offline/indexeddb';
import { useOffline } from '../../offline/OfflineProvider';

export default function OfflinePage(): React.JSX.Element {
  const { locale, t } = useI18n();
  const { isOnline, packs, queue, syncing, lastSyncNotice, deletePack, syncNow } = useOffline();
  const [inspectingPack, setInspectingPack] = useState<OfflineDestinationPack | null>(null);

  const totalBytes = packs.reduce((sum, p) => sum + p.byte_size, 0);
  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
  const budgetMb = (OFFLINE_BUDGET_BYTES / (1024 * 1024)).toFixed(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('nav.offline_saved')}</h1>
          <p className="text-xs text-slate-600">{t('offline.language_offline_ready')}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800">
          {t('offline.pack.storage_used')}: {totalMb} / {budgetMb} {t('common.units.mb')}
        </div>
      </div>

      <div
        role="alert"
        data-testid="offline-warning-banner"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950"
      >
        {t('offline.banner.warning_text')}
      </div>

      {lastSyncNotice && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950">
          {t('offline.queue.post_withheld_after_sync')}
        </div>
      )}

      {/* Saved Destination Packs */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Saved Destination Packs</h2>
        {packs.length === 0 ? (
          <EmptyState
            title="No destination packs saved offline yet."
            description="Open Explore or any Destination page and click Save for Offline before entering Bandarban trails."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {packs.map((pack) => {
              const dest = pack.destination as { name_en?: string; name_bn?: string };
              return (
                <Card
                  key={pack.slug}
                  data-testid={`offline-pack-${pack.slug}`}
                  className="space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {locale === 'bn' ? dest.name_bn : dest.name_en}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {t('common.timestamps.last_synced_at')}:{' '}
                        {formatDhakaDateTime(pack.last_synced_at, locale)}
                      </p>
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {(pack.byte_size / 1024).toFixed(1)} KB
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setInspectingPack(pack)}
                      data-testid={`open-offline-snapshot-${pack.slug}`}
                      className="text-xs"
                    >
                      Open Cached Snapshot
                    </Button>
                    <Link
                      href={`/destinations/${pack.slug}`}
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      Destination Page
                    </Link>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => void deletePack(pack.slug)}
                      className="text-xs"
                    >
                      {t('offline.pack.remove_offline_data')}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {inspectingPack && (
        <Card data-testid="offline-snapshot-viewer" className="space-y-4 border-amber-300">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">
              Offline Snapshot:{' '}
              {String((inspectingPack.destination as { name_en?: string }).name_en)}
            </h3>
            <Button type="button" variant="secondary" onClick={() => setInspectingPack(null)}>
              {t('common.actions.close')}
            </Button>
          </div>
          <OfficialNoticeBanner
            notice={inspectingPack.official_notice as unknown as OfficialNoticeBannerData}
            offlineLastSyncedAt={inspectingPack.last_synced_at}
          />
          <p className="text-xs text-slate-600">
            Routes cached: {inspectingPack.routes.length} · Para stays cached:{' '}
            {inspectingPack.availability_summary.length} · Posts cached:{' '}
            {inspectingPack.recent_posts.length}
          </p>
        </Card>
      )}

      {/* Draft & Sync Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{t('offline.queue.drawer_title')}</h2>
          <Button
            type="button"
            disabled={!isOnline || syncing || queue.length === 0}
            onClick={() => void syncNow()}
            data-testid="sync-now-button"
          >
            {syncing ? t('offline.queue.status_syncing') : t('offline.queue.sync_now')}
          </Button>
        </div>

        <p className="text-xs text-slate-500">{t('offline.queue.idempotent_retry_note')}</p>

        {queue.length === 0 ? (
          <EmptyState title={t('offline.queue.empty')} />
        ) : (
          <div className="space-y-2">
            {queue.map((item) => (
              <Card
                key={item.idempotency_key}
                data-testid={`sync-queue-item-${item.idempotency_key}`}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{item.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.operation_type} · Key: {item.idempotency_key.slice(0, 8)}…
                  </p>
                  {item.error_message && (
                    <p className="text-xs text-rose-700">{item.error_message}</p>
                  )}
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                  {item.status}
                </span>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
