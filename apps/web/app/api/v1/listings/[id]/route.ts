import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hasMinTier, isActiveAdmin } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { buildDualSourceAvailability, saveStore } from '@/server/store';

const UpdateListingSchema = z.object({
  total_capacity: z.number().int().positive().max(500).optional(),
  facilities_en: z.string().max(1000).optional(),
  facilities_bn: z.string().max(1000).optional(),
  contact_guidance_en: z.string().max(500).optional(),
  contact_guidance_bn: z.string().max(500).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const state = (await import('@/server/store')).loadStore();
  const listing = state.availability_listings.find((l) => l.id === id || l.slug === id);
  if (!listing) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Listing not found.');
  }
  const panels = buildDualSourceAvailability(state, listing.destination_id);
  const match = panels.find((p) => p.listing.id === listing.id);
  return NextResponse.json({
    item: match,
    no_booking_notice_en: 'Information only — TrailLink does not support bookings or payments.',
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }

  const listing = state.availability_listings.find((l) => l.id === id || l.slug === id);
  if (!listing) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Listing not found.');
  }

  const isLinkedProvider =
    principal.role === 'provider' &&
    hasMinTier(principal, 'L3') &&
    principal.assigned_listing_ids.includes(listing.id);

  if (!isLinkedProvider && !isActiveAdmin(principal)) {
    return apiError(
      403,
      'PROVIDER_NOT_LINKED',
      'errors.http.403_forbidden_tier',
      'Only an L3 verified provider linked to this listing or an admin may edit it.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const parsed = await parseJsonBody(req, UpdateListingSchema);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.total_capacity !== undefined) listing.total_capacity = parsed.data.total_capacity;
  if (parsed.data.facilities_en !== undefined) listing.facilities_en = parsed.data.facilities_en;
  if (parsed.data.facilities_bn !== undefined) listing.facilities_bn = parsed.data.facilities_bn;
  if (parsed.data.contact_guidance_en !== undefined) {
    listing.contact_guidance_en = parsed.data.contact_guidance_en;
  }
  if (parsed.data.contact_guidance_bn !== undefined) {
    listing.contact_guidance_bn = parsed.data.contact_guidance_bn;
  }

  saveStore(state);
  return NextResponse.json({ listing });
}
