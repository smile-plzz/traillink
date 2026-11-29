import type { AuthPrincipal, VerificationTier } from './types';

export const TIER_RANK: Record<VerificationTier, number> = {
  L0: 0,
  L1: 1,
  L2: 2,
  L3: 3,
  L4: 4,
};

export function hasMinTier(principal: AuthPrincipal, minTier: VerificationTier): boolean {
  if (minTier === 'L0') return true;
  if (!principal.is_authenticated || principal.account_status !== 'active') return false;
  return TIER_RANK[principal.verification_tier] >= TIER_RANK[minTier];
}

export function isActiveAdmin(principal: AuthPrincipal): boolean {
  return (
    principal.is_authenticated &&
    principal.account_status === 'active' &&
    principal.role === 'admin' &&
    TIER_RANK[principal.verification_tier] >= TIER_RANK.L1
  );
}

/**
 * Only L4 Authorised Notice Verifiers may publish/supersede official access notices (`G-01`).
 * Admin role alone NEVER grants L4 authority (`FR-VER-07`, `FR-ACC-02`).
 */
export function canPublishOfficialNotice(principal: AuthPrincipal): boolean {
  return (
    principal.is_authenticated &&
    principal.account_status === 'active' &&
    principal.verification_tier === 'L4'
  );
}

/**
 * Gate G1 locked decision: L1+ instant sign-up unlocks posts, visitor availability,
 * geo suggestions, flags, access alerts, AND route creation/proposals (`FR-ROUTE-05`).
 * `organiser` is strictly scoped identically to `trekker` (`FR-VER-03`).
 */
export function canContributeCommunity(principal: AuthPrincipal): boolean {
  return hasMinTier(principal, 'L1');
}

export function canCreateRouteProposal(principal: AuthPrincipal): boolean {
  return hasMinTier(principal, 'L1');
}

export function canSubmitProviderAvailability(
  principal: AuthPrincipal,
  listingId: string,
): boolean {
  if (!principal.is_authenticated || principal.account_status !== 'active') return false;
  if (principal.role !== 'provider') return false;
  if (TIER_RANK[principal.verification_tier] < TIER_RANK.L3) return false;
  return principal.assigned_listing_ids.includes(listingId);
}

export function canReviewWithheldContent(principal: AuthPrincipal): boolean {
  return isActiveAdmin(principal) || canPublishOfficialNotice(principal);
}

export function canModeratePosts(principal: AuthPrincipal): boolean {
  return isActiveAdmin(principal);
}

export function canManageGeography(principal: AuthPrincipal): boolean {
  return isActiveAdmin(principal);
}

export function canAppointTier(
  actor: AuthPrincipal,
  targetUserId: string,
  targetTier: VerificationTier,
  activeAdminCount: number,
): { allowed: boolean; reason?: string } {
  if (!isActiveAdmin(actor)) {
    return { allowed: false, reason: 'Only active administrators may change verification tiers.' };
  }
  if (targetTier === 'L4' && activeAdminCount > 1 && actor.user_id === targetUserId) {
    return {
      allowed: false,
      reason:
        'Dual-admin separation requires another administrator to appoint L4 once >1 admin exists.',
    };
  }
  return { allowed: true };
}

export function computeCapabilitiesSummary(principal: AuthPrincipal) {
  const isNewAccount =
    principal.created_at !== null &&
    Date.now() - new Date(principal.created_at).getTime() < 24 * 60 * 60 * 1000;

  return {
    role: principal.role,
    verification_tier: principal.verification_tier,
    account_status: principal.account_status,
    is_new_account_24h: isNewAccount,
    capabilities: {
      browse_and_save_offline: true,
      vote_public: true,
      create_posts: canContributeCommunity(principal),
      create_routes: canCreateRouteProposal(principal),
      submit_visitor_availability: canContributeCommunity(principal),
      submit_geo_suggestions: canContributeCommunity(principal),
      flag_and_alert: canContributeCommunity(principal),
      manage_linked_provider_listings:
        principal.role === 'provider' &&
        hasMinTier(principal, 'L3') &&
        principal.assigned_listing_ids.length > 0,
      moderate_content: canModeratePosts(principal),
      review_withheld_safety: canReviewWithheldContent(principal),
      publish_official_notices: canPublishOfficialNotice(principal),
      manage_verifications: isActiveAdmin(principal),
    },
  };
}
