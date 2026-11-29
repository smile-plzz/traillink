import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canModeratePosts, canReviewWithheldContent } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import { newUuid, saveStore } from '@/server/store';

const ModerationActionSchema = z.object({
  action: z.enum(['hide', 'dispute', 'restore', 'reject', 'redact']),
  reason: z.string().min(3).max(500),
  redacted_summary: z.string().min(5).max(1000).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ postId: string }> },
): Promise<NextResponse> {
  const { postId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }

  const post = state.posts.find((p) => p.id === postId);
  if (!post) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
  }

  const parsed = await parseJsonBody(req, ModerationActionSchema);
  if (!parsed.ok) return parsed.response;

  const isWithheldAction = parsed.data.action === 'redact' || parsed.data.action === 'reject';
  if (isWithheldAction) {
    if (!canReviewWithheldContent(principal)) {
      return apiError(
        403,
        'FORBIDDEN_ROLE',
        'errors.http.403_forbidden_tier',
        'Admin or L4 required.',
      );
    }
  } else if (!canModeratePosts(principal)) {
    return apiError(403, 'FORBIDDEN_ROLE', 'errors.http.403_forbidden_tier', 'Admin required.');
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const prev = post.moderation_status;
  const now = new Date();

  if (parsed.data.action === 'redact') {
    const summary = parsed.data.redacted_summary?.trim();
    if (!summary) {
      return apiError(
        422,
        'VALIDATION_ERROR',
        'errors.http.422_validation_failed',
        'redacted_summary is required when redacting a post.',
      );
    }
    // Verify sanitized summary itself passes Section 7.4 non-tactical check
    const checkSummary = evaluateSection74Sensitivity({ body: summary });
    if (checkSummary.isSensitive) {
      return apiError(
        422,
        'TACTICAL_CONTENT_PROHIBITED',
        'errors.http.422_validation_failed',
        'Sanitized summary must not contain tactical details.',
      );
    }
    post.moderation_status = 'restricted';
    post.redacted_summary = summary;
    post.is_sanitized_summary = true;
    post.title = null; // Quarantined per H-01
    post.published_at = now.toISOString();
  } else if (parsed.data.action === 'reject') {
    post.moderation_status = 'removed';
    // Gate G1 30-day auto-purge schedule for permanently rejected tactical text
    post.purge_after_at = new Date(now.getTime() + 30 * 86_400_000).toISOString();
    for (const m of state.media) {
      if (post.media_ids.includes(m.id)) m.storage_bucket = 'private-quarantine';
    }
  } else if (parsed.data.action === 'hide') {
    post.moderation_status = 'hidden';
  } else if (parsed.data.action === 'dispute') {
    post.moderation_status = 'flagged';
  } else if (parsed.data.action === 'restore') {
    post.moderation_status = 'published';
    post.published_at = post.published_at ?? now.toISOString();
    post.withhold_reason = null;
  }

  state.moderation_actions.push({
    id: newUuid(),
    actor_id: principal.user_id,
    target_type: 'post',
    target_id: post.id,
    action: parsed.data.action,
    previous_state: prev,
    new_state: post.moderation_status,
    reason: parsed.data.reason.trim(),
    created_at: now.toISOString(),
  });

  saveStore(state);
  return NextResponse.json({
    id: post.id,
    moderation_status: post.moderation_status,
    purge_after_at: post.purge_after_at,
  });
}
