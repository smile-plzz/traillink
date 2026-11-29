import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity, canSubmitProviderAvailability } from '@/auth/rbac';
import { resolveAnonymousVotingIdentity } from '@/auth/session';
import { apiError } from '@/server/errors';
import {
  checkIdempotency,
  getStoreAndPrincipal,
  isFutureIsoDate,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import { computeVoteSummary, newUuid, recordIdempotency, saveStore } from '@/server/store';

const SyncItemSchema = z.object({
  idempotency_key: z.string().uuid(),
  operation_type: z.enum([
    'vote_cast',
    'post_create',
    'availability_update',
    'access_notice_alert',
    'destination_suggestion',
  ]),
  payload: z.record(z.unknown()),
});

const SyncBatchSchema = z.object({
  items: z.array(SyncItemSchema).min(1).max(20),
});

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  const anon = resolveAnonymousVotingIdentity(req);
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, SyncBatchSchema);
  if (!parsed.ok) return parsed.response;

  const { actorScope, check } = checkIdempotency(
    state,
    principal,
    req,
    idem.key,
    'POST /sync',
    parsed.data,
  );
  if (check.kind === 'conflict') {
    return apiError(
      409,
      'IDEMPOTENCY_PAYLOAD_MISMATCH',
      'errors.http.409_frozen_item',
      'Sync batch idempotency key mismatch.',
    );
  }
  if (check.kind === 'replay') {
    return NextResponse.json(check.body, { status: check.status });
  }

  const results: Array<{
    idempotency_key: string;
    operation_type: string;
    http_status: number;
    sync_state: 'synced' | 'withheld_review' | 'failed_auth' | 'conflict' | 'rejected';
    entity_id?: string;
    message?: string;
  }> = [];

  for (const item of parsed.data.items) {
    const itemScope = principal.user_id
      ? `user:${principal.user_id}`
      : `anon:${anon.identityDigest}`;
    const existingItem = state.idempotency_records.find(
      (r) => r.actor_scope === itemScope && r.idempotency_key === item.idempotency_key,
    );
    if (existingItem) {
      results.push({
        idempotency_key: item.idempotency_key,
        operation_type: item.operation_type,
        http_status: existingItem.http_status,
        sync_state: existingItem.http_status === 202 ? 'withheld_review' : 'synced',
        message: 'Idempotent replay — duplicate prevented.',
      });
      continue;
    }

    if (item.operation_type === 'vote_cast') {
      const postId = asStr(item.payload.post_id);
      const voteType = asStr(item.payload.vote_type, 'useful') as
        'useful' | 'not_useful' | 'corroborate' | 'outdated';
      const post = state.posts.find((p) => p.id === postId);
      if (!post) {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 404,
          sync_state: 'rejected',
          message: 'Post not found.',
        });
        continue;
      }
      if (post.moderation_status !== 'published') {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 409,
          sync_state: 'conflict',
          message: 'Voting frozen on moderated item.',
        });
        continue;
      }
      const now = new Date().toISOString();
      const existingVote = state.votes.find((v) =>
        principal.user_id
          ? v.post_id === post.id && v.user_id === principal.user_id
          : v.post_id === post.id && v.anonymous_voting_digest === anon.identityDigest,
      );
      if (existingVote) {
        existingVote.vote_type = voteType;
        existingVote.is_active = true;
        existingVote.updated_at = now;
      } else {
        state.votes.push({
          id: newUuid(),
          post_id: post.id,
          user_id: principal.user_id,
          anonymous_voting_digest: principal.user_id ? null : anon.identityDigest,
          vote_type: voteType,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
      }
      const voteRes = { post_id: post.id, vote_summary: computeVoteSummary(state, post.id) };
      recordIdempotency(state, {
        actor_scope: itemScope,
        idempotency_key: item.idempotency_key,
        endpoint: 'SYNC vote_cast',
        request_sha256: JSON.stringify(item.payload),
        http_status: 201,
        response_body: voteRes,
      });
      results.push({
        idempotency_key: item.idempotency_key,
        operation_type: item.operation_type,
        http_status: 201,
        sync_state: 'synced',
        entity_id: post.id,
      });
      continue;
    }

    // Authenticated operations below
    if (!principal.is_authenticated || !principal.user_id || !canContributeCommunity(principal)) {
      results.push({
        idempotency_key: item.idempotency_key,
        operation_type: item.operation_type,
        http_status: 401,
        sync_state: 'failed_auth',
        message: 'Sign in required to sync this draft.',
      });
      continue;
    }

    if (item.operation_type === 'post_create') {
      const destinationId = asStr(item.payload.destination_id);
      const bodyText = asStr(item.payload.body);
      const titleText = typeof item.payload.title === 'string' ? item.payload.title : null;
      const observedAt = asStr(item.payload.observed_at, new Date().toISOString());
      const category = asStr(item.payload.category, 'general_note') as
        'trail_condition' | 'water_weather' | 'transport' | 'general_note' | 'sensitive_safety';
      const language = item.payload.language === 'bn' ? 'bn' : 'en';

      if (bodyText.trim().length < 5 || isFutureIsoDate(observedAt)) {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 422,
          sync_state: 'rejected',
          message: 'Invalid post body or future observed_at date.',
        });
        continue;
      }

      const dest = state.destinations.find(
        (d) => d.id === destinationId || d.slug === destinationId,
      );
      if (!dest) {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 404,
          sync_state: 'rejected',
          message: 'Destination not found.',
        });
        continue;
      }

      const sens = evaluateSection74Sensitivity({
        title: titleText,
        body: bodyText,
        category,
        sensitivityFlaggedByUser: Boolean(item.payload.sensitivity_flagged_by_user),
      });

      const now = new Date().toISOString();
      const postId = newUuid();
      state.posts.push({
        id: postId,
        destination_id: dest.id,
        route_id: null,
        author_id: principal.user_id,
        author_name: principal.display_name,
        author_tier_snapshot: principal.verification_tier,
        category,
        title: titleText,
        body: bodyText.trim(),
        redacted_summary: null,
        is_sanitized_summary: false,
        language,
        observed_at: observedAt,
        published_at: sens.isSensitive ? null : now,
        created_at: now,
        edited_at: null,
        moderation_status: sens.isSensitive ? 'withheld_review' : 'published',
        withhold_reason: sens.isSensitive ? 'safety_7_4' : null,
        purge_after_at: null,
        media_ids: [],
      });

      if (sens.isSensitive) {
        state.post_sensitivity_screenings.push({
          id: newUuid(),
          post_id: postId,
          rule_hits: sens.ruleHits,
          created_at: now,
        });
      }

      const status = sens.isSensitive ? 202 : 201;
      recordIdempotency(state, {
        actor_scope: itemScope,
        idempotency_key: item.idempotency_key,
        endpoint: 'SYNC post_create',
        request_sha256: JSON.stringify(item.payload),
        http_status: status,
        response_body: { id: postId, withheld: sens.isSensitive },
      });
      results.push({
        idempotency_key: item.idempotency_key,
        operation_type: item.operation_type,
        http_status: status,
        sync_state: sens.isSensitive ? 'withheld_review' : 'synced',
        entity_id: postId,
      });
      continue;
    }

    if (item.operation_type === 'availability_update') {
      const listingId = asStr(item.payload.listing_id);
      const sourceType = item.payload.source_type === 'provider' ? 'provider' : 'visitor';
      const listing = state.availability_listings.find(
        (l) => l.id === listingId || l.slug === listingId,
      );
      if (!listing) {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 404,
          sync_state: 'rejected',
          message: 'Listing not found.',
        });
        continue;
      }
      if (sourceType === 'provider' && !canSubmitProviderAvailability(principal, listing.id)) {
        results.push({
          idempotency_key: item.idempotency_key,
          operation_type: item.operation_type,
          http_status: 403,
          sync_state: 'rejected',
          message: 'L3 provider linkage required.',
        });
        continue;
      }
      const updateId = newUuid();
      state.availability_updates.push({
        id: updateId,
        listing_id: listing.id,
        destination_id: listing.destination_id,
        source_type: sourceType,
        submitter_id: principal.user_id,
        submitter_name: principal.display_name,
        submitter_tier_snapshot: principal.verification_tier,
        availability_status: asStr(item.payload.availability_status, 'unknown') as
          'available' | 'limited' | 'full' | 'closed' | 'unknown',
        available_beds:
          typeof item.payload.available_beds === 'number' ? item.payload.available_beds : null,
        food_available:
          typeof item.payload.food_available === 'boolean' ? item.payload.food_available : null,
        water_available:
          typeof item.payload.water_available === 'boolean' ? item.payload.water_available : null,
        note: typeof item.payload.note === 'string' ? item.payload.note : null,
        language: item.payload.language === 'bn' ? 'bn' : 'en',
        observed_at: asStr(item.payload.observed_at, new Date().toISOString()),
        submitted_at: new Date().toISOString(),
      });
      recordIdempotency(state, {
        actor_scope: itemScope,
        idempotency_key: item.idempotency_key,
        endpoint: 'SYNC availability_update',
        request_sha256: JSON.stringify(item.payload),
        http_status: 201,
        response_body: { id: updateId },
      });
      results.push({
        idempotency_key: item.idempotency_key,
        operation_type: item.operation_type,
        http_status: 201,
        sync_state: 'synced',
        entity_id: updateId,
      });
      continue;
    }

    results.push({
      idempotency_key: item.idempotency_key,
      operation_type: item.operation_type,
      http_status: 422,
      sync_state: 'rejected',
      message: 'Unsupported sync operation payload.',
    });
  }

  const batchResponse = { results };
  recordIdempotency(state, {
    actor_scope: actorScope,
    idempotency_key: idem.key,
    endpoint: 'POST /sync',
    request_sha256: check.requestSha256,
    http_status: 200,
    response_body: batchResponse,
  });
  saveStore(state);
  return NextResponse.json(batchResponse);
}
