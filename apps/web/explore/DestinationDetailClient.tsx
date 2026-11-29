'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Button,
  Card,
  EmptyState,
  FreshnessBadge,
  Modal,
  OfficialNoticeBanner,
  SafetyDisclaimerBanner,
  TierBadge,
  TrustBadge,
  type OfficialNoticeBannerData,
} from '../components/ui';
import { formatDhakaDateTime, useI18n } from '../i18n';
import { getDestinationPack } from '../offline/indexeddb';
import { useOffline } from '../offline/OfflineProvider';
import { FlagPostModal } from '../posts/FlagPostModal';
import { PostComposerModal } from '../posts/PostComposerModal';
import { VoteControls, type VoteSummaryData } from '../voting/VoteControls';
import type {
  AvailabilityStatus,
  FreshnessState,
  VerificationLabel,
  VerificationTier,
} from '@design/tokens';

export interface DestinationDetailPayload {
  destination: {
    id: string;
    slug: string;
    name_en: string;
    name_bn: string;
    destination_type: string;
    upazila_slug: string;
    upazila_name_en: string;
    upazila_name_bn: string;
    lat: number;
    lng: number;
    elevation_m: number;
    difficulty: string;
    description_en: string;
    description_bn: string;
  };
  official_notice: OfficialNoticeBannerData & { has_pending_alert?: boolean };
  routes: Array<{
    id: string;
    slug: string;
    name_en: string;
    name_bn: string;
    difficulty: string;
    distance_km: number;
    elevation_gain_m: number;
    estimated_duration_hr: number;
    source_type: string;
  }>;
  availability_panels: Array<{
    listing: {
      id: string;
      slug: string;
      name_en: string;
      name_bn: string;
      listing_type: string;
      total_capacity: number;
      facilities_en: string;
      facilities_bn: string;
      contact_guidance_en: string;
      contact_guidance_bn: string;
    };
    provider_latest: {
      id: string;
      availability_status: AvailabilityStatus;
      available_beds: number | null;
      food_available: boolean | null;
      water_available: boolean | null;
      note: string | null;
      observed_at: string;
      submitter_name: string;
      verification_status: VerificationLabel;
      freshness_state: FreshnessState;
    } | null;
    visitor_latest: {
      id: string;
      availability_status: AvailabilityStatus;
      available_beds: number | null;
      food_available: boolean | null;
      water_available: boolean | null;
      note: string | null;
      observed_at: string;
      submitter_name: string;
      submitter_tier_snapshot: VerificationTier;
      verification_status: VerificationLabel;
      freshness_state: FreshnessState;
    } | null;
    discrepancy_detected: boolean;
    history_count: number;
    history: Array<{
      id: string;
      source_type: 'provider' | 'visitor';
      availability_status: AvailabilityStatus;
      available_beds: number | null;
      note: string | null;
      observed_at: string;
      submitter_name: string;
    }>;
  }>;
  recent_posts: Array<{
    id: string;
    author_name: string;
    author_tier_snapshot: VerificationTier;
    category: string;
    title: string | null;
    body: string;
    is_sanitized_summary: boolean;
    language: 'en' | 'bn';
    observed_at: string;
    published_at: string | null;
    verification_status: VerificationLabel;
    freshness_state: FreshnessState;
    voting_frozen: boolean;
    vote_summary: VoteSummaryData;
    is_own_post: boolean;
    media: Array<{
      id: string;
      data_url: string;
      mime_type: string;
      exif_gps_verified_absent: boolean;
    }>;
  }>;
  media_gallery: Array<{
    id: string;
    data_url: string;
    mime_type: string;
  }>;
}

export function DestinationDetailClient({
  slug,
  initialData,
}: {
  slug: string;
  initialData: DestinationDetailPayload;
}): React.JSX.Element {
  const { locale, t } = useI18n();
  const { principal, openAuthModal } = useAuth();
  const { isOnline, packs, savePackBySlug, queueDraft } = useOffline();

  const [data, setData] = useState<DestinationDetailPayload>(initialData);
  const [offlineSyncedAt, setOfflineSyncedAt] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<'recent' | 'useful'>('recent');
  const [composeOpen, setComposeOpen] = useState(false);
  const [flagPostId, setFlagPostId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Visitor availability modal state
  const [availModalListingId, setAvailModalListingId] = useState<string | null>(null);
  const [availStatus, setAvailStatus] = useState<AvailabilityStatus>('available');
  const [availBeds, setAvailBeds] = useState('6');
  const [availNote, setAvailNote] = useState('');
  const [availObservedAt, setAvailObservedAt] = useState(new Date().toISOString().slice(0, 10));

  // Access change alert modal state
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertReason, setAlertReason] = useState('');

  // Geo suggestion modal state
  const [geoModalOpen, setGeoModalOpen] = useState(false);
  const [geoNameEn, setGeoNameEn] = useState(initialData.destination.name_en);
  const [geoNameBn, setGeoNameBn] = useState(initialData.destination.name_bn);
  const [geoAlias, setGeoAlias] = useState('');
  const [geoRationale, setGeoRationale] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const isSavedOffline = useMemo(() => packs.some((p) => p.slug === slug), [packs, slug]);

  const reloadDetail = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/destinations/${encodeURIComponent(slug)}?sort=${sortMode}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const next = (await res.json()) as DestinationDetailPayload;
        setData(next);
        setOfflineSyncedAt(null);
        return;
      }
    } catch {
      // Offline fallback below
    }
    const cached = await getDestinationPack(slug);
    if (cached) {
      setOfflineSyncedAt(cached.last_synced_at);
    }
  }, [slug, sortMode]);

  useEffect(() => {
    void reloadDetail();
  }, [reloadDetail]);

  useEffect(() => {
    if (!isOnline) {
      void getDestinationPack(slug).then((pack) => {
        if (pack) setOfflineSyncedAt(pack.last_synced_at);
      });
    }
  }, [isOnline, slug]);

  const dest = data.destination;
  const destTitle = locale === 'bn' ? dest.name_bn : dest.name_en;
  const destSub = locale === 'bn' ? dest.name_en : dest.name_bn;

  const submitVisitorAvailability = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!availModalListingId) return;
    if (!principal.is_authenticated) {
      openAuthModal();
      return;
    }
    const idempotencyKey = crypto.randomUUID();
    const payload = {
      listing_id: availModalListingId,
      source_type: 'visitor' as const,
      availability_status: availStatus,
      available_beds: Number(availBeds) || 0,
      note: availNote.trim() || null,
      language: locale,
      observed_at:
        availObservedAt >= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
          ? new Date().toISOString()
          : `${availObservedAt}T12:00:00.000Z`,
      idempotency_key: idempotencyKey,
    };

    if (!isOnline) {
      await queueDraft({
        idempotency_key: idempotencyKey,
        operation_type: 'availability_update',
        label: `Availability: ${destTitle}`,
        payload,
      });
      setAvailModalListingId(null);
      setActionFeedback(t('offline.queue.status_queued'));
      return;
    }

    const res = await fetch('/api/v1/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setAvailModalListingId(null);
      setAvailNote('');
      await reloadDetail();
    }
  };

  const submitAccessAlert = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!principal.is_authenticated) {
      openAuthModal();
      return;
    }
    const res = await fetch('/api/v1/notices/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        destination_id: dest.id,
        reason: alertReason,
        observed_at: new Date().toISOString(),
      }),
    });
    if (res.ok) {
      setAlertModalOpen(false);
      setAlertReason('');
      setActionFeedback(t('notices.alert.queued_for_l4_note'));
      await reloadDetail();
    }
  };

  const submitGeoSuggestion = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!principal.is_authenticated) {
      openAuthModal(t('destination.gates.l1_required_for_geo_edit'));
      return;
    }
    const res = await fetch('/api/v1/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        destination_id: dest.id,
        suggestion_type: 'edit_existing',
        proposed_name_en: geoNameEn,
        proposed_name_bn: geoNameBn,
        proposed_aliases: geoAlias ? [geoAlias] : [],
        upazila_slug: dest.upazila_slug,
        rationale: geoRationale,
      }),
    });
    if (res.ok) {
      setGeoModalOpen(false);
      setGeoRationale('');
      setActionFeedback('Geo correction submitted privately for administrator review.');
    }
  };

  const retractPost = async (postId: string): Promise<void> => {
    const res = await fetch(`/api/v1/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    });
    if (res.ok) await reloadDetail();
  };

  return (
    <div className="space-y-6">
      {/* 1. ABOVE THE FOLD: Official Access Notice Banner (FR-01.03, FR-ACC-04) */}
      <OfficialNoticeBanner
        notice={data.official_notice}
        offlineLastSyncedAt={offlineSyncedAt}
        onFlagAccessChange={() => {
          if (!principal.is_authenticated) {
            openAuthModal();
            return;
          }
          setAlertModalOpen(true);
        }}
      />

      {actionFeedback && (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-950"
        >
          {actionFeedback}
        </div>
      )}

      {/* 2. Destination Header & Actions */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
              Bandarban District → {locale === 'bn' ? dest.upazila_name_bn : dest.upazila_name_en}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">{destTitle}</h1>
            <p className="text-sm text-slate-500">{destSub}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!isOnline}
              onClick={() => void savePackBySlug(dest.slug)}
              data-testid="detail-save-offline"
            >
              {isSavedOffline
                ? t('destination.actions.saved_offline')
                : t('destination.actions.save_offline')}
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!principal.is_authenticated) {
                  openAuthModal(t('destination.gates.l1_required_for_geo_edit'));
                  return;
                }
                setGeoModalOpen(true);
              }}
              data-testid="suggest-geo-edit-btn"
            >
              {t('destination.actions.suggest_geo_edit')}
            </Button>

            <Button
              type="button"
              onClick={() => {
                if (!principal.is_authenticated) {
                  openAuthModal(t('destination.gates.l1_required_for_post'));
                  return;
                }
                setComposeOpen(true);
              }}
              data-testid="write-report-btn"
            >
              {t('destination.actions.write_post')}
            </Button>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-700">
          {locale === 'bn' ? dest.description_bn : dest.description_en}
        </p>

        <div className="flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>
            <strong>{t('destination.hierarchy.elevation_label')}:</strong> {dest.elevation_m} m
          </span>
          <span>
            <strong>{t('destination.hierarchy.coordinates_label')}:</strong> {dest.lat.toFixed(4)}°
            N, {dest.lng.toFixed(4)}° E
          </span>
          <span>
            <strong>Difficulty:</strong> {dest.difficulty}
          </span>
        </div>
      </Card>

      {/* 3. Trekking Routes (Route != Permission) */}
      <section aria-label={t('destination.sections.routes')} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{t('destination.sections.routes')}</h2>
          <Link
            href="/contribute"
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            {t('routes.proposal.cta_l1_plus')} →
          </Link>
        </div>
        <SafetyDisclaimerBanner />
        {data.routes.length === 0 ? (
          <EmptyState title="No routes mapped through this destination yet." />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.routes.map((route) => (
              <Card key={route.id} className="flex items-center justify-between gap-3">
                <div>
                  <Link
                    href={`/routes/${route.slug}`}
                    className="text-sm font-bold text-slate-900 hover:text-emerald-800 hover:underline"
                  >
                    {locale === 'bn' ? route.name_bn : route.name_en}
                  </Link>
                  <p className="mt-1 text-xs text-slate-600">
                    {route.distance_km} km · +{route.elevation_gain_m}m · ~
                    {route.estimated_duration_hr}h · {route.difficulty}
                  </p>
                </div>
                <Link
                  href={`/routes/${route.slug}`}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Open
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 4. Para Stays & Dual-Source Availability (Provider vs Visitor) */}
      <section aria-label={t('destination.sections.availability')} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            {t('destination.sections.availability')}
          </h2>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {t('availability.no_booking_notice')}
          </span>
        </div>

        {data.availability_panels.length === 0 ? (
          <EmptyState title="No para accommodation listings recorded yet for this destination." />
        ) : (
          <div className="space-y-4">
            {data.availability_panels.map((panel) => (
              <Card
                key={panel.listing.id}
                data-testid={`availability-listing-${panel.listing.slug}`}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {locale === 'bn' ? panel.listing.name_bn : panel.listing.name_en}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {locale === 'bn' ? panel.listing.facilities_bn : panel.listing.facilities_en}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {locale === 'bn'
                        ? panel.listing.contact_guidance_bn
                        : panel.listing.contact_guidance_en}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      if (!principal.is_authenticated) {
                        openAuthModal();
                        return;
                      }
                      setAvailModalListingId(panel.listing.id);
                    }}
                    data-testid={`report-visitor-avail-${panel.listing.slug}`}
                    className="text-xs"
                  >
                    {t('availability.submit.visitor_report_cta')}
                  </Button>
                </div>

                {panel.discrepancy_detected && (
                  <div
                    role="alert"
                    data-testid={`availability-discrepancy-${panel.listing.slug}`}
                    className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-950"
                  >
                    {t('availability.discrepancy.conflict_banner')}
                  </div>
                )}

                {/* Dual-Source Side-by-Side Panels (FR-AVL-03) */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {/* Provider Panel */}
                  <div
                    data-testid={`provider-panel-${panel.listing.slug}`}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-emerald-950">
                          {t('availability.panels.provider_title')}
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          {t('availability.panels.provider_subtitle')}
                        </p>
                      </div>
                      {panel.provider_latest && (
                        <TrustBadge label={panel.provider_latest.verification_status} short />
                      )}
                    </div>

                    {panel.provider_latest ? (
                      <div className="mt-2 space-y-1 text-xs">
                        <p className="font-bold text-slate-900">
                          {t(`availability.statuses.${panel.provider_latest.availability_status}`)}
                          {panel.provider_latest.available_beds !== null &&
                            ` · ${panel.provider_latest.available_beds} spaces`}
                        </p>
                        {panel.provider_latest.note && (
                          <p className="text-slate-700">{panel.provider_latest.note}</p>
                        )}
                        <FreshnessBadge
                          freshness={panel.provider_latest.freshness_state}
                          timestampIso={panel.provider_latest.observed_at}
                          kind="observed"
                        />
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        {t('availability.statuses.unknown')}
                      </p>
                    )}
                  </div>

                  {/* Visitor Panel */}
                  <div
                    data-testid={`visitor-panel-${panel.listing.slug}`}
                    className="rounded-lg border border-sky-200 bg-sky-50/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-sky-950">
                          {t('availability.panels.visitor_title')}
                        </p>
                        <p className="text-[11px] text-sky-800">
                          {t('availability.panels.visitor_subtitle')}
                        </p>
                      </div>
                      {panel.visitor_latest && (
                        <TrustBadge label={panel.visitor_latest.verification_status} short />
                      )}
                    </div>

                    {panel.visitor_latest ? (
                      <div className="mt-2 space-y-1 text-xs">
                        <p className="font-bold text-slate-900">
                          {t(`availability.statuses.${panel.visitor_latest.availability_status}`)}
                          {panel.visitor_latest.available_beds !== null &&
                            ` · ${panel.visitor_latest.available_beds} spaces`}
                        </p>
                        {panel.visitor_latest.note && (
                          <p className="text-slate-700">{panel.visitor_latest.note}</p>
                        )}
                        <FreshnessBadge
                          freshness={panel.visitor_latest.freshness_state}
                          timestampIso={panel.visitor_latest.observed_at}
                          kind="observed"
                        />
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        {t('availability.statuses.unknown')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Append-Only History Drawer */}
                <div className="text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedHistoryId(
                        expandedHistoryId === panel.listing.id ? null : panel.listing.id,
                      )
                    }
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    {t('availability.history.view_history')} ({panel.history_count})
                  </button>
                  {expandedHistoryId === panel.listing.id && (
                    <div className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        {t('availability.history.append_only_note')}
                      </p>
                      {panel.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1 last:border-0"
                        >
                          <span>
                            <strong className="uppercase">{h.source_type}</strong> (
                            {h.submitter_name}
                            ): {t(`availability.statuses.${h.availability_status}`)}
                            {h.note ? ` — ${h.note}` : ''}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {formatDhakaDateTime(h.observed_at, locale)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 5. Community Field Reports (FR-POST, FR-VOT) */}
      <section aria-label={t('destination.sections.community_posts')} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            {t('destination.sections.community_posts')}
          </h2>

          <div className="flex items-center gap-2">
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as 'recent' | 'useful')}
              aria-label="Sort reports"
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="recent">Most Recent (Observed)</option>
              <option value="useful">Most Useful (Votes)</option>
            </select>
          </div>
        </div>

        {data.recent_posts.length === 0 ? (
          <EmptyState title={t('posts.empty')} />
        ) : (
          <div className="space-y-3">
            {data.recent_posts.map((post) => (
              <Card key={post.id} data-testid={`post-card-${post.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {t('posts.card.community_report_badge')}
                    </span>
                    <TrustBadge label={post.verification_status} short />
                    <TierBadge tier={post.author_tier_snapshot} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                      {post.language === 'bn'
                        ? t('posts.language_badge.original_bn')
                        : t('posts.language_badge.original_en')}
                    </span>
                    {post.is_sanitized_summary && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        {t('posts.withheld.sanitized_summary_badge')}
                      </span>
                    )}
                  </div>

                  <FreshnessBadge
                    freshness={post.freshness_state}
                    timestampIso={post.observed_at}
                    kind="observed"
                  />
                </div>

                {post.title && (
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{post.title}</h3>
                )}
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{post.body}</p>

                {post.media.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {post.media.map((m) => (
                      <img
                        key={m.id}
                        src={m.data_url}
                        alt={t('destination.gallery.photo_alt_template', {
                          destination: destTitle,
                        })}
                        className="h-24 w-32 rounded-lg border border-slate-200 object-cover"
                      />
                    ))}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {post.author_name} · {t('posts.card.observed_label')}:{' '}
                    {formatDhakaDateTime(post.observed_at, locale)}
                  </span>
                  <div className="flex items-center gap-3">
                    {principal.is_authenticated && (
                      <button
                        type="button"
                        onClick={() => setFlagPostId(post.id)}
                        className="font-semibold text-slate-600 hover:text-rose-700"
                      >
                        {t('posts.card.flag_button')}
                      </button>
                    )}
                    {post.is_own_post && (
                      <button
                        type="button"
                        onClick={() => void retractPost(post.id)}
                        className="font-semibold text-rose-700 hover:underline"
                      >
                        {t('posts.card.retract_button')}
                      </button>
                    )}
                  </div>
                </div>

                <VoteControls
                  postId={post.id}
                  initialSummary={post.vote_summary}
                  votingFrozen={post.voting_frozen}
                />
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Modals */}
      <PostComposerModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        destinationId={dest.id}
        destinationName={destTitle}
        onCreated={() => void reloadDetail()}
      />

      <FlagPostModal
        open={flagPostId !== null}
        postId={flagPostId}
        onClose={() => setFlagPostId(null)}
        onFlagged={() => void reloadDetail()}
      />

      <Modal
        open={availModalListingId !== null}
        title={t('availability.submit.visitor_report_cta')}
        onClose={() => setAvailModalListingId(null)}
      >
        <form onSubmit={(e) => void submitVisitorAvailability(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Status</label>
            <select
              value={availStatus}
              onChange={(e) => setAvailStatus(e.target.value as AvailabilityStatus)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="available">{t('availability.statuses.available')}</option>
              <option value="limited">{t('availability.statuses.limited')}</option>
              <option value="full">{t('availability.statuses.full')}</option>
              <option value="closed">{t('availability.statuses.closed')}</option>
              <option value="unknown">{t('availability.statuses.unknown')}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Spaces Left</label>
              <input
                type="number"
                min={0}
                value={availBeds}
                onChange={(e) => setAvailBeds(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('availability.fields.observed_at')}
              </label>
              <input
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={availObservedAt}
                onChange={(e) => setAvailObservedAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('availability.fields.note')}
            </label>
            <textarea
              rows={3}
              value={availNote}
              onChange={(e) => setAvailNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit" className="w-full">
            {t('common.actions.submit')}
          </Button>
        </form>
      </Modal>

      <Modal
        open={alertModalOpen}
        title={t('notices.alert.modal_title')}
        onClose={() => setAlertModalOpen(false)}
      >
        <form onSubmit={(e) => void submitAccessAlert(e)} className="space-y-3">
          <p className="text-xs text-slate-600">{t('notices.alert.queued_for_l4_note')}</p>
          <textarea
            required
            minLength={5}
            rows={3}
            value={alertReason}
            onChange={(e) => setAlertReason(e.target.value)}
            placeholder={t('notices.alert.reason_label')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" className="w-full">
            {t('notices.alert.submit_alert')}
          </Button>
        </form>
      </Modal>

      <Modal
        open={geoModalOpen}
        title={t('destination.actions.suggest_geo_edit')}
        onClose={() => setGeoModalOpen(false)}
      >
        <form onSubmit={(e) => void submitGeoSuggestion(e)} className="space-y-3">
          <p className="text-xs text-slate-600">
            Suggestions remain private until an administrator verifies and merges them into the
            canonical destination.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Name (English)</label>
            <input
              type="text"
              required
              value={geoNameEn}
              onChange={(e) => setGeoNameEn(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Name (Bangla)</label>
            <input
              type="text"
              required
              value={geoNameBn}
              onChange={(e) => setGeoNameBn(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Alternate Spelling / Alias (optional)
            </label>
            <input
              type="text"
              value={geoAlias}
              onChange={(e) => setGeoAlias(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Rationale</label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={geoRationale}
              onChange={(e) => setGeoRationale(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit" className="w-full">
            {t('common.actions.submit')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
