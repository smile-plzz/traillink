import { type NextRequest, NextResponse } from 'next/server';
import { resolveAnonymousVotingIdentity } from '@/auth/session';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, requireIdempotencyKey } from '@/server/http';
import { computeVoteSummary, saveStore } from '@/server/store';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ postId: string }> },
): Promise<NextResponse> {
  const { postId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  const anon = resolveAnonymousVotingIdentity(req);
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const existingVote = state.votes.find((v) =>
    principal.user_id
      ? v.post_id === postId && v.user_id === principal.user_id && v.is_active
      : v.post_id === postId && v.anonymous_voting_digest === anon.identityDigest && v.is_active,
  );
  if (!existingVote) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Active vote not found.');
  }

  existingVote.is_active = false;
  existingVote.updated_at = new Date().toISOString();
  saveStore(state);
  return NextResponse.json({
    outcome: 'retracted',
    post_id: postId,
    vote_summary: computeVoteSummary(state, postId),
  });
}
