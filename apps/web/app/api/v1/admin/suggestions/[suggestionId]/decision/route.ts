import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canManageGeography } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal, parseJsonBody, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';
import seedJson from '@db/seed/bandarban-seed.json';

const DecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  decision_rationale: z.string().min(3).max(500),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ suggestionId: string }> },
): Promise<NextResponse> {
  const { suggestionId } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  if (!canManageGeography(principal)) {
    return apiError(403, 'FORBIDDEN_ROLE', 'errors.http.403_forbidden_tier', 'Admin required.');
  }
  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  const suggestion = state.destination_suggestions.find((s) => s.id === suggestionId);
  if (!suggestion) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Suggestion not found.');
  }
  const parsed = await parseJsonBody(req, DecisionSchema);
  if (!parsed.ok) return parsed.response;

  const now = new Date().toISOString();
  suggestion.status = parsed.data.decision === 'approve' ? 'approved' : 'rejected';
  suggestion.reviewed_by = principal.user_id;
  suggestion.decision_rationale = parsed.data.decision_rationale.trim();
  suggestion.reviewed_at = now;

  if (parsed.data.decision === 'approve') {
    if (suggestion.suggestion_type === 'edit_existing' && suggestion.destination_id) {
      const dest = state.destinations.find((d) => d.id === suggestion.destination_id);
      if (dest) {
        dest.name_en = suggestion.proposed_name_en;
        dest.name_bn = suggestion.proposed_name_bn;
        for (const aliasVal of suggestion.proposed_aliases) {
          if (!dest.aliases.some((a) => a.value.toLowerCase() === aliasVal.toLowerCase())) {
            dest.aliases.push({ value: aliasVal, kind: 'alternate_spelling', weight: 0.9 });
          }
        }
        if (suggestion.proposed_lat !== null && suggestion.proposed_lng !== null) {
          dest.lat = suggestion.proposed_lat;
          dest.lng = suggestion.proposed_lng;
        }
        if (suggestion.proposed_description_en) {
          dest.description_en = suggestion.proposed_description_en;
        }
        if (suggestion.proposed_description_bn) {
          dest.description_bn = suggestion.proposed_description_bn;
        }
        dest.updated_at = now;

        state.destination_revisions.push({
          id: newUuid(),
          destination_id: dest.id,
          suggestion_id: suggestion.id,
          changed_fields: {
            name_en: dest.name_en,
            name_bn: dest.name_bn,
            aliases_added: suggestion.proposed_aliases,
          },
          attributed_contributor_id: suggestion.submitted_by,
          reviewed_by: principal.user_id,
          rationale: suggestion.decision_rationale,
          created_at: now,
        });
      }
    } else if (suggestion.suggestion_type === 'new_destination') {
      const upa =
        seedJson.upazilas.find((u) => u.slug === suggestion.upazila_slug) ?? seedJson.upazilas[0]!;
      const newDestId = newUuid();
      const slug = `${suggestion.proposed_name_en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
      state.destinations.push({
        id: newDestId,
        slug,
        name_en: suggestion.proposed_name_en,
        name_bn: suggestion.proposed_name_bn,
        destination_type: 'para',
        upazila_id: upa.id,
        upazila_slug: upa.slug,
        upazila_name_en: upa.name_en,
        upazila_name_bn: upa.name_bn,
        lat: suggestion.proposed_lat ?? 21.85,
        lng: suggestion.proposed_lng ?? 92.5,
        elevation_m: 450,
        difficulty: 'moderate',
        description_en: suggestion.proposed_description_en ?? 'Community-proposed destination.',
        description_bn: suggestion.proposed_description_bn ?? 'কমিউনিটি প্রস্তাবিত গন্তব্য।',
        aliases: suggestion.proposed_aliases.map((v) => ({
          value: v,
          kind: 'alternate_spelling',
          weight: 0.9,
        })),
        updated_at: now,
      });
      suggestion.destination_id = newDestId;
    }
  }

  saveStore(state);
  return NextResponse.json({ item: suggestion });
}
