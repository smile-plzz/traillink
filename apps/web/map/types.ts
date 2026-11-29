/**
 * Provider-agnostic map abstraction types (`T-208`, `FR-05.01`..`08`).
 * Switching tile providers requires changing TileProviderConfig only — zero feature component edits.
 */

export type OfficialAccessStatus =
  | 'open'
  | 'restricted'
  | 'permit_required'
  | 'closed'
  | 'seasonal_closure'
  | 'unverified';

export interface GeoBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export const BANDARBAN_DEFAULT_BOUNDS: GeoBounds = {
  minLng: 91.95,
  minLat: 20.9,
  maxLng: 92.85,
  maxLat: 22.55,
};

export const BANDARBAN_DEFAULT_CENTER: [number, number] = [92.34, 21.85];
export const BANDARBAN_DEFAULT_ZOOM = 9.5;

export interface TileProviderConfig {
  id: 'protomaps-pmtiles' | 'osm-raster-fallback' | 'offline-vector-grid';
  name: string;
  offlineCacheAllowed: boolean;
  pmtilesUrl?: string;
  rasterTileUrlTemplate?: string;
  attributionEn: string;
  attributionBn: string;
}

export interface MapMarkerItem {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  destination_type: string;
  upazila_slug: string;
  lat: number;
  lng: number;
  elevation_m?: number | null;
  official_access_status: OfficialAccessStatus;
  has_accommodation?: boolean;
}

export interface MapRouteOverlay {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  difficulty: string;
  coordinates: Array<[number, number]>; // [lng, lat]
}

export interface MapLayerVisibility {
  destinations: boolean;
  routes: boolean;
  accommodations: boolean;
  restrictions: boolean;
}
