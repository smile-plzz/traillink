import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity, isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import {
  getStoreAndPrincipal,
  isWithinBandarbanBounds,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import { newUuid, saveStore } from '@/server/store';

const SuggestionSchema = z.object({
  destination_id: z.string().nullable().optional(),
  suggestion_type: z.enum(['edit_existing', 'new_destination']),
  proposed_name_en: z.string().min(2).max(160),
  proposed_name_bn: z.string().min(2).max(160),
  proposed_aliases: z.array(z.string().min(1).max(80)).max(10).default([]),
  proposed_lat: z.number().nullable().optional(),
  proposed_lng: z.number().nullable().optional(),
  proposed_description_en: z.string().max(1000).nullable().optional(),
  proposed_description_bn: z.string().max(1000).nullable().optional(),
  upazila_slug: z.string().min(2).default('thanchi'),
  rationale: z.string().min(5).max(500),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  // Open Decision #8: geo_suggestions stay non-public until admin approval
  const items = isActiveAdmin(principal)
    ? state.destination_suggestions
    : state.destination_suggestions.filter((s) => s.submitted_by === principal.user_id);
  return NextResponse.json({ items });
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

  const parsed = await parseJsonBody(req, SuggestionSchema);
  if (!parsed.ok) return parsed.response;

  if (
    parsed.data.proposed_lat !== undefined &&
    parsed.data.proposed_lat !== null &&
    parsed.data.proposed_lng !== undefined &&
    parsed.data.proposed_lng !== null
  ) {
    if (!isWithinBandarbanBounds(parsed.data.proposed_lat, parsed.data.proposed_lng)) {
      return apiError(
        422,
        'OUT_OF_BANDARBAN_BOUNDS',
        'errors.http.422_out_of_bandarban_bounds',
        'Suggested coordinates must fall within the Bandarban corridor bounds.',
      );
    }
  }

  const sens = evaluateSection74Sensitivity({
    title: parsed.data.proposed_name_en,
    body: `${parsed.data.rationale}\n${parsed.data.proposed_description_en ?? ''}`,
  });
  if (sens.isSensitive) {
    return apiError(
      422,
      'TACTICAL_CONTENT_PROHIBITED',
      'errors.http.422_validation_failed',
      'Cannot suggest military/security installations or tactical checkpoints.',
    );
  }

  const record = {
    id: newUuid(),
    destination_id: parsed.data.destination_id ?? null,
    submitted_by: principal.user_id,
    suggestion_type: parsed.data.suggestion_type,
    proposed_name_en: parsed.data.proposed_name_en.trim(),
    proposed_name_bn: parsed.data.proposed_name_bn.trim(),
    proposed_aliases: parsed.data.proposed_aliases,
    proposed_lat: parsed.data.proposed_lat ?? null,
    proposed_lng: parsed.data.proposed_lng ?? null,
    proposed_description_en: parsed.data.proposed_description_en ?? null,
    proposed_description_bn: parsed.data.proposed_description_bn ?? null,
    upazila_slug: parsed.data.upazila_slug,
    rationale: parsed.data.rationale.trim(),
    status: 'pending' as const,
    reviewed_by: null,
    decision_rationale: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
  };

  state.destination_suggestions.push(record);
  saveStore(state);
  return NextResponse.json({ item: record }, { status: 201 });
}
