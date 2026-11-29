import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { getActiveNoticeForDestination, saveStore } from '@/server/store';

const EditRouteSchema = z.object({
  distance_km: z.number().positive().max(500).optional(),
  elevation_gain_m: z.number().min(0).max(15000).optional(),
  estimated_duration_hr: z.number().positive().max(300).optional(),
  season_notes_en: z.string().max(1000).optional(),
  season_notes_bn: z.string().max(1000).optional(),
  change_note: z.string().min(3).max(300),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  const route = state.routes.find((r) => r.id === id || r.slug === id);
  if (!route) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Route not found.');
  }
  if (
    route.moderation_status !== 'published' &&
    route.author_id !== principal.user_id &&
    !isActiveAdmin(principal)
  ) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Route not found.');
  }

  return NextResponse.json({
    route,
    governing_notices: route.stops.map((s) => ({
      destination_id: s.destination_id,
      slug: s.slug,
      name_en: s.name_en,
      name_bn: s.name_bn,
      notice: getActiveNoticeForDestination(state, s.destination_id),
    })),
    disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
    disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  const route = state.routes.find((r) => r.id === id || r.slug === id);
  if (!route) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Route not found.');
  }
  if (route.author_id !== principal.user_id && !isActiveAdmin(principal)) {
    return apiError(403, 'FORBIDDEN_ROLE', 'errors.http.403_forbidden_tier', 'Not allowed.');
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, EditRouteSchema);
  if (!parsed.ok) return parsed.response;

  const now = new Date().toISOString();
  route.distance_km = parsed.data.distance_km ?? route.distance_km;
  route.elevation_gain_m = parsed.data.elevation_gain_m ?? route.elevation_gain_m;
  route.estimated_duration_hr = parsed.data.estimated_duration_hr ?? route.estimated_duration_hr;
  if (parsed.data.season_notes_en !== undefined) {
    route.season_notes_en = parsed.data.season_notes_en;
  }
  if (parsed.data.season_notes_bn !== undefined) {
    route.season_notes_bn = parsed.data.season_notes_bn;
  }
  route.current_version += 1;
  route.updated_at = now;
  route.versions.push({
    version: route.current_version,
    edited_by: principal.user_id,
    change_note: parsed.data.change_note.trim(),
    distance_km: route.distance_km,
    elevation_gain_m: route.elevation_gain_m,
    estimated_duration_hr: route.estimated_duration_hr,
    stops: route.stops,
    created_at: now,
  });

  saveStore(state);
  return NextResponse.json({ route });
}
