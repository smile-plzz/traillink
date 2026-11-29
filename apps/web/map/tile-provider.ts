import type { StyleSpecification } from 'maplibre-gl';
import type { TileProviderConfig } from './types';

/**
 * Tile provider configuration behind `T-208` abstraction.
 * Primary: Self-hosted Bandarban PMTiles / Protomaps (OSM-derived, legally cacheable offline).
 */
export function getActiveTileProviderConfig(): TileProviderConfig {
  const pmtilesUrl =
    typeof process !== 'undefined' && process.env.NEXT_PUBLIC_PMTILES_URL
      ? process.env.NEXT_PUBLIC_PMTILES_URL
      : '/tiles/bandarban.pmtiles';

  const mode =
    typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAP_TILE_PROVIDER
      ? process.env.NEXT_PUBLIC_MAP_TILE_PROVIDER
      : 'protomaps-pmtiles';

  if (mode === 'osm-raster-fallback') {
    return {
      id: 'osm-raster-fallback',
      name: 'OpenStreetMap Standard Raster (Online Only)',
      offlineCacheAllowed: false,
      rasterTileUrlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attributionEn: 'Map data © OpenStreetMap contributors',
      attributionBn: 'মানচিত্র তথ্য © OpenStreetMap অবদানকারীরা',
    };
  }

  return {
    id: 'protomaps-pmtiles',
    name: 'TrailLink Self-Hosted Bandarban PMTiles (Protomaps / OSM)',
    offlineCacheAllowed: true,
    pmtilesUrl,
    attributionEn: 'Map data © OpenStreetMap contributors · TrailLink PMTiles',
    attributionBn: 'মানচিত্র তথ্য © OpenStreetMap অবদানকারীরা · TrailLink PMTiles',
  };
}

/**
 * Builds a clean MapLibre StyleSpecification that works offline or with PMTiles/raster fallback.
 */
export function buildBaseMapStyle(
  config: TileProviderConfig,
  useOfflineVectorGrid = false,
): StyleSpecification {
  if (useOfflineVectorGrid || config.id === 'offline-vector-grid') {
    return {
      version: 8,
      name: 'TrailLink Offline Grid',
      sources: {},
      layers: [
        {
          id: 'offline-background',
          type: 'background',
          paint: { 'background-color': '#f1f5f9' },
        },
      ],
    };
  }

  if (config.id === 'osm-raster-fallback' && config.rasterTileUrlTemplate) {
    return {
      version: 8,
      name: config.name,
      sources: {
        osm: {
          type: 'raster',
          tiles: [config.rasterTileUrlTemplate],
          tileSize: 256,
          attribution: config.attributionEn,
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#eef2f6' } },
        { id: 'osm-tiles', type: 'raster', source: 'osm' },
      ],
    };
  }

  // Self-hosted PMTiles vector/base style with safe background if PMTiles asset isn't fetched yet
  return {
    version: 8,
    name: config.name,
    sources: config.pmtilesUrl
      ? {
          protomaps: {
            type: 'vector',
            url: `pmtiles://${config.pmtilesUrl}`,
            attribution: config.attributionEn,
          },
        }
      : {},
    layers: [
      {
        id: 'bandarban-terrain-bg',
        type: 'background',
        paint: { 'background-color': '#eef3ee' },
      },
    ],
  };
}
