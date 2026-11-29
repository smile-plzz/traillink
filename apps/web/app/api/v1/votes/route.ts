import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  computeEphemeralSubnetHash,
  resolveAnonymousVotingIdentity,
  setAnonymousVotingCookie,
} from '@/auth/session';
import { apiError } from '@/server/errors';
import {
  checkIdempotency,
  getStoreAndPrincipal,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { consumeAtomicRateLimitBucket, verifyTurnstileChallenge } from '@/server/rate-limit';
import { computeVoteSummary, newUuid, recordIdempotency, saveStore } from '@/server/store';

const VoteSchema = z.object({
  post_id: z.string().min(1),
  vote_type: z.enum(['useful', 'not_useful', 'corroborate', 'outdated']),
  is_active: z.boolean().default(true),
  challenge_token: z.string().optional(),
  idempotency_key: z.string().optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state } = getStoreAndPrincipal(req);
  const postId = req.nextUrl.searchParams.get('post_id');
  if (!postId) {
    return apiError(400, 'BAD_REQUEST', 'errors.http.422_validation_failed', 'post_id required.');
  }
  return NextResponse.json({
    post_id: postId,
    vote_summary: computeVoteSummary(state, postId),
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  const anon = resolveAnonymousVotingIdentity(req);
  if (!principal.is_authenticated && anon.invalidCookie) {
    return apiError(
      400,
      'INVALID_ANON_VOTING_COOKIE',
      'errors.http.422_validation_failed',
      'Invalid anonymous voting cookie.',
    );
  }

  const parsed = await parseJsonBody(req, VoteSchema);
  if (!parsed.ok) return parsed.response;

  const idem = requireIdempotencyKey(req, parsed.data.idempotency_key ?? null);
  if (!idem.ok) return idem.response;

  const { actorScope, check } = checkIdempotency(
    state,
    principal,
    req,
    idem.key,
    'POST /votes',
    parsed.data,
  );
  if (check.kind === 'conflict') {
    return apiError(
      409,
      'IDEMPOTENCY_PAYLOAD_MISMATCH',
      'errors.http.409_frozen_item',
      'Idempotency key conflict on vote.',
    );
  }
  if (check.kind === 'replay') {
    return NextResponse.json(check.body, { status: check.status });
  }

  const post = state.posts.find((p) => p.id === parsed.data.post_id);
  if (!post) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
  }
  // FR-VOT-09: voting is frozen on all non-published posts
  if (post.moderation_status !== 'published') {
    return apiError(
      409,
      'VOTING_FROZEN_ON_MODERATED_ITEM',
      'voting.frozen_moderated_item',
      'Voting is frozen while this item is under moderation or restricted.',
    );
  }

  // Atomic rate limiting + burst anomaly detection (zero raw IP persisted)
  const identityKey = principal.user_id ? `u:${principal.user_id}` : `a:${anon.identityDigest}`;
  const perMinute = consumeAtomicRateLimitBucket(`vote:id:${identityKey}`, 20, 60);
  if (!perMinute.allowed) {
    return apiError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'voting.rate_limited_notice',
      'Too many votes in a short window. Please wait.',
      undefined,
      { 'Retry-After': String(perMinute.retryAfterSeconds) },
    );
  }

  const subnetHash = computeEphemeralSubnetHash(req);
  const targetBurst = consumeAtomicRateLimitBucket(`vote:burst:${post.id}:${subnetHash}`, 15, 60);
  if (!targetBurst.allowed) {
    const turnstileToken =
      req.headers.get('x-turnstile-token') ?? parsed.data.challenge_token ?? null;
    const challengeOk = await verifyTurnstileChallenge(turnstileToken);
    if (!challengeOk) {
      const now = new Date();
      state.vote_anomaly_events.push({
        id: newUuid(),
        post_id: post.id,
        ephemeral_signal_hash: subnetHash,
        anomaly_type: 'burst_velocity',
        count_in_window: targetBurst.currentCount,
        created_at: now.toISOString(),
        expires_at: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      });
      saveStore(state);
      return apiError(
        428,
        'CHALLENGE_REQUIRED',
        'voting.rate_limited_notice',
        'Verification challenge required due to burst voting velocity.',
        {
          provider: 'turnstile',
          site_key: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || 'local-dev-turnstile',
          retry_after_seconds: targetBurst.retryAfterSeconds,
        },
        { 'Retry-After': String(targetBurst.retryAfterSeconds) },
      );
    }
  }

  const nowIso = new Date().toISOString();
  const existingVote = state.votes.find((v) =>
    principal.user_id
      ? v.post_id === post.id && v.user_id === principal.user_id
      : v.post_id === post.id && v.anonymous_voting_digest === anon.identityDigest,
  );

  let outcome: 'created' | 'updated' | 'retracted' = 'created';
  let statusCode = 201;

  if (existingVote) {
    statusCode = 200;
    if (!parsed.data.is_active) {
      existingVote.is_active = false;
      existingVote.updated_at = nowIso;
      outcome = 'retracted';
    } else {
      existingVote.vote_type = parsed.data.vote_type;
      existingVote.is_active = true;
      existingVote.updated_at = nowIso;
      outcome = 'updated';
    }
  } else {
    state.votes.push({
      id: newUuid(),
      post_id: post.id,
      user_id: principal.user_id,
      anonymous_voting_digest: principal.user_id ? null : anon.identityDigest,
      vote_type: parsed.data.vote_type,
      is_active: parsed.data.is_active,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  const body = {
    outcome,
    post_id: post.id,
    vote_summary: computeVoteSummary(state, post.id),
  };
  recordIdempotency(state, {
    actor_scope: actorScope,
    idempotency_key: idem.key,
    endpoint: 'POST /votes',
    request_sha256: check.requestSha256,
    http_status: statusCode,
    response_body: body,
  });
  saveStore(state);

  const res = NextResponse.json(body, { status: statusCode });
  if (!principal.is_authenticated && anon.shouldSetCookie) {
    setAnonymousVotingCookie(res, anon.rawToken);
  }
  return res;
}
