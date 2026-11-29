import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hasMinTier } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

const VerificationReqSchema = z.object({
  requested_tier: z.enum(['L2', 'L3', 'L4']),
  evidence_note: z.string().min(5).max(500),
  target_listing_id: z.string().uuid().nullable().optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  const items = state.verification_requests.filter((r) => r.user_id === principal.user_id);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!hasMinTier(principal, 'L1') || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, VerificationReqSchema);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.requested_tier === 'L4') {
    return apiError(
      403,
      'SELF_ESCALATION_FORBIDDEN',
      'errors.http.403_forbidden_tier',
      'L4 Authorised Notice Verifier status is strictly admin-appointed and cannot be requested via self-service.',
    );
  }

  const record = {
    id: newUuid(),
    user_id: principal.user_id,
    requested_tier: parsed.data.requested_tier,
    evidence_note: parsed.data.evidence_note.trim(),
    target_listing_id: parsed.data.target_listing_id ?? null,
    status: 'pending' as const,
    reviewed_by: null,
    decision_reason: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
  };
  state.verification_requests.push(record);
  saveStore(state);
  return NextResponse.json({ item: record }, { status: 201 });
}
