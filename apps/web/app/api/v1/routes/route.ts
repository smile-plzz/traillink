import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canCreateRouteProposal, isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import {
  checkIdempotency,
  getStoreAndPrincipal,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import {
  getActiveNoticeForDestination,
  newUuid,
  recordIdempotency,
  saveStore,
  type RouteRecord,
  type RouteStopRecord,
} from '@/server/store';

const CreateRouteSchema = z.object({
  name_en: z.string().min(3).max(160),
  name_bn: z.string().min(2).max(160),
  description_en: z.string().min(5).max(2000),
  description_bn: z.string().min(2).max(2000),
  difficulty: z.enum(['easy', 'moderate', 'hard', 'challenging']),
  distance_km: z.number().positive().max(500),
  elevation_gain_m: z.number().min(0).max(15000),
  estimated_duration_hr: z.number().positive().max(300),
  season_notes_en: z.string().max(1000).default(''),
  season_notes_bn: z.string().max(1000).default(''),
  is_public: z.boolean().default(true),
  destination_slugs: z.array(z.string().min(1)).min(2).max(20),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  const items = state.routes
    .filter(
      (r) =>
        (r.moderation_status === 'published' && r.is_public) ||
        (principal.user_id && r.author_id === principal.user_id) ||
        isActiveAdmin(principal),
    )
    .map((r) => ({
      ...r,
      governing_notices: r.stops.map((s) => ({
        destination_id: s.destination_id,
        slug: s.slug,
        name_en: s.name_en,
        name_bn: s.name_bn,
        notice: getActiveNoticeForDestination(state, s.destination_id),
      })),
      disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
      disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
    }));

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  if (!canCreateRouteProposal(principal)) {
    return apiError(
      403,
      'INSUFFICIENT_VERIFICATION_TIER',
      'errors.http.403_forbidden_tier',
      'Active L1+ account required to propose routes.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, CreateRouteSchema);
  if (!parsed.ok) return parsed.response;

  const { actorScope, check } = checkIdempotency(
    state,
    principal,
    req,
    idem.key,
    'POST /routes',
    parsed.data,
  );
  if (check.kind === 'conflict') {
    return apiError(
      409,
      'IDEMPOTENCY_KEY_CONFLICT',
      'errors.http.409_frozen_item',
      'Idempotency-Key reused with different route payload.',
    );
  }
  if (check.kind === 'replay') {
    return NextResponse.json(check.body, { status: check.status });
  }

  const sensitivity = evaluateSection74Sensitivity({
    title: parsed.data.name_en,
    body: `${parsed.data.description_en}\n${parsed.data.description_bn}`,
  });
  if (sensitivity.isSensitive) {
    return apiError(
      422,
      'TACTICAL_CONTENT_PROHIBITED',
      'errors.http.422_validation_failed',
      'Routes may not include tactical security or restriction-circumvention instructions.',
    );
  }

  const stops: RouteStopRecord[] = [];
  for (let i = 0; i < parsed.data.destination_slugs.length; i++) {
    const slug = parsed.data.destination_slugs[i]!;
    const dest = state.destinations.find((d) => d.slug === slug || d.id === slug);
    if (!dest) {
      return apiError(
        422,
        'VALIDATION_ERROR',
        'errors.http.422_validation_failed',
        `Unknown destination stop: ${slug}`,
      );
    }
    stops.push({
      stop_order: i + 1,
      destination_id: dest.id,
      slug: dest.slug,
      name_en: dest.name_en,
      name_bn: dest.name_bn,
      waypoint_type: dest.destination_type === 'para' ? 'para_stop' : 'landmark',
      lat: dest.lat,
      lng: dest.lng,
    });
  }

  const now = new Date().toISOString();
  const baseSlug = parsed.data.name_en
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  const slug = `${baseSlug || 'route'}-${Date.now().toString(36)}`;

  const newRoute: RouteRecord = {
    id: newUuid(),
    slug,
    name_en: parsed.data.name_en.trim(),
    name_bn: parsed.data.name_bn.trim(),
    description_en: parsed.data.description_en.trim(),
    description_bn: parsed.data.description_bn.trim(),
    difficulty: parsed.data.difficulty,
    distance_km: parsed.data.distance_km,
    elevation_gain_m: parsed.data.elevation_gain_m,
    estimated_duration_hr: parsed.data.estimated_duration_hr,
    season_notes_en: parsed.data.season_notes_en.trim(),
    season_notes_bn: parsed.data.season_notes_bn.trim(),
    source_type: isActiveAdmin(principal) ? 'canonical_verified' : 'community_contributed',
    author_id: principal.user_id,
    is_public: parsed.data.is_public,
    moderation_status: isActiveAdmin(principal) ? 'published' : 'pending_review',
    current_version: 1,
    stops,
    versions: [
      {
        version: 1,
        edited_by: principal.user_id,
        change_note: 'Initial route submission',
        distance_km: parsed.data.distance_km,
        elevation_gain_m: parsed.data.elevation_gain_m,
        estimated_duration_hr: parsed.data.estimated_duration_hr,
        stops,
        created_at: now,
      },
    ],
    created_at: now,
    updated_at: now,
  };

  state.routes.push(newRoute);
  const body = {
    item: newRoute,
    disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
    disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
  };
  recordIdempotency(state, {
    actor_scope: actorScope,
    idempotency_key: idem.key,
    endpoint: 'POST /routes',
    request_sha256: check.requestSha256,
    http_status: 201,
    response_body: body,
  });
  saveStore(state);
  return NextResponse.json(body, { status: 201 });
}
