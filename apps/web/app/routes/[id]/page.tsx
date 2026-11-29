import Link from 'next/link';
import { notFound } from 'next/navigation';
import React from 'react';
import {
  AccessStatusBadge,
  Card,
  SafetyDisclaimerBanner,
  TrustBadge,
} from '../../../components/ui';
import { MapCanvas } from '../../../map/MapCanvas';
import { getActiveNoticeForDestination, loadStore } from '../../../server/store';

export const dynamic = 'force-dynamic';

export default async function RouteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  const state = loadStore();
  const route = state.routes.find((r) => r.id === id || r.slug === id);
  if (!route) {
    notFound();
  }

  const governingNotices = route.stops.map((s) => ({
    stop: s,
    notice: getActiveNoticeForDestination(state, s.destination_id),
  }));

  return (
    <div className="space-y-6">
      <SafetyDisclaimerBanner />

      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="rounded bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
              {route.source_type === 'canonical_verified' ? 'Curated Route' : 'Community Route'} · v
              {route.current_version}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{route.name_en}</h1>
            <p className="text-sm text-slate-600">{route.name_bn}</p>
          </div>
          <span className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold uppercase text-slate-700">
            {route.difficulty}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-slate-700">{route.description_en}</p>
        <p className="text-sm leading-relaxed text-slate-600">{route.description_bn}</p>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
          <div>
            <span className="text-slate-500">Distance</span>
            <p className="font-bold text-slate-900">{route.distance_km} km</p>
          </div>
          <div>
            <span className="text-slate-500">Elevation Gain</span>
            <p className="font-bold text-slate-900">+{route.elevation_gain_m} m</p>
          </div>
          <div>
            <span className="text-slate-500">Estimated Duration</span>
            <p className="font-bold text-slate-900">~{route.estimated_duration_hr} hrs</p>
          </div>
          <div>
            <span className="text-slate-500">Mode</span>
            <p className="font-bold text-slate-900">Static reference (no live GPS)</p>
          </div>
        </div>
      </Card>

      <MapCanvas
        markers={governingNotices.map(({ stop, notice }) => ({
          id: stop.destination_id,
          slug: stop.slug,
          name_en: stop.name_en,
          name_bn: stop.name_bn,
          destination_type: stop.waypoint_type,
          upazila_slug: 'bandarban',
          lat: stop.lat,
          lng: stop.lng,
          official_access_status: notice.restriction_type,
        }))}
        routes={[
          {
            id: route.id,
            slug: route.slug,
            name_en: route.name_en,
            name_bn: route.name_bn,
            difficulty: route.difficulty,
            coordinates: route.stops.map((s) => [s.lng, s.lat]),
          },
        ]}
        layers={{ destinations: true, routes: true, accommodations: false, restrictions: true }}
      />

      <Card className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Ordered Stops & Governing Access Notices
        </h2>
        <div className="space-y-2">
          {governingNotices.map(({ stop, notice }) => (
            <div
              key={`${stop.destination_id}-${stop.stop_order}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
            >
              <div>
                <Link
                  href={`/destinations/${stop.slug}`}
                  className="text-sm font-bold text-emerald-900 hover:underline"
                >
                  {stop.stop_order}. {stop.name_en} ({stop.name_bn})
                </Link>
                <p className="text-xs text-slate-500">{stop.waypoint_type}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AccessStatusBadge status={notice.restriction_type} />
                <TrustBadge label={notice.verification_status} short />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
          Version History
        </h2>
        {route.versions.map((v) => (
          <div key={v.version} className="text-xs text-slate-700">
            <strong>v{v.version}</strong> — {v.change_note} ({v.distance_km} km, +
            {v.elevation_gain_m}
            m)
          </div>
        ))}
      </Card>
    </div>
  );
}
