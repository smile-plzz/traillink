import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

const FlagSchema = z.object({
  reason: z.enum(['inaccurate', 'outdated', 'sensitive_security', 'spam_abuse']),
  notes: z.string().min(3).max(1000),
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
  if (!canContributeCommunity(principal)) {
    return apiError(
      403,
      'INSUFFICIENT_VERIFICATION_TIER',
      'errors.http.403_forbidden_tier',
      'Forbidden.',
    );
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const post = state.posts.find((p) => p.id === postId);
  if (!post) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
  }

  const parsed = await parseJsonBody(req, FlagSchema);
  if (!parsed.ok) return parsed.response;

  const now = new Date().toISOString();
  const flag = {
    id: newUuid(),
    post_id: post.id,
    flagged_by: principal.user_id,
    reason: parsed.data.reason,
    notes: parsed.data.notes.trim(),
    status: 'open' as const,
    created_at: now,
  };
  state.post_flags.push(flag);

  const prevState = post.moderation_status;
  if (parsed.data.reason === 'sensitive_security') {
    post.moderation_status = 'withheld_review';
    post.withhold_reason = 'safety_7_4';
    post.published_at = null;
    for (const m of state.media) {
      if (post.media_ids.includes(m.id)) {
        m.storage_bucket = 'private-quarantine';
      }
    }
  } else if (post.moderation_status === 'published') {
    post.moderation_status = 'flagged';
  }

  state.moderation_actions.push({
    id: newUuid(),
    actor_id: principal.user_id,
    target_type: 'post',
    target_id: post.id,
    action: parsed.data.reason === 'sensitive_security' ? 'escalate_withheld_review' : 'flag',
    previous_state: prevState,
    new_state: post.moderation_status,
    reason: parsed.data.notes.trim(),
    created_at: now,
  });

  saveStore(state);
  return NextResponse.json(
    { flag, post_moderation_status: post.moderation_status },
    { status: 201 },
  );
}
