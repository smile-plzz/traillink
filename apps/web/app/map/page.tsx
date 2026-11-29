'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { AccessStatusBadge, Card, SafetyDisclaimerBanner } from '../../components/ui';
import { useI18n } from '../../i18n';
import { MapCanvas } from '../../map/MapCanvas';
import type { MapLayerVisibility, MapMarkerItem, MapRouteOverlay } from '../../map/types';
import type { ExploreDestinationItem } from '../../explore/ExploreClient';

export default function MapPage(): React.JSX.Element {
  const { locale, t } = useI18n();
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [routes, setRoutes] = useState<MapRouteOverlay[]>([]);
  const [selected, setSelected] = useState<MapMarkerItem | null>(null);
  const [layers, setLayers] = useState<MapLayerVisibility>({
    destinations: true,
    routes: true,
    accommodations: true,
    restrictions: true,
  });

  useEffect(() => {
    async function load(): Promise<void> {
      try {
        const [dRes, rRes] = await Promise.all([
          fetch('/api/v1/destinations'),
          fetch('/api/v1/routes'),
        ]);
        if (dRes.ok) {
          const dJson = (await dRes.json()) as { items: ExploreDestinationItem[] };
          setMarkers(
            dJson.items.map((d) => ({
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
          );
        }
        if (rRes.ok) {
          const rJson = (await rRes.json()) as {
            items: Array<{
              id: string;
              slug: string;
              name_en: string;
              name_bn: string;
              difficulty: string;
              stops: Array<{ lng: number; lat: number }>;
            }>;
          };
          setRoutes(
            rJson.items.map((r) => ({
              id: r.id,
              slug: r.slug,
              name_en: r.name_en,
              name_bn: r.name_bn,
              difficulty: r.difficulty,
              coordinates: r.stops.map((s) => [s.lng, s.lat]),
            })),
          );
        }
      } catch {
        // Safe offline fallback
      }
    }
    void load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-slate-900">{t('map.title')}</h1>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {(
            [
              ['destinations', t('map.layers.destinations')],
              ['routes', t('map.layers.trail_routes')],
              ['accommodations', t('map.layers.accommodations')],
              ['restrictions', t('map.layers.official_restrictions')],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              <input
                type="checkbox"
                checked={layers[key]}
                onChange={(e) => setLayers((prev) => ({ ...prev, [key]: e.target.checked }))}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      <SafetyDisclaimerBanner />

      <MapCanvas
        markers={markers}
        routes={routes}
        layers={layers}
        selectedId={selected?.id ?? null}
        onSelectMarker={(m) => setSelected(m)}
      />

      {selected && (
        <Card
          data-testid="map-marker-drawer"
          className="flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {locale === 'bn' ? selected.name_bn : selected.name_en}
            </h2>
            <p className="text-xs text-slate-500">
              {locale === 'bn' ? selected.name_en : selected.name_bn} · {selected.elevation_m} m
            </p>
            <div className="mt-2">
              <AccessStatusBadge status={selected.official_access_status} />
            </div>
          </div>
          <Link
            href={`/destinations/${selected.slug}`}
            className="inline-flex min-h-[44px] items-center rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            {t('map.drawer.open_destination')}
          </Link>
        </Card>
      )}
    </div>
  );
}
