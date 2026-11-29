export type AccountRole = 'public' | 'trekker' | 'organiser' | 'provider' | 'admin';

export type VerificationTier = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

export type AccountStatus = 'active' | 'pending_verification' | 'suspended' | 'revoked';

export interface AuthPrincipal {
  user_id: string | null;
  email: string | null;
  display_name: string;
  role: AccountRole;
  verification_tier: VerificationTier;
  account_status: AccountStatus;
  created_at: string | null;
  assigned_listing_ids: string[];
  is_authenticated: boolean;
}

export const ANONYMOUS_PRINCIPAL: AuthPrincipal = {
  user_id: null,
  email: null,
  display_name: 'Public Visitor',
  role: 'public',
  verification_tier: 'L0',
  account_status: 'active',
  created_at: null,
  assigned_listing_ids: [],
  is_authenticated: false,
};
