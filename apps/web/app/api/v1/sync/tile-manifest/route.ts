import { NextResponse } from 'next/server';
import { getActiveTileProviderConfig } from '@/map/tile-provider';
import { BANDARBAN_DEFAULT_BOUNDS } from '@/map/types';

export async function GET(): Promise<NextResponse> {
  const provider = getActiveTileProviderConfig();
  return NextResponse.json({
    provider_id: provider.id,
    provider_name: provider.name,
    offline_cache_allowed: provider.offlineCacheAllowed,
    pmtiles_url: provider.pmtilesUrl ?? null,
    max_tiles_per_pack: 600,
    max_tile_mb_per_pack: 12,
    global_offline_budget_mb: 50,
    corridor_bounds: BANDARBAN_DEFAULT_BOUNDS,
    attribution_en: provider.attributionEn,
    attribution_bn: provider.attributionBn,
  });
}
