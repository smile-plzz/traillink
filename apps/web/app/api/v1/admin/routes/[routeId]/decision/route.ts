import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

const RouteDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().min(3).max(500),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ routeId: string }> },
): Promise<NextResponse> {
  const { routeId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!isActiveAdmin(principal) || !principal.user_id) {
    return apiError(403, 'FORBIDDEN_ROLE', 'errors.http.403_forbidden_tier', 'Admin required.');
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const route = state.routes.find((r) => r.id === routeId);
  if (!route) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Route not found.');
  }

  const parsed = await parseJsonBody(req, RouteDecisionSchema);
  if (!parsed.ok) return parsed.response;

  const prev = route.moderation_status;
  route.moderation_status = parsed.data.decision === 'approve' ? 'published' : 'rejected';
  route.updated_at = new Date().toISOString();

  state.moderation_actions.push({
    id: newUuid(),
    actor_id: principal.user_id,
    target_type: 'route',
    target_id: route.id,
    action: parsed.data.decision,
    previous_state: prev,
    new_state: route.moderation_status,
    reason: parsed.data.reason.trim(),
    created_at: new Date().toISOString(),
  });
  saveStore(state);
  return NextResponse.json({ item: route });
}
