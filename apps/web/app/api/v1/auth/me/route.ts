import { type NextRequest, NextResponse } from 'next/server';
import { computeCapabilitiesSummary } from '@/auth/rbac';
import { getStoreAndPrincipal } from '@/server/http';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  const history = principal.user_id
    ? state.verification_audit_logs.filter((l) => l.target_user_id === principal.user_id)
    : [];
  const requests = principal.user_id
    ? state.verification_requests.filter((r) => r.user_id === principal.user_id)
    : [];

  return NextResponse.json({
    user: principal,
    ...computeCapabilitiesSummary(principal),
    verification_requests: requests,
    verification_history: history,
  });
}
