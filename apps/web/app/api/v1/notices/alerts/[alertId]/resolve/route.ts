import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canPublishOfficialNotice, canReviewWithheldContent } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { saveStore } from '@/server/store';

const ResolveAlertSchema = z.object({
  status: z.enum(['in_review', 'resolved_updated', 'dismissed']),
  resulting_notice_id: z.string().nullable().optional(),
  resolution_note: z.string().min(3).max(500),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ alertId: string }> },
): Promise<NextResponse> {
  const { alertId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!canReviewWithheldContent(principal) || !principal.user_id) {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Admin or L4 required.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, ResolveAlertSchema);
  if (!parsed.ok) return parsed.response;

  // M-01 enforcement: non-L4 admin may triage to in_review/dismissed ONLY, never resolved_updated
  if (
    (parsed.data.status === 'resolved_updated' || parsed.data.resulting_notice_id) &&
    !canPublishOfficialNotice(principal)
  ) {
    return apiError(
      403,
      'L4_VERIFIER_REQUIRED',
      'errors.http.403_l4_only_notice',
      'Only L4 Authorised Notice Verifiers can resolve an alert with an official notice update.',
    );
  }

  const alert = state.access_notice_alerts.find((a) => a.id === alertId);
  if (!alert) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Alert not found.');
  }

  alert.status = parsed.data.status;
  alert.resolved_by = principal.user_id;
  alert.resulting_notice_id = parsed.data.resulting_notice_id ?? null;
  alert.resolution_note = parsed.data.resolution_note.trim();
  alert.resolved_at = new Date().toISOString();
  saveStore(state);
  return NextResponse.json({ item: alert });
}
