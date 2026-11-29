'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AccessStatusBadge,
  Button,
  Card,
  EmptyState,
  FreshnessBadge,
  SafetyDisclaimerBanner,
  TrustBadge,
} from '../components/ui';
import { useI18n } from '../i18n';
import { searchDestinations } from '../i18n/transliteration';
import { MapCanvas } from '../map/MapCanvas';
import type { MapMarkerItem, OfficialAccessStatus } from '../map/types';
import { useOffline } from '../offline/OfflineProvider';
import type { FreshnessState, VerificationLabel } from '@design/tokens';

export interface ExploreDestinationItem {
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
  aliases: Array<{ value: string; kind: string; weight: number }>;
  official_notice: {
    restriction_type: OfficialAccessStatus;
    verification_status: VerificationLabel;
    freshness_state: FreshnessState;
    verified_at: string | null;
  };
  accommodation_count: number;
  routes_count: number;
  matched_alias: string | null;
}

const UPAZILAS = [
  { slug: 'all', en: 'All Upazilas', bn: 'সকল উপজেলা' },
  { slug: 'ruma', en: 'Ruma', bn: 'রুমা' },
  { slug: 'thanchi', en: 'Thanchi', bn: 'থানচি' },
  { slug: 'rowangchhari', en: 'Rowangchhari', bn: 'রোয়াংছড়ি' },
  { slug: 'bandarban-sadar', en: 'Bandarban Sadar', bn: 'বান্দরবান সদর' },
  { slug: 'alikadam', en: 'Alikadam', bn: 'আলীকদম' },
  { slug: 'lama', en: 'Lama', bn: 'লামা' },
  { slug: 'naikhongchhari', en: 'Naikhongchhari', bn: 'নাইক্ষ্যংছড়ি' },
];

export function ExploreClient({
  initialItems,
}: {
  initialItems: ExploreDestinationItem[];
}): React.JSX.Element {
  const { locale, t } = useI18n();
  const { packs, savePackBySlug, isOnline } = useOffline();

  const [items, setItems] = useState<ExploreDestinationItem[]>(initialItems);
  const [query, setQuery] = useState('');
  const [upazila, setUpazila] = useState('all');
  const [accessStatus, setAccessStatus] = useState('all');
  const [hasAccommodation, setHasAccommodation] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedMarker, setSelectedMarker] = useState<MapMarkerItem | null>(null);
  const [savingSlug, setSavingSlug] = useState<string | null>(null);

  const savedSlugs = useMemo(() => new Set(packs.map((p) => p.slug)), [packs]);

  const fetchFiltered = useCallback(async () => {
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set('q', query.trim());
      if (upazila !== 'all') sp.set('upazila', upazila);
      if (accessStatus !== 'all') sp.set('access_status', accessStatus);
      if (hasAccommodation) sp.set('has_accommodation', 'true');
      const res = await fetch(`/api/v1/destinations?${sp.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { items: ExploreDestinationItem[] };
        setItems(data.items);
      }
    } catch {
      // Keep client-side filtering when offline
    }
  }, [query, upazila, accessStatus, hasAccommodation, isOnline]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchFiltered();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchFiltered]);

  // Client-side instant bilingual/transliteration fallback (works 100% offline too)
  const displayedItems = useMemo(() => {
    let base = items;
    if (!isOnline) {
      if (query.trim()) {
        const ranked = searchDestinations(
          initialItems.map((d) => ({
            destination_id: d.id,
            slug: d.slug,
            name_en: d.name_en,
            name_bn: d.name_bn,
            aliases: d.aliases,
            raw: d,
          })),
          query.trim(),
        );
        base = ranked.map((r) => ({ ...r.item.raw, matched_alias: r.matchedAlias ?? null }));
      } else {
        base = initialItems;
      }
      if (upazila !== 'all') base = base.filter((d) => d.upazila_slug === upazila);
      if (accessStatus !== 'all') {
        base = base.filter((d) => d.official_notice.restriction_type === accessStatus);
      }
      if (hasAccommodation) base = base.filter((d) => d.accommodation_count > 0);
    }
    return base;
  }, [items, initialItems, isOnline, query, upazila, accessStatus, hasAccommodation]);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () =>
      displayedItems.map((d) => ({
        id: d.id,
        slug: d.slug,
        name_en: d.name_en,
        name_bn: d.name_bn,
        destination_type: d.destination_type,
        upazila_slug: d.upazila_slug,
        lat: d.lat,
        lng: d.lng,
        elevation_m: d.elevation_m,
        official_access_status: d.official_notice.restriction_type,
        has_accommodation: d.accommodation_count > 0,
      })),
    [displayedItems],
  );

  const handleSaveOffline = async (slug: string): Promise<void> => {
    setSavingSlug(slug);
    try {
      await savePackBySlug(slug);
    } finally {
      setSavingSlug(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('explore.title')}</h1>
        <p className="mt-2 max-w-3xl text-sm text-emerald-100">{t('explore.subtitle')}</p>
        <p className="mt-3 text-xs text-emerald-200">
          {t('destination.gates.l0_can_browse_vote_save')}
        </p>
      </section>

      <SafetyDisclaimerBanner />

      {/* Search & Filters */}
      <Card className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('explore.search.placeholder')}
              data-testid="explore-search-input"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={upazila}
              onChange={(e) => setUpazila(e.target.value)}
              aria-label={t('explore.filters.upazila')}
              data-testid="filter-upazila"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {UPAZILAS.map((u) => (
                <option key={u.slug} value={u.slug}>
                  {locale === 'bn' ? u.bn : u.en}
                </option>
              ))}
            </select>

            <select
              value={accessStatus}
              onChange={(e) => setAccessStatus(e.target.value)}
              aria-label={t('explore.filters.access_status')}
              data-testid="filter-access-status"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">{t('explore.filters.access_status')}: All</option>
              <option value="open">{t('notices.statuses.open')}</option>
              <option value="restricted">{t('notices.statuses.restricted')}</option>
              <option value="permit_required">{t('notices.statuses.permit_required')}</option>
              <option value="closed">{t('notices.statuses.closed')}</option>
              <option value="unverified">{t('notices.statuses.unverified')}</option>
            </select>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={hasAccommodation}
                onChange={(e) => setHasAccommodation(e.target.checked)}
              />
              <span>{t('explore.filters.has_accommodation')}</span>
            </label>

            <div className="flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`min-h-[40px] rounded-md px-3 text-xs font-semibold ${
                  viewMode === 'list' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t('explore.view_toggle.list')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`min-h-[40px] rounded-md px-3 text-xs font-semibold ${
                  viewMode === 'map' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t('explore.view_toggle.map')}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span data-testid="explore-result-count">
            {t('explore.search.result_count', { count: displayedItems.length })}
          </span>
          {(query || upazila !== 'all' || accessStatus !== 'all' || hasAccommodation) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setUpazila('all');
                setAccessStatus('all');
                setHasAccommodation(false);
              }}
              className="font-semibold text-emerald-800 underline"
            >
              {t('explore.filters.reset')}
            </button>
          )}
        </div>
      </Card>

      {displayedItems.length === 0 ? (
        <EmptyState title={t('explore.search.no_results')} />
      ) : viewMode === 'map' ? (
        <div className="space-y-4">
          <MapCanvas
            markers={mapMarkers}
            layers={{ destinations: true, routes: true, accommodations: true, restrictions: true }}
            selectedId={selectedMarker?.id ?? null}
            onSelectMarker={(m) => setSelectedMarker(m)}
          />
          {selectedMarker && (
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {locale === 'bn' ? selectedMarker.name_bn : selectedMarker.name_en}
                </h2>
                <div className="mt-1 flex items-center gap-2">
                  <AccessStatusBadge status={selectedMarker.official_access_status} />
                </div>
              </div>
              <Link
                href={`/destinations/${selectedMarker.slug}`}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white"
              >
                {t('map.drawer.open_destination')}
              </Link>
            </Card>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {displayedItems.map((dest) => {
            const title = locale === 'bn' ? dest.name_bn : dest.name_en;
            const subtitle = locale === 'bn' ? dest.name_en : dest.name_bn;
            const upazilaLabel = locale === 'bn' ? dest.upazila_name_bn : dest.upazila_name_en;
            const desc = locale === 'bn' ? dest.description_bn : dest.description_en;
            const isSaved = savedSlugs.has(dest.slug);

            return (
              <Card
                key={dest.id}
                data-testid={`destination-card-${dest.slug}`}
                className="flex flex-col justify-between gap-3 transition hover:border-emerald-300"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/destinations/${dest.slug}`}
                        className="text-lg font-bold text-slate-900 hover:text-emerald-800 hover:underline"
                      >
                        {title}
                      </Link>
                      <p className="text-xs text-slate-500">{subtitle}</p>
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {upazilaLabel}
                    </span>
                  </div>

                  {dest.matched_alias && (
                    <p
                      data-testid={`matched-alias-${dest.slug}`}
                      className="mt-1 text-xs font-medium text-emerald-700"
                    >
                      {t('explore.search.matched_via_alias', { alias: dest.matched_alias })}
                    </p>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <AccessStatusBadge status={dest.official_notice.restriction_type} />
                    <TrustBadge label={dest.official_notice.verification_status} short />
                  </div>

                  <div className="mt-2">
                    <FreshnessBadge
                      freshness={dest.official_notice.freshness_state}
                      timestampIso={dest.official_notice.verified_at}
                      kind="verified"
                    />
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-700">
                    {desc}
                  </p>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {t('explore.card.elevation')}: <strong>{dest.elevation_m}m</strong>
                    </span>
                    <span>
                      {t('explore.card.routes_count')}: <strong>{dest.routes_count}</strong> ·
                      Stays: <strong>{dest.accommodation_count}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/destinations/${dest.slug}`}
                      data-testid={`open-destination-${dest.slug}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      {t('explore.card.view_details')}
                    </Link>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={savingSlug === dest.slug || !isOnline}
                      onClick={() => void handleSaveOffline(dest.slug)}
                      data-testid={`save-offline-${dest.slug}`}
                      className="text-xs"
                    >
                      {isSaved
                        ? t('explore.card.saved_offline_badge')
                        : t('destination.actions.save_offline')}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
