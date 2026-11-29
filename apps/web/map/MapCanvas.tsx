'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BANDARBAN_DEFAULT_BOUNDS,
  BANDARBAN_DEFAULT_CENTER,
  BANDARBAN_DEFAULT_ZOOM,
  type GeoBounds,
  type MapLayerVisibility,
  type MapMarkerItem,
  type MapRouteOverlay,
  type OfficialAccessStatus,
} from './types';
import { buildBaseMapStyle, getActiveTileProviderConfig } from './tile-provider';
import { useI18n } from '../i18n';

const STATUS_COLOR: Record<OfficialAccessStatus, string> = {
  open: '#15803d',
  restricted: '#b45309',
  permit_required: '#1d4ed8',
  closed: '#b91c1c',
  seasonal_closure: '#7e22ce',
  unverified: '#475569',
};

export interface MapCanvasProps {
  markers: readonly MapMarkerItem[];
  routes?: readonly MapRouteOverlay[];
  layers: MapLayerVisibility;
  selectedId?: string | null;
  onSelectMarker?: (marker: MapMarkerItem) => void;
  onBoundsChange?: (bounds: GeoBounds) => void;
  className?: string;
}

/**
 * Interactive MapLibre GL JS canvas behind TrailLink's tile provider abstraction (`T-208`).
 * Falls back gracefully to an interactive SVG coordinate-grid overlay when WebGL or tiles
 * are unavailable (offline uncached areas / headless test environments), never blanking pins/routes.
 */
export function MapCanvas({
  markers,
  routes = [],
  layers,
  selectedId,
  onSelectMarker,
  onBoundsChange,
  className = '',
}: MapCanvasProps): React.JSX.Element {
  const { locale, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<{
    remove: () => void;
    fitBounds: (b: [[number, number], [number, number]], opts?: Record<string, unknown>) => void;
  } | null>(null);
  const [webglReady, setWebglReady] = useState(false);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const providerConfig = useMemo(() => getActiveTileProviderConfig(), []);

  useEffect(() => {
    let cancelled = false;
    async function initMap(): Promise<void> {
      if (!containerRef.current) return;
      try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (!gl) {
          setOfflineFallback(true);
          return;
        }
        const maplibre = await import('maplibre-gl');
        const pmtiles = await import('pmtiles');
        if (cancelled || !containerRef.current) return;

        const protocol = new pmtiles.Protocol();
        try {
          maplibre.default.addProtocol('pmtiles', protocol.tile);
        } catch {
          // Protocol already registered across HMR/rerenders
        }

        const style = buildBaseMapStyle(providerConfig, !navigator.onLine);
        const map = new maplibre.default.Map({
          container: containerRef.current,
          style,
          center: BANDARBAN_DEFAULT_CENTER,
          zoom: BANDARBAN_DEFAULT_ZOOM,
          attributionControl: false,
        });

        map.on('load', () => {
          if (!cancelled) setWebglReady(true);
        });
        map.on('error', () => {
          if (!cancelled) setOfflineFallback(true);
        });
        map.on('moveend', () => {
          if (!onBoundsChange) return;
          const b = map.getBounds();
          onBoundsChange({
            minLng: b.getWest(),
            minLat: b.getSouth(),
            maxLng: b.getEast(),
            maxLat: b.getNorth(),
          });
        });

        mapInstanceRef.current = map;
      } catch {
        if (!cancelled) setOfflineFallback(true);
      }
    }

    void initMap();
    return () => {
      cancelled = true;
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
    };
  }, [providerConfig, onBoundsChange]);

  const handleResetBounds = (): void => {
    mapInstanceRef.current?.fitBounds(
      [
        [BANDARBAN_DEFAULT_BOUNDS.minLng, BANDARBAN_DEFAULT_BOUNDS.minLat],
        [BANDARBAN_DEFAULT_BOUNDS.maxLng, BANDARBAN_DEFAULT_BOUNDS.maxLat],
      ],
      { padding: 24, duration: 300 },
    );
  };

  const visibleMarkers = useMemo(
    () =>
      markers.filter((m) => {
        if (layers.accommodations && !layers.destinations && m.has_accommodation) return true;
        if (!layers.destinations && !layers.restrictions) return false;
        if (layers.restrictions && !layers.destinations) {
          return m.official_access_status !== 'open' && m.official_access_status !== 'unverified';
        }
        return layers.destinations;
      }),
    [markers, layers],
  );

  // Project lng/lat cleanly into 0..1000 SVG coordinate space for overlay & offline/no-WebGL fallback
  const project = (lng: number, lat: number): { x: number; y: number } => {
    const xRatio =
      (lng - BANDARBAN_DEFAULT_BOUNDS.minLng) /
      (BANDARBAN_DEFAULT_BOUNDS.maxLng - BANDARBAN_DEFAULT_BOUNDS.minLng);
    const yRatio =
      1 -
      (lat - BANDARBAN_DEFAULT_BOUNDS.minLat) /
        (BANDARBAN_DEFAULT_BOUNDS.maxLat - BANDARBAN_DEFAULT_BOUNDS.minLat);
    return {
      x: Math.max(30, Math.min(970, xRatio * 1000)),
      y: Math.max(30, Math.min(570, yRatio * 600)),
    };
  };

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-xl border border-slate-300 bg-emerald-50/40 ${className}`}
      data-testid="map-canvas"
    >
      {/* Persistent Non-Permission Safety Disclaimer (FR-05.06, G-03) */}
      <div
        role="note"
        data-testid="map-safety-disclaimer"
        className="z-20 border-b border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
      >
        {t('map.disclaimer_banner')}
      </div>

      {/* Canvas + Interactive GeoJSON/Vector Overlay */}
      <div className="relative h-[420px] w-full sm:h-[520px]">
        <div ref={containerRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />

        {/* Coordinate grid + GeoJSON routes + clickable destination pins (always interactive, offline-safe) */}
        <svg
          viewBox="0 0 1000 600"
          className={`relative z-10 h-full w-full ${webglReady && !offlineFallback ? 'bg-transparent' : 'bg-gradient-to-br from-emerald-50 via-slate-50 to-sky-50'}`}
          role="img"
          aria-label={t('map.title')}
        >
          <defs>
            <pattern id="bandarban-grid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#cbd5e1" strokeWidth="0.6" />
            </pattern>
          </defs>
          {(!webglReady || offlineFallback) && (
            <rect width="1000" height="600" fill="url(#bandarban-grid)" />
          )}

          {/* Trail Routes Layer */}
          {layers.routes &&
            routes.map((route) => {
              const pts = route.coordinates
                .map(([lng, lat]) => {
                  const p = project(lng, lat);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polyline
                  key={route.id}
                  points={pts}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="3"
                  strokeDasharray="8 4"
                  strokeLinecap="round"
                />
              );
            })}

          {/* Destination Markers */}
          {visibleMarkers.map((marker) => {
            const { x, y } = project(marker.lng, marker.lat);
            const fill = STATUS_COLOR[marker.official_access_status] ?? '#475569';
            const isSelected = selectedId === marker.id;
            const label = locale === 'bn' ? marker.name_bn : marker.name_en;
            return (
              <g
                key={marker.id}
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectMarker?.(marker)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectMarker?.(marker);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`${label} — ${t(`notices.statuses.${marker.official_access_status}`)}`}
                data-testid={`map-marker-${marker.slug}`}
                className="cursor-pointer focus:outline-none"
              >
                <circle
                  r={isSelected ? 12 : 8}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 3 : 2}
                />
                <text
                  x={12}
                  y={4}
                  fontSize="12"
                  fontWeight={isSelected ? '700' : '600'}
                  fill="#0f172a"
                  className="pointer-events-none select-none"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Controls */}
        <div className="absolute right-3 top-3 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleResetBounds}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow hover:bg-white"
          >
            {t('map.controls.reset_bandarban_bounds')}
          </button>
        </div>

        {/* Attribution & Offline Fallback Status (FR-05.07, FR-05.08) */}
        <div className="absolute bottom-2 left-2 right-2 z-20 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span
            data-testid="map-attribution"
            className="rounded bg-white/90 px-2 py-1 font-medium text-slate-700 shadow-sm"
          >
            {locale === 'bn' ? providerConfig.attributionBn : providerConfig.attributionEn}
          </span>
          {offlineFallback && (
            <span className="rounded bg-slate-800/90 px-2 py-1 font-medium text-white shadow-sm">
              {t('map.offline.uncached_area_fallback')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
