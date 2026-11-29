import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canAppointTier, isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

const VerificationDecisionSchema = z.object({
  user_id: z.string().min(1),
  request_id: z.string().optional(),
  action: z.enum(['approve_l2', 'approve_l3', 'appoint_l4', 'revoke_to_l1', 'reject_request']),
  assign_listing_id: z.string().optional(),
  reason: z.string().min(3).max(500),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!isActiveAdmin(principal) || !principal.user_id) {
    return apiError(403, 'FORBIDDEN_ROLE', 'errors.http.403_forbidden_tier', 'Admin required.');
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, VerificationDecisionSchema);
  if (!parsed.ok) return parsed.response;

  const targetUser = state.users.find((u) => u.id === parsed.data.user_id);
  if (!targetUser) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Target user not found.');
  }

  const activeAdminCount = state.users.filter(
    (u) => u.role === 'admin' && u.account_status === 'active',
  ).length;

  const targetTier =
    parsed.data.action === 'appoint_l4'
      ? 'L4'
      : parsed.data.action === 'approve_l3'
        ? 'L3'
        : parsed.data.action === 'approve_l2'
          ? 'L2'
          : 'L1';

  const authCheck = canAppointTier(principal, targetUser.id, targetTier, activeAdminCount);
  if (!authCheck.allowed) {
    return apiError(
      403,
      'SELF_ESCALATION_FORBIDDEN',
      'errors.http.403_forbidden_tier',
      authCheck.reason ?? 'Forbidden.',
    );
  }

  const now = new Date().toISOString();
  const prevRole = targetUser.role;
  const prevTier = targetUser.verification_tier;

  if (parsed.data.action !== 'reject_request') {
    targetUser.verification_tier = targetTier;
    if (parsed.data.action === 'approve_l3') {
      targetUser.role = 'provider';
      if (
        parsed.data.assign_listing_id &&
        !targetUser.assigned_listing_ids.includes(parsed.data.assign_listing_id)
      ) {
        targetUser.assigned_listing_ids.push(parsed.data.assign_listing_id);
        const listing = state.availability_listings.find(
          (l) => l.id === parsed.data.assign_listing_id,
        );
        if (listing) listing.assigned_provider_id = targetUser.id;
      }
    }
  }

  if (parsed.data.request_id) {
    const reqRec = state.verification_requests.find((r) => r.id === parsed.data.request_id);
    if (reqRec) {
      reqRec.status = parsed.data.action === 'reject_request' ? 'rejected' : 'approved';
      reqRec.reviewed_by = principal.user_id;
      reqRec.decision_reason = parsed.data.reason.trim();
      reqRec.reviewed_at = now;
    }
  }

  state.verification_audit_logs.push({
    id: newUuid(),
    actor_id: principal.user_id,
    target_user_id: targetUser.id,
    action: parsed.data.action,
    previous_role: prevRole,
    new_role: targetUser.role,
    previous_tier: prevTier,
    new_tier: targetUser.verification_tier,
    reason: parsed.data.reason.trim(),
    created_at: now,
  });

  saveStore(state);
  return NextResponse.json({
    user: {
      id: targetUser.id,
      role: targetUser.role,
      verification_tier: targetUser.verification_tier,
      assigned_listing_ids: targetUser.assigned_listing_ids,
    },
  });
}
