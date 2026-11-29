import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canPublishOfficialNotice } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import { getActiveNoticeForDestination, newUuid, saveStore } from '@/server/store';

const PublishNoticeSchema = z.object({
  destination_id: z.string().min(1),
  restriction_type: z.enum([
    'open',
    'restricted',
    'permit_required',
    'closed',
    'seasonal_closure',
    'unverified',
  ]),
  summary_en: z.string().min(5).max(1500),
  summary_bn: z.string().min(2).max(1500),
  clearance_notes_en: z.string().max(1000).nullable().optional(),
  clearance_notes_bn: z.string().max(1000).nullable().optional(),
  source_reference: z.string().min(3).max(300),
  effective_from: z.string().min(8).optional(),
  effective_until: z.string().nullable().optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state } = getStoreAndPrincipal(req);
  const destFilter = req.nextUrl.searchParams.get('destination_id');
  const destinations = destFilter
    ? state.destinations.filter((d) => d.id === destFilter || d.slug === destFilter)
    : state.destinations;

  const items = destinations.map((d) => ({
    destination_id: d.id,
    slug: d.slug,
    name_en: d.name_en,
    name_bn: d.name_bn,
    notice: getActiveNoticeForDestination(state, d.id),
  }));

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  // FR-ACC-02 & G-01: STRICT L4-ONLY AUTHORITY (non-L4 admin MUST receive 403)
  if (!canPublishOfficialNotice(principal)) {
    return apiError(
      403,
      'L4_VERIFIER_REQUIRED',
      'errors.http.403_l4_only_notice',
      'Only L4 Authorised Notice Verifiers can publish or supersede official access notices.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, PublishNoticeSchema);
  if (!parsed.ok) return parsed.response;

  const dest = state.destinations.find(
    (d) => d.id === parsed.data.destination_id || d.slug === parsed.data.destination_id,
  );
  if (!dest) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  // FR-ACC-09: Reject tactical/security disclosures on official notices
  const sensitivity = evaluateSection74Sensitivity({
    title: parsed.data.summary_en,
    body: `${parsed.data.summary_en}\n${parsed.data.summary_bn}\n${parsed.data.clearance_notes_en ?? ''}`,
  });
  if (sensitivity.isSensitive) {
    return apiError(
      422,
      'TACTICAL_CONTENT_PROHIBITED',
      'errors.http.422_validation_failed',
      'Official access notices must contain only administrative guidance, never tactical or troop details.',
    );
  }

  const now = new Date().toISOString();
  const prevActive = state.access_notices.find((n) => n.destination_id === dest.id && n.is_active);
  if (prevActive) {
    prevActive.is_active = false;
  }

  const notice = {
    id: newUuid(),
    destination_id: dest.id,
    restriction_type: parsed.data.restriction_type,
    summary_en: parsed.data.summary_en.trim(),
    summary_bn: parsed.data.summary_bn.trim(),
    clearance_notes_en: parsed.data.clearance_notes_en?.trim() || null,
    clearance_notes_bn: parsed.data.clearance_notes_bn?.trim() || null,
    source_type: 'official_authority' as const,
    source_reference: parsed.data.source_reference.trim(),
    verified_by: principal.user_id,
    verified_by_name: principal.display_name,
    verified_at: now,
    effective_from: parsed.data.effective_from ?? now,
    effective_until: parsed.data.effective_until ?? null,
    supersedes_notice_id: prevActive?.id ?? null,
    is_active: true,
  };

  state.access_notices.push(notice);
  saveStore(state);
  return NextResponse.json(
    { item: getActiveNoticeForDestination(state, dest.id) },
    { status: 201 },
  );
}
