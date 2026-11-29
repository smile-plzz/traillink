-- ============================================================================
-- TrailLink Release 1 MVP — Migration 0002: RLS, Live Helpers & Invoker Views
-- ============================================================================
-- Task: T-203 | Owner: A3 (Data & Geo)
-- Target Engine: Supabase PostgreSQL 15/16+
--
-- Enforces:
--   - Live DB lookup SECURITY DEFINER helpers (no stale JWT trust)
--   - ENABLE ROW LEVEL SECURITY on ALL 28 core MVP tables
--   - Strict L0-L3 isolation for withheld_review/under_review posts,
--     quarantined post_revisions, and post_sensitivity_screenings
--   - Strictly append-only availability_updates, audit_logs, access_notices
--   - Non-public geo_suggestions (destination_suggestions) until approved
--   - L1+ route creation alignment (community_contributed -> pending_review)
--   - L4-only official access_notices writes (admin without L4 is denied)
--   - WITH (security_invoker = true) on ALL 7 views
-- ============================================================================

-- ============================================================================
-- 0. Supabase auth.uid() Fallback Guard (for local/CI vanilla Postgres runs)
-- ============================================================================

DO $$
BEGIN
  IF to_regnamespace('auth') IS NULL THEN
    CREATE SCHEMA auth;
  END IF;

  IF to_regprocedure('auth.uid()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION auth.uid() RETURNS UUID
      LANGUAGE sql
      STABLE
      AS $body$
        SELECT COALESCE(
          nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
          (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
        );
      $body$;
    $fn$;
  END IF;
END $$;

-- Ensure standard Supabase roles exist in vanilla local Postgres environments
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END $$;

-- ============================================================================
-- 1. Live DB Lookup SECURITY DEFINER Helpers (T-104 §6.1, TM-02.3, B-02)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auth_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.auth_subject = auth.uid()
     OR (u.auth_subject IS NULL AND u.id = auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_is_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = public.auth_current_user_id()
      AND u.account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.auth_current_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT ur.role::public.app_role
      FROM public.users u
      JOIN public.user_roles ur ON ur.user_id = u.id
      WHERE u.id = public.auth_current_user_id()
        AND u.account_status = 'active'
        AND ur.revoked_at IS NULL
      ORDER BY ur.is_primary DESC, ur.granted_at DESC
      LIMIT 1
    ),
    'public'::public.app_role
  );
$$;

CREATE OR REPLACE FUNCTION public.auth_current_tier()
RETURNS public.verification_tier
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT vr.granted_tier::public.verification_tier
      FROM public.users u
      JOIN public.verification_records vr ON vr.user_id = u.id
      WHERE u.id = public.auth_current_user_id()
        AND u.account_status = 'active'
        AND vr.status = 'approved'
        AND vr.revoked_at IS NULL
        AND (vr.valid_from IS NULL OR vr.valid_from <= now())
        AND (vr.valid_until IS NULL OR vr.valid_until > now())
      ORDER BY vr.reviewed_at DESC NULLS LAST, vr.created_at DESC
      LIMIT 1
    ),
    'L0'::public.verification_tier
  );
$$;

CREATE OR REPLACE FUNCTION public.auth_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.auth_is_active()
    AND (
      public.auth_current_role() = 'admin'::public.app_role
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = public.auth_current_user_id()
          AND ur.role = 'admin'
          AND ur.revoked_at IS NULL
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.auth_is_l4_verifier()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.auth_is_active()
    AND public.auth_current_tier() = 'L4'::public.verification_tier;
$$;

CREATE OR REPLACE FUNCTION public.auth_owns_listing(p_listing_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.auth_is_active()
    AND public.auth_current_role() = 'provider'::public.app_role
    AND public.auth_current_tier() >= 'L3'::public.verification_tier
    AND EXISTS (
      SELECT 1
      FROM public.provider_listing_assignments pla
      WHERE pla.listing_id = p_listing_id
        AND pla.provider_user_id = public.auth_current_user_id()
        AND pla.status = 'active'
        AND pla.revoked_at IS NULL
    );
$$;

REVOKE ALL ON FUNCTION public.auth_current_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_is_active() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_current_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_current_tier() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_is_l4_verifier() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auth_owns_listing(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.auth_current_user_id() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_is_active() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_current_role() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_current_tier() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_is_l4_verifier() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auth_owns_listing(UUID) TO anon, authenticated, service_role;

-- Guard non-admin updates on users privileged columns (TM-02.2)
CREATE OR REPLACE FUNCTION public.guard_users_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR public.auth_is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.auth_subject IS DISTINCT FROM OLD.auth_subject
     OR NEW.account_status IS DISTINCT FROM OLD.account_status
     OR NEW.email_verified_at IS DISTINCT FROM OLD.email_verified_at
     OR NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at THEN
    RAISE EXCEPTION 'Only an active admin may modify privileged user account fields.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_guard_privileged ON public.users;
CREATE TRIGGER trg_users_guard_privileged
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_users_privileged_columns();

-- ============================================================================
-- 2. Privilege Hardening on Append-Only & Sensitive Tables
-- ============================================================================

REVOKE UPDATE, DELETE, TRUNCATE ON public.destination_revisions FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.route_versions FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.post_sensitivity_screenings FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.post_revisions FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.vote_anomaly_events FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.access_notices FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.availability_updates FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.moderation_actions FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated;

-- ============================================================================
-- 3. Enable Row-Level Security on ALL 28 Core Tables
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administrative_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_names ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_administrative_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_sensitivity_screenings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_anomaly_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_notice_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_listing_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_records ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. Explicit RLS Policies (Per Role & Verification Tier)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 4.1 Identity, Roles & Verification
-- ----------------------------------------------------------------------------

CREATE POLICY users_select_own_or_admin
  ON public.users
  FOR SELECT
  TO authenticated
  USING (
    id = public.auth_current_user_id()
    OR public.auth_is_admin()
  );

CREATE POLICY users_insert_admin_only
  ON public.users
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY users_update_own_or_admin
  ON public.users
  FOR UPDATE
  TO authenticated
  USING (
    (id = public.auth_current_user_id() AND public.auth_is_active())
    OR public.auth_is_admin()
  )
  WITH CHECK (
    (id = public.auth_current_user_id() AND public.auth_is_active())
    OR public.auth_is_admin()
  );

CREATE POLICY user_roles_select_own_or_admin
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (
    user_id = public.auth_current_user_id()
    OR public.auth_is_admin()
  );

CREATE POLICY user_roles_insert_admin_only
  ON public.user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY user_roles_update_admin_only
  ON public.user_roles
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY verification_records_select_own_or_admin
  ON public.verification_records
  FOR SELECT
  TO authenticated
  USING (
    user_id = public.auth_current_user_id()
    OR public.auth_is_admin()
  );

CREATE POLICY verification_records_insert_l2_l3_or_admin
  ON public.verification_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND user_id = public.auth_current_user_id()
      AND requested_tier IN ('L2', 'L3')
      AND granted_tier IS NULL
      AND status = 'pending'
      AND verification_method IN ('contributor_review', 'provider_affiliation')
      AND reviewed_by IS NULL
    )
  );

CREATE POLICY verification_records_update_admin_only
  ON public.verification_records
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

-- ----------------------------------------------------------------------------
-- 4.2 Geographic Hierarchy, Canonical Destinations & Suggestions
-- ----------------------------------------------------------------------------

CREATE POLICY admin_areas_select_public_or_admin
  ON public.administrative_areas
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE OR public.auth_is_admin());

CREATE POLICY admin_areas_insert_admin_only
  ON public.administrative_areas
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY admin_areas_update_admin_only
  ON public.administrative_areas
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY destinations_select_published_or_admin
  ON public.destinations
  FOR SELECT
  TO anon, authenticated
  USING (is_published = TRUE OR public.auth_is_admin());

CREATE POLICY destinations_insert_admin_only
  ON public.destinations
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY destinations_update_admin_only
  ON public.destinations
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY destination_names_select_public_or_admin
  ON public.destination_names
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.destinations d
      WHERE d.id = destination_id
        AND (d.is_published = TRUE OR public.auth_is_admin())
    )
  );

CREATE POLICY destination_names_insert_admin_only
  ON public.destination_names
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY destination_names_update_admin_only
  ON public.destination_names
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY destination_names_delete_admin_only
  ON public.destination_names
  FOR DELETE
  TO authenticated
  USING (public.auth_is_admin());

CREATE POLICY dest_admin_areas_select_public_or_admin
  ON public.destination_administrative_areas
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.destinations d
      WHERE d.id = destination_id
        AND (d.is_published = TRUE OR public.auth_is_admin())
    )
  );

CREATE POLICY dest_admin_areas_insert_admin_only
  ON public.destination_administrative_areas
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY dest_admin_areas_update_admin_only
  ON public.destination_administrative_areas
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY dest_admin_areas_delete_admin_only
  ON public.destination_administrative_areas
  FOR DELETE
  TO authenticated
  USING (public.auth_is_admin());

CREATE POLICY destination_revisions_select_public_or_admin
  ON public.destination_revisions
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.destinations d
      WHERE d.id = destination_id
        AND (d.is_published = TRUE OR public.auth_is_admin())
    )
  );

CREATE POLICY destination_revisions_insert_admin_only
  ON public.destination_revisions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

-- Non-public geo_suggestions until approved (Gate G1 Open Decision #10)
CREATE POLICY destination_suggestions_select_scoped
  ON public.destination_suggestions
  FOR SELECT
  TO anon, authenticated
  USING (
    status IN ('approved', 'partially_approved')
    OR submitted_by = public.auth_current_user_id()
    OR public.auth_is_admin()
  );

CREATE POLICY destination_suggestions_insert_l1_plus
  ON public.destination_suggestions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND public.auth_current_tier() >= 'L1'::public.verification_tier
    AND submitted_by = public.auth_current_user_id()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND merged_revision_id IS NULL
  );

CREATE POLICY destination_suggestions_update_admin_or_withdraw
  ON public.destination_suggestions
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND submitted_by = public.auth_current_user_id()
      AND status = 'pending'
    )
  )
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND submitted_by = public.auth_current_user_id()
      AND status = 'withdrawn'
    )
  );

-- ----------------------------------------------------------------------------
-- 4.3 Trail Routes, Immutable Route Versions & Route Stops (L1+ Route Creation)
-- ----------------------------------------------------------------------------

CREATE POLICY routes_select_published_own_or_admin
  ON public.routes
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_public = TRUE AND review_status = 'published')
    OR created_by = public.auth_current_user_id()
    OR public.auth_is_admin()
  );

CREATE POLICY routes_insert_l1_proposal_or_admin
  ON public.routes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND public.auth_current_tier() >= 'L1'::public.verification_tier
      AND created_by = public.auth_current_user_id()
      AND route_source_type = 'community_contributed'
      AND is_public = FALSE
      AND review_status IN ('draft', 'pending_review')
    )
  );

CREATE POLICY routes_update_own_draft_or_admin
  ON public.routes
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND created_by = public.auth_current_user_id()
      AND route_source_type = 'community_contributed'
      AND is_public = FALSE
      AND review_status IN ('draft', 'pending_review')
    )
  )
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND created_by = public.auth_current_user_id()
      AND route_source_type = 'community_contributed'
      AND is_public = FALSE
      AND review_status IN ('draft', 'pending_review', 'archived')
    )
  );

CREATE POLICY route_versions_select_scoped
  ON public.route_versions
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.routes r
      WHERE r.id = route_id
        AND (
          (r.is_public = TRUE AND r.review_status = 'published')
          OR r.created_by = public.auth_current_user_id()
          OR public.auth_is_admin()
        )
    )
  );

CREATE POLICY route_versions_insert_l1_proposal_or_admin
  ON public.route_versions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND public.auth_current_tier() >= 'L1'::public.verification_tier
      AND created_by = public.auth_current_user_id()
      AND approved_by IS NULL
      AND approved_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.routes r
        WHERE r.id = route_id
          AND r.route_source_type = 'community_contributed'
          AND (
            r.created_by = public.auth_current_user_id()
            OR (r.is_public = TRUE AND r.review_status = 'published')
          )
      )
    )
  );

CREATE POLICY route_stops_select_scoped
  ON public.route_stops
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.route_versions rv
      JOIN public.routes r ON r.id = rv.route_id
      WHERE rv.id = route_version_id
        AND (
          (r.is_public = TRUE AND r.review_status = 'published')
          OR r.created_by = public.auth_current_user_id()
          OR public.auth_is_admin()
        )
    )
  );

CREATE POLICY route_stops_insert_l1_proposal_or_admin
  ON public.route_stops
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND public.auth_current_tier() >= 'L1'::public.verification_tier
      AND EXISTS (
        SELECT 1
        FROM public.route_versions rv
        WHERE rv.id = route_version_id
          AND rv.created_by = public.auth_current_user_id()
          AND rv.approved_by IS NULL
      )
    )
  );

CREATE POLICY route_stops_update_admin_only
  ON public.route_stops
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

-- ----------------------------------------------------------------------------
-- 4.4 Community Posts, Revisions & Sensitivity Screenings (Section 7.4)
-- ----------------------------------------------------------------------------

-- L0-L3 can never read withheld_review / under_review / hidden / removed non-own posts.
CREATE POLICY posts_select_isolation
  ON public.posts
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      moderation_status IN ('published', 'flagged', 'restricted')
      AND retracted_at IS NULL
    )
    OR author_id = public.auth_current_user_id()
    OR public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY posts_insert_l1_plus
  ON public.posts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND public.auth_current_tier() >= 'L1'::public.verification_tier
    AND author_id = public.auth_current_user_id()
    AND moderation_status IN ('published', 'withheld_review', 'under_review')
    AND is_sanitized_summary = FALSE
    AND title_sanitized = FALSE
  );

CREATE POLICY posts_update_author_l4_or_admin
  ON public.posts
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (
      public.auth_is_l4_verifier()
      AND moderation_status IN ('withheld_review', 'under_review')
    )
    OR (
      public.auth_is_active()
      AND author_id = public.auth_current_user_id()
      AND moderation_status = 'published'
      AND retracted_at IS NULL
    )
  )
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_l4_verifier()
      AND moderation_status IN ('published', 'restricted', 'hidden', 'removed')
    )
    OR (
      public.auth_is_active()
      AND author_id = public.auth_current_user_id()
      AND moderation_status IN ('published', 'withheld_review', 'under_review', 'removed')
    )
  );

-- Strictly admin and L4 ONLY — never exposed to L0-L3 or post authors (B-01)
CREATE POLICY post_sensitivity_screenings_select_admin_or_l4
  ON public.post_sensitivity_screenings
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY post_sensitivity_screenings_insert_admin_or_l4
  ON public.post_sensitivity_screenings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

-- Quarantined revisions are strictly isolated to admin and L4 moderators
CREATE POLICY post_revisions_select_isolation
  ON public.post_revisions
  FOR SELECT
  TO anon, authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
    OR (
      is_quarantined = FALSE
      AND EXISTS (
        SELECT 1
        FROM public.posts p
        WHERE p.id = post_id
          AND (
            (p.moderation_status IN ('published', 'flagged', 'restricted') AND p.retracted_at IS NULL)
            OR p.author_id = public.auth_current_user_id()
          )
      )
    )
  );

CREATE POLICY post_revisions_insert_author_l4_or_admin
  ON public.post_revisions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
    OR (
      public.auth_is_active()
      AND is_quarantined = FALSE
      AND edited_by = public.auth_current_user_id()
      AND EXISTS (
        SELECT 1
        FROM public.posts p
        WHERE p.id = post_id
          AND p.author_id = public.auth_current_user_id()
          AND p.moderation_status = 'published'
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 4.5 Public Voting & Privacy-Preserving Telemetry (FR-VOT-01..09)
-- ----------------------------------------------------------------------------

CREATE POLICY vote_identities_select_own_or_admin
  ON public.vote_identities
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (
      identity_type = 'authenticated_user'
      AND user_id = public.auth_current_user_id()
    )
  );

CREATE POLICY vote_identities_insert_own_or_admin
  ON public.vote_identities
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR (
      public.auth_is_active()
      AND identity_type = 'authenticated_user'
      AND user_id = public.auth_current_user_id()
      AND anonymous_voting_id IS NULL
      AND is_blocked = FALSE
    )
  );

CREATE POLICY vote_identities_update_admin_only
  ON public.vote_identities
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY votes_select_own_or_admin
  ON public.votes
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (user_id IS NOT NULL AND user_id = public.auth_current_user_id())
  );

CREATE POLICY votes_insert_published_posts_only
  ON public.votes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND user_id = public.auth_current_user_id()
    AND anonymous_voting_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.vote_identities vi
      WHERE vi.id = vote_identity_id
        AND vi.identity_type = 'authenticated_user'
        AND vi.user_id = public.auth_current_user_id()
        AND vi.is_blocked = FALSE
    )
    AND EXISTS (
      SELECT 1
      FROM public.posts p
      WHERE p.id = post_id
        AND p.moderation_status = 'published'
        AND p.retracted_at IS NULL
    )
  );

CREATE POLICY votes_update_own_published_posts_only
  ON public.votes
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_active()
    AND user_id = public.auth_current_user_id()
    AND EXISTS (
      SELECT 1
      FROM public.posts p
      WHERE p.id = post_id
        AND p.moderation_status = 'published'
        AND p.retracted_at IS NULL
    )
  )
  WITH CHECK (
    public.auth_is_active()
    AND user_id = public.auth_current_user_id()
    AND EXISTS (
      SELECT 1
      FROM public.posts p
      WHERE p.id = post_id
        AND p.moderation_status = 'published'
        AND p.retracted_at IS NULL
    )
  );

CREATE POLICY vote_anomaly_events_select_admin_only
  ON public.vote_anomaly_events
  FOR SELECT
  TO authenticated
  USING (public.auth_is_admin());

CREATE POLICY vote_anomaly_events_insert_admin_only
  ON public.vote_anomaly_events
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

-- ----------------------------------------------------------------------------
-- 4.6 Official Access Notices & Verification Queue (L4-Only Writes; Append-Only)
-- ----------------------------------------------------------------------------

CREATE POLICY notice_sources_select_public_or_admin_l4
  ON public.notice_sources
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = TRUE
    OR public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY notice_sources_insert_admin_only
  ON public.notice_sources
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY notice_sources_update_admin_only
  ON public.notice_sources
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY access_notices_select_public
  ON public.access_notices
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Strictly L4 active verifiers ONLY; non-L4 admin is denied (G-01, FR-ACC-02, FR-VER-07)
CREATE POLICY access_notices_insert_l4_only
  ON public.access_notices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_l4_verifier()
    AND verified_by = public.auth_current_user_id()
    AND verifier_tier_snapshot = 'L4'
  );

CREATE POLICY access_notice_alerts_select_scoped
  ON public.access_notice_alerts
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_l4_verifier()
    OR public.auth_is_admin()
    OR reported_by = public.auth_current_user_id()
  );

CREATE POLICY access_notice_alerts_insert_l1_plus
  ON public.access_notice_alerts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND public.auth_current_tier() >= 'L1'::public.verification_tier
    AND reported_by = public.auth_current_user_id()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND resulting_notice_id IS NULL
  );

-- L4 resolves with official notice; non-L4 admin may only triage (in_review / dismissed)
CREATE POLICY access_notice_alerts_update_l4_or_admin_triage
  ON public.access_notice_alerts
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_l4_verifier()
    OR public.auth_is_admin()
  )
  WITH CHECK (
    public.auth_is_l4_verifier()
    OR (
      public.auth_is_admin()
      AND status IN ('pending', 'in_review', 'dismissed')
      AND resulting_notice_id IS NULL
    )
  );

-- ----------------------------------------------------------------------------
-- 4.7 Accommodations & Append-Only Dual-Source Availability (G-05)
-- ----------------------------------------------------------------------------

CREATE POLICY availability_listings_select_public_owner_or_admin
  ON public.availability_listings
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = TRUE
    OR public.auth_is_admin()
    OR public.auth_owns_listing(id)
  );

CREATE POLICY availability_listings_insert_admin_only
  ON public.availability_listings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY availability_listings_update_admin_or_linked_provider
  ON public.availability_listings
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_owns_listing(id)
  )
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_owns_listing(id)
  );

CREATE POLICY provider_assignments_select_own_or_admin
  ON public.provider_listing_assignments
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR provider_user_id = public.auth_current_user_id()
  );

CREATE POLICY provider_assignments_insert_admin_only
  ON public.provider_listing_assignments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY provider_assignments_update_admin_only
  ON public.provider_listing_assignments
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY availability_updates_select_public
  ON public.availability_updates
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

CREATE POLICY availability_updates_insert_dual_source
  ON public.availability_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND submitted_by = public.auth_current_user_id()
    AND (
      (
        source_type = 'visitor'
        AND public.auth_current_tier() >= 'L1'::public.verification_tier
        AND provider_assignment_id IS NULL
      )
      OR (
        source_type = 'provider'
        AND public.auth_owns_listing(listing_id)
        AND submitter_tier_snapshot IN ('L3', 'L4')
        AND EXISTS (
          SELECT 1
          FROM public.provider_listing_assignments pla
          WHERE pla.id = provider_assignment_id
            AND pla.listing_id = listing_id
            AND pla.provider_user_id = public.auth_current_user_id()
            AND pla.status = 'active'
            AND pla.revoked_at IS NULL
        )
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 4.8 Media, Moderation Actions, Audit Logs & Idempotency Records
-- ----------------------------------------------------------------------------

CREATE POLICY media_select_isolation
  ON public.media
  FOR SELECT
  TO anon, authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
    OR (
      uploader_id = public.auth_current_user_id()
      AND moderation_status IN ('pending_processing', 'published')
    )
    OR (
      moderation_status = 'published'
      AND storage_bucket = 'public-media'
      AND exif_stripped_at IS NOT NULL
      AND exif_gps_verified_absent = TRUE
      AND (
        post_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.posts p
          WHERE p.id = post_id
            AND p.retracted_at IS NULL
            AND (
              p.moderation_status IN ('published', 'flagged')
              OR (
                p.moderation_status = 'restricted'
                AND p.is_sanitized_summary = TRUE
                AND cleared_for_restricted_post = TRUE
              )
            )
        )
      )
    )
  );

CREATE POLICY media_insert_l1_quarantine_only
  ON public.media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_active()
    AND public.auth_current_tier() >= 'L1'::public.verification_tier
    AND uploader_id = public.auth_current_user_id()
    AND storage_bucket = 'private-quarantine'
    AND moderation_status = 'pending_processing'
  );

CREATE POLICY media_update_admin_or_l4
  ON public.media
  FOR UPDATE
  TO authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  )
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY moderation_actions_select_admin_or_l4
  ON public.moderation_actions
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY moderation_actions_insert_flag_or_moderator
  ON public.moderation_actions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
    OR (
      public.auth_is_active()
      AND public.auth_current_tier() >= 'L1'::public.verification_tier
      AND actor_id = public.auth_current_user_id()
      AND action_type = 'flag_submitted'
    )
  );

CREATE POLICY audit_logs_select_admin_or_own_tier_history
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR (
      target_user_id = public.auth_current_user_id()
      AND event_category IN ('role_change', 'verification_tier_change')
    )
  );

CREATE POLICY audit_logs_insert_admin_or_l4
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.auth_is_admin()
    OR public.auth_is_l4_verifier()
  );

CREATE POLICY idempotency_records_select_own_or_admin
  ON public.idempotency_records
  FOR SELECT
  TO authenticated
  USING (
    public.auth_is_admin()
    OR actor_scope = ('user:' || public.auth_current_user_id()::text)
  );

CREATE POLICY idempotency_records_insert_admin_only
  ON public.idempotency_records
  FOR INSERT
  TO authenticated
  WITH CHECK (public.auth_is_admin());

CREATE POLICY idempotency_records_update_admin_only
  ON public.idempotency_records
  FOR UPDATE
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE POLICY idempotency_records_delete_admin_only
  ON public.idempotency_records
  FOR DELETE
  TO authenticated
  USING (public.auth_is_admin());

-- ============================================================================
-- 5. Canonical Security-Invoker Read Views (ALL 7 Views, B-02)
-- ============================================================================

CREATE OR REPLACE VIEW public.v_current_access_notices
WITH (security_invoker = true) AS
SELECT
  an.*,
  'published'::text AS moderation_status,
  (an.expires_at IS NOT NULL AND an.expires_at < now()) AS is_expired
FROM public.access_notices an
WHERE NOT EXISTS (
  SELECT 1
  FROM public.access_notices newer
  WHERE newer.supersedes_notice_id = an.id
);

CREATE OR REPLACE VIEW public.v_access_notice_history
WITH (security_invoker = true) AS
SELECT
  an.*,
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.access_notices newer
      WHERE newer.supersedes_notice_id = an.id
    ) THEN 'archived'
    ELSE 'published'
  END AS moderation_status,
  (an.expires_at IS NOT NULL AND an.expires_at < now()) AS is_expired
FROM public.access_notices an;

CREATE OR REPLACE VIEW public.availability_logs
WITH (security_invoker = true) AS
SELECT * FROM public.availability_updates;

CREATE OR REPLACE VIEW public.v_latest_dual_availability
WITH (security_invoker = true) AS
SELECT DISTINCT ON (au.listing_id, au.source_type)
  au.listing_id,
  au.source_type,
  au.id AS update_id,
  au.availability_status,
  au.capacity,
  au.food_available,
  au.water_available,
  au.note_en,
  au.note_bn,
  au.note_language,
  au.observed_at,
  au.submitted_at,
  au.submitted_by,
  au.submitter_tier_snapshot
FROM public.availability_updates au
ORDER BY au.listing_id, au.source_type, au.observed_at DESC, au.submitted_at DESC;

CREATE OR REPLACE VIEW public.v_public_posts
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.destination_id,
  p.route_id,
  p.author_id,
  p.author_tier_snapshot,
  p.category,
  p.language,
  CASE
    WHEN p.moderation_status = 'restricted' AND p.is_sanitized_summary = TRUE AND p.title_sanitized = FALSE
      THEN NULL
    ELSE p.title
  END AS title,
  p.body,
  p.observed_at,
  p.published_at,
  p.moderation_status,
  p.verification_status,
  p.is_sanitized_summary,
  p.edited_at,
  p.created_at
FROM public.posts p
WHERE (
  p.moderation_status IN ('published', 'flagged')
  OR (p.moderation_status = 'restricted' AND p.is_sanitized_summary = TRUE)
)
  AND p.retracted_at IS NULL;

CREATE OR REPLACE VIEW public.v_public_media
WITH (security_invoker = true) AS
SELECT
  m.id,
  m.uploader_id,
  m.target_type,
  m.post_id,
  m.destination_id,
  m.route_id,
  m.availability_listing_id,
  m.storage_bucket,
  m.storage_path,
  m.mime_type,
  m.file_size_bytes,
  m.width_px,
  m.height_px,
  m.sha256_checksum,
  m.caption_en,
  m.caption_bn,
  m.alt_text_en,
  m.alt_text_bn,
  m.created_at
FROM public.media m
WHERE m.moderation_status = 'published'
  AND m.storage_bucket = 'public-media'
  AND m.exif_stripped_at IS NOT NULL
  AND m.exif_gps_verified_absent = TRUE
  AND (
    m.post_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.posts p
      WHERE p.id = m.post_id
        AND p.retracted_at IS NULL
        AND (
          p.moderation_status IN ('published', 'flagged')
          OR (
            p.moderation_status = 'restricted'
            AND p.is_sanitized_summary = TRUE
            AND m.cleared_for_restricted_post = TRUE
          )
        )
    )
  );

CREATE OR REPLACE VIEW public.v_verification_audit_logs
WITH (security_invoker = true) AS
SELECT *
FROM public.audit_logs
WHERE event_category IN ('role_change', 'verification_tier_change');

GRANT SELECT ON public.v_current_access_notices TO anon, authenticated;
GRANT SELECT ON public.v_access_notice_history TO anon, authenticated;
GRANT SELECT ON public.availability_logs TO anon, authenticated;
GRANT SELECT ON public.v_latest_dual_availability TO anon, authenticated;
GRANT SELECT ON public.v_public_posts TO anon, authenticated;
GRANT SELECT ON public.v_public_media TO anon, authenticated;
GRANT SELECT ON public.v_verification_audit_logs TO authenticated;
