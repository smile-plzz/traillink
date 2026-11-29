import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canReviewWithheldContent } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import { newUuid, saveStore, serializePostForPublic } from '@/server/store';

const EditPostSchema = z.object({
  title: z.string().max(160).nullable().optional(),
  body: z.string().min(5).max(4000),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ postId: string }> },
): Promise<NextResponse> {
  const { postId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  const post = state.posts.find((p) => p.id === postId);
  if (!post) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
  }

  const isWithheld =
    post.moderation_status === 'withheld_review' || post.moderation_status === 'under_review';
  const isHiddenOrRemoved =
    post.moderation_status === 'hidden' || post.moderation_status === 'removed';

  if (isWithheld) {
    const canSeeOwnMeta = principal.user_id === post.author_id;
    const canSeeQueue = canReviewWithheldContent(principal);
    if (!canSeeOwnMeta && !canSeeQueue) {
      return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
    }
    if (canSeeOwnMeta && !canSeeQueue) {
      return NextResponse.json({
        item: {
          id: post.id,
          moderation_status: post.moderation_status,
          withhold_reason: post.withhold_reason,
          created_at: post.created_at,
        },
      });
    }
  } else if (isHiddenOrRemoved && !canReviewWithheldContent(principal)) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Post not found.');
  }

  return NextResponse.json({
    item: serializePostForPublic(state, post, principal.user_id),
  });
}

export async function PATCH(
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
  if (post.author_id !== principal.user_id) {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Only author may edit.',
    );
  }
  if (post.moderation_status === 'withheld_review' || post.moderation_status === 'under_review') {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Withheld reports under safety review cannot be edited or self-unwithheld.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, EditPostSchema);
  if (!parsed.ok) return parsed.response;

  const sensitivity = evaluateSection74Sensitivity({
    title: parsed.data.title ?? post.title,
    body: parsed.data.body,
    category: post.category,
  });

  const now = new Date().toISOString();
  if (parsed.data.title !== undefined) post.title = parsed.data.title?.trim() || null;
  post.body = parsed.data.body.trim();
  post.edited_at = now;

  if (sensitivity.isSensitive) {
    post.moderation_status = 'withheld_review';
    post.withhold_reason = 'safety_7_4';
    post.published_at = null;
    state.post_sensitivity_screenings.push({
      id: newUuid(),
      post_id: post.id,
      rule_hits: sensitivity.ruleHits,
      created_at: now,
    });
    saveStore(state);
    return NextResponse.json(
      { id: post.id, moderation_status: 'withheld_review', withhold_reason: 'safety_7_4' },
      { status: 202 },
    );
  }

  saveStore(state);
  return NextResponse.json({
    item: serializePostForPublic(state, post, principal.user_id),
  });
}

export async function DELETE(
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
  if (post.author_id !== principal.user_id) {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Only author may retract.',
    );
  }
  if (post.moderation_status === 'withheld_review' || post.moderation_status === 'under_review') {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Withheld reports under safety review cannot be retracted by author.',
    );
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  post.moderation_status = 'removed';
  state.moderation_actions.push({
    id: newUuid(),
    actor_id: principal.user_id,
    target_type: 'post',
    target_id: post.id,
    action: 'deleted_by_author',
    previous_state: 'published',
    new_state: 'removed',
    reason: 'Author retracted report',
    created_at: new Date().toISOString(),
  });
  saveStore(state);
  return NextResponse.json({ ok: true, moderation_status: 'removed' });
}
