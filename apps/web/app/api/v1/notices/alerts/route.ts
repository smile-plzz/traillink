import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity, canReviewWithheldContent } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import {
  getStoreAndPrincipal,
  isFutureIsoDate,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

const AlertSchema = z.object({
  destination_id: z.string().min(1),
  notice_id: z.string().nullable().optional(),
  reason: z.string().min(5).max(1000),
  observed_at: z.string().min(8),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!canReviewWithheldContent(principal)) {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      'Admin or L4 required.',
    );
  }
  return NextResponse.json({ items: state.access_notice_alerts });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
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

  const parsed = await parseJsonBody(req, AlertSchema);
  if (!parsed.ok) return parsed.response;

  if (isFutureIsoDate(parsed.data.observed_at)) {
    return apiError(
      422,
      'FUTURE_OBSERVED_AT',
      'errors.http.422_future_observed_at',
      'Observation date cannot be in the future.',
    );
  }

  const dest = state.destinations.find(
    (d) => d.id === parsed.data.destination_id || d.slug === parsed.data.destination_id,
  );
  if (!dest) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  const alert = {
    id: newUuid(),
    destination_id: dest.id,
    notice_id: parsed.data.notice_id ?? null,
    submitted_by: principal.user_id,
    reason: parsed.data.reason.trim(),
    observed_at: parsed.data.observed_at,
    status: 'pending' as const,
    resolved_by: null,
    resulting_notice_id: null,
    resolution_note: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  state.access_notice_alerts.push(alert);
  saveStore(state);
  return NextResponse.json({ item: alert }, { status: 201 });
}
