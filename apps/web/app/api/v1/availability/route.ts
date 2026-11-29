import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canContributeCommunity, canSubmitProviderAvailability } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import {
  checkIdempotency,
  getStoreAndPrincipal,
  isFutureIsoDate,
  parseJsonBody,
  requireIdempotencyKey,
} from '@/server/http';
import { buildDualSourceAvailability, newUuid, recordIdempotency, saveStore } from '@/server/store';

const AvailabilityUpdateSchema = z.object({
  listing_id: z.string().min(1),
  source_type: z.enum(['provider', 'visitor']),
  availability_status: z.enum(['available', 'limited', 'full', 'closed', 'unknown']),
  available_beds: z.number().int().min(0).max(500).nullable().optional(),
  food_available: z.boolean().nullable().optional(),
  water_available: z.boolean().nullable().optional(),
  note: z.string().max(1000).nullable().optional(),
  language: z.enum(['en', 'bn']).default('en'),
  observed_at: z.string().min(8),
  idempotency_key: z.string().optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state } = getStoreAndPrincipal(req);
  const destinationId = req.nextUrl.searchParams.get('destination_id');
  const listingId = req.nextUrl.searchParams.get('listing_id');

  if (listingId) {
    const history = state.availability_updates
      .filter((u) => u.listing_id === listingId)
      .sort((a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime());
    return NextResponse.json({ history });
  }

  if (destinationId) {
    const dest = state.destinations.find((d) => d.id === destinationId || d.slug === destinationId);
    return NextResponse.json({
      items: dest ? buildDualSourceAvailability(state, dest.id) : [],
    });
  }

  return NextResponse.json({
    history: [...state.availability_updates].sort(
      (a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime(),
    ),
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }

  const parsed = await parseJsonBody(req, AvailabilityUpdateSchema);
  if (!parsed.ok) return parsed.response;

  const idem = requireIdempotencyKey(req, parsed.data.idempotency_key ?? null);
  if (!idem.ok) return idem.response;

  const { actorScope, check } = checkIdempotency(
    state,
    principal,
    req,
    idem.key,
    'POST /availability',
    parsed.data,
  );
  if (check.kind === 'conflict') {
    return apiError(
      409,
      'IDEMPOTENCY_PAYLOAD_MISMATCH',
      'errors.http.409_frozen_item',
      'Idempotency key mismatch.',
    );
  }
  if (check.kind === 'replay') {
    return NextResponse.json(check.body, { status: check.status });
  }

  if (isFutureIsoDate(parsed.data.observed_at)) {
    return apiError(
      422,
      'FUTURE_OBSERVED_AT',
      'errors.http.422_future_observed_at',
      'Observation date cannot be in the future.',
    );
  }

  const listing = state.availability_listings.find(
    (l) => l.id === parsed.data.listing_id || l.slug === parsed.data.listing_id,
  );
  if (!listing) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Listing not found.');
  }

  // FR-AVL-02 & FR-AVL-07: strict separation of L3 provider vs L1+ visitor updates
  if (parsed.data.source_type === 'provider') {
    if (!canSubmitProviderAvailability(principal, listing.id)) {
      return apiError(
        403,
        'PROVIDER_NOT_LINKED',
        'errors.http.403_forbidden_tier',
        'Provider updates require L3 verified provider role linked to this accommodation.',
      );
    }
  } else if (!canContributeCommunity(principal)) {
    return apiError(
      403,
      'INSUFFICIENT_VERIFICATION_TIER',
      'errors.http.403_forbidden_tier',
      'Active L1+ account required to submit visitor availability observations.',
    );
  }

  const record = {
    id: newUuid(),
    listing_id: listing.id,
    destination_id: listing.destination_id,
    source_type: parsed.data.source_type,
    submitter_id: principal.user_id,
    submitter_name: principal.display_name,
    submitter_tier_snapshot: principal.verification_tier,
    availability_status: parsed.data.availability_status,
    available_beds: parsed.data.available_beds ?? null,
    food_available: parsed.data.food_available ?? null,
    water_available: parsed.data.water_available ?? null,
    note: parsed.data.note?.trim() || null,
    language: parsed.data.language,
    observed_at: parsed.data.observed_at,
    submitted_at: new Date().toISOString(),
  };

  // Append-only insert (never overwrites prior provider or visitor updates)
  state.availability_updates.push(record);
  const body = {
    item: record,
    panels: buildDualSourceAvailability(state, listing.destination_id),
  };
  recordIdempotency(state, {
    actor_scope: actorScope,
    idempotency_key: idem.key,
    endpoint: 'POST /availability',
    request_sha256: check.requestSha256,
    http_status: 201,
    response_body: body,
  });
  saveStore(state);
  return NextResponse.json(body, { status: 201 });
}

export async function PUT(): Promise<NextResponse> {
  return apiError(
    405,
    'FORBIDDEN_ROLE',
    'errors.http.403_forbidden_tier',
    'Availability history is strictly append-only; updates are not permitted.',
  );
}

export async function PATCH(): Promise<NextResponse> {
  return apiError(
    405,
    'FORBIDDEN_ROLE',
    'errors.http.403_forbidden_tier',
    'Availability history is strictly append-only; edits are not permitted.',
  );
}

export async function DELETE(): Promise<NextResponse> {
  return apiError(
    405,
    'FORBIDDEN_ROLE',
    'errors.http.403_forbidden_tier',
    'Availability history is strictly append-only; deletions are not permitted.',
  );
}
