import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import {
  checkIdempotency,
  getStoreAndPrincipal,
  isFutureIsoDate,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { consumeAtomicRateLimitBucket } from '@/server/rate-limit';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import {
  newUuid,
  recordIdempotency,
  saveStore,
  serializePostForPublic,
  type PostRecord,
} from '@/server/store';

const CreatePostSchema = z.object({
  destination_id: z.string().min(1),
  route_id: z.string().nullable().optional(),
  category: z.enum([
    'trail_condition',
    'water_weather',
    'transport',
    'general_note',
    'sensitive_safety',
  ]),
  title: z.string().max(160).nullable().optional(),
  body: z.string().min(5).max(4000),
  language: z.enum(['en', 'bn']),
  observed_at: z.string().min(8),
  sensitivity_flagged_by_user: z.boolean().optional(),
  media_ids: z.array(z.string().min(1)).max(3).optional(),
  idempotency_key: z.string().optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  const destFilter = req.nextUrl.searchParams.get('destination_id');
  const sortMode = req.nextUrl.searchParams.get('sort') ?? 'recent';

  const visible = state.posts.filter((p) => {
    if (destFilter && p.destination_id !== destFilter) return false;
    return (
      p.moderation_status === 'published' ||
      p.moderation_status === 'flagged' ||
      (p.moderation_status === 'restricted' && p.is_sanitized_summary)
    );
  });

  const items = visible.map((p) => serializePostForPublic(state, p, principal.user_id));
  items.sort((a, b) => {
    if (sortMode === 'useful') {
      return b.vote_summary.useful - a.vote_summary.useful;
    }
    return new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime();
  });

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  if (!canContributeCommunity(principal)) {
    return apiError(
      403,
      'INSUFFICIENT_VERIFICATION_TIER',
      'errors.http.403_forbidden_tier',
      'Active account required to publish posts.',
    );
  }

  const parsed = await parseJsonBody(req, CreatePostSchema);
  if (!parsed.ok) return parsed.response;

  const idem = requireIdempotencyKey(req, parsed.data.idempotency_key ?? null);
  if (!idem.ok) return idem.response;

  const { actorScope, check } = checkIdempotency(
    state,
    principal,
    req,
    idem.key,
    'POST /posts',
    parsed.data,
  );
  if (check.kind === 'conflict') {
    return apiError(
      409,
      'IDEMPOTENCY_PAYLOAD_MISMATCH',
      'errors.http.409_frozen_item',
      'Idempotency key already used with different payload.',
    );
  }
  if (check.kind === 'replay') {
    return NextResponse.json(check.body, { status: check.status });
  }

  if (isFutureIsoDate(parsed.data.observed_at)) {
    return apiError(
      422,
      'FUTURE_OBSERVED_AT',
      'errors.http.422_future_observed_at',
      'Observation date cannot be in the future.',
    );
  }

  const dest = state.destinations.find(
    (d) => d.id === parsed.data.destination_id || d.slug === parsed.data.destination_id,
  );
  if (!dest) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  // 24h new-account rate limit protection
  const isNew =
    principal.created_at !== null &&
    Date.now() - new Date(principal.created_at).getTime() < 24 * 3600 * 1000;
  const rl = consumeAtomicRateLimitBucket(`posts:${principal.user_id}`, isNew ? 10 : 30, 24 * 3600);
  if (!rl.allowed) {
    return apiError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'errors.http.429_rate_limited_retry',
      'Daily post limit reached.',
      undefined,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  const sensitivity = evaluateSection74Sensitivity({
    title: parsed.data.title ?? null,
    body: parsed.data.body,
    category: parsed.data.category,
    sensitivityFlaggedByUser: parsed.data.sensitivity_flagged_by_user,
  });

  const now = new Date().toISOString();
  const postId = newUuid();
  const mediaIds = parsed.data.media_ids ?? [];

  const post: PostRecord = {
    id: postId,
    destination_id: dest.id,
    route_id: parsed.data.route_id ?? null,
    author_id: principal.user_id,
    author_name: principal.display_name,
    author_tier_snapshot: principal.verification_tier,
    category: parsed.data.category,
    title: parsed.data.title?.trim() || null,
    body: parsed.data.body.trim(),
    redacted_summary: null,
    is_sanitized_summary: false,
    language: parsed.data.language,
    observed_at: parsed.data.observed_at,
    published_at: sensitivity.isSensitive ? null : now,
    created_at: now,
    edited_at: null,
    moderation_status: sensitivity.isSensitive ? 'withheld_review' : 'published',
    withhold_reason: sensitivity.isSensitive ? 'safety_7_4' : null,
    purge_after_at: null,
    media_ids: mediaIds,
  };

  state.posts.push(post);

  if (sensitivity.isSensitive) {
    state.post_sensitivity_screenings.push({
      id: newUuid(),
      post_id: postId,
      rule_hits: sensitivity.ruleHits,
      created_at: now,
    });
    // Keep attached media quarantined
    for (const m of state.media) {
      if (mediaIds.includes(m.id) && m.uploader_id === principal.user_id) {
        m.post_id = postId;
        m.storage_bucket = 'private-quarantine';
      }
    }
    const ackBody = {
      id: postId,
      moderation_status: 'withheld_review',
      withhold_reason: 'safety_7_4',
      message_key: 'posts.withheld.author_confirmation_body',
      message:
        'Your submission was routed privately for Section 7.4 safety review and is not publicly visible.',
    };
    recordIdempotency(state, {
      actor_scope: actorScope,
      idempotency_key: idem.key,
      endpoint: 'POST /posts',
      request_sha256: check.requestSha256,
      http_status: 202,
      response_body: ackBody,
    });
    saveStore(state);
    return NextResponse.json(ackBody, { status: 202 });
  }

  // Promote validated uploaded media to public bucket on published post
  for (const m of state.media) {
    if (mediaIds.includes(m.id) && m.uploader_id === principal.user_id) {
      m.post_id = postId;
      m.storage_bucket = 'public-media';
    }
  }

  const createdBody = {
    item: serializePostForPublic(state, post, principal.user_id),
  };
  recordIdempotency(state, {
    actor_scope: actorScope,
    idempotency_key: idem.key,
    endpoint: 'POST /posts',
    request_sha256: check.requestSha256,
    http_status: 201,
    response_body: createdBody,
  });
  saveStore(state);
  return NextResponse.json(createdBody, { status: 201 });
}
