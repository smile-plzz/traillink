import { type NextRequest, NextResponse } from 'next/server';
import { canReviewWithheldContent, isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal } from '@/server/http';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!canReviewWithheldContent(principal)) {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Administrator or L4 verifier access required.',
    );
  }

  const adminFull = isActiveAdmin(principal);

  const withheldPosts = state.posts
    .filter(
      (p) => p.moderation_status === 'withheld_review' || p.moderation_status === 'under_review',
    )
    .map((p) => ({
      ...p,
      screening_hits: state.post_sensitivity_screenings
        .filter((s) => s.post_id === p.id)
        .flatMap((s) => s.rule_hits),
    }));

  const flaggedPosts = adminFull
    ? state.posts.filter(
        (p) => p.moderation_status === 'flagged' || p.moderation_status === 'hidden',
      )
    : [];

  return NextResponse.json({
    is_admin: adminFull,
    is_l4_verifier: principal.verification_tier === 'L4',
    withheld_posts: withheldPosts,
    flagged_posts: flaggedPosts,
    post_flags: adminFull ? state.post_flags : [],
    geo_suggestions: adminFull ? state.destination_suggestions : [],
    pending_routes: adminFull
      ? state.routes.filter((r) => r.moderation_status === 'pending_review')
      : [],
    notice_alerts: state.access_notice_alerts,
    verification_requests: adminFull ? state.verification_requests : [],
    users: adminFull
      ? state.users.map((u) => ({
          id: u.id,
          email: u.email,
          display_name: u.display_name,
          role: u.role,
          verification_tier: u.verification_tier,
          account_status: u.account_status,
          assigned_listing_ids: u.assigned_listing_ids,
        }))
      : [],
    vote_anomalies: adminFull ? state.vote_anomaly_events : [],
    audit_logs: adminFull ? state.verification_audit_logs : [],
    moderation_actions: adminFull ? state.moderation_actions : [],
  });
}
