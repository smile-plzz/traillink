-- ============================================================================
-- TrailLink Release 1 MVP — Logical PostgreSQL + PostGIS Schema (T-102)
-- ============================================================================
-- Owner: A3 (Data & Geo)
-- Status: Wave 1 Logical Schema Draft (for Gate G1 Review)
-- Target Engine: PostgreSQL 15/16+ with PostGIS 3.x (Supabase-compatible)
-- Region Focus: Bandarban, Bangladesh (SRID 4326 WGS84)
--
-- Core Guardrails Enforced by Schema Design:
--   G-01: Official access notices (`access_notices`) are strictly separated from
--         `posts`, `votes`, `destinations`, `routes`, and `availability_updates`;
--         only L4 verifiers (`verifier_tier_snapshot = 'L4'`) may write notices.
--   G-03: `routes` contains NO column implying current legal openness.
--   G-04: Sensitive/tactical reports (`withheld_review` / `under_review` with
--         `safety_7_4`) isolate raw title/body in `post_revisions.is_quarantined`
--         when redacted and store classifier hits in `post_sensitivity_screenings`
--         (admin/L4-only), never exposing raw tactical text or rule hits to L0-L3.
--   G-05: `availability_updates` is strictly append-only and separates
--         `provider` (L3+ assigned) from `visitor` (L1+) observations.
--   G-06: `votes` and `vote_identities` store opaque `anonymous_voting_id` or
--         nullable `user_id` with zero raw IP address columns.
--   G-07: Canonical `destinations` are protected; community edits enter
--         `destination_suggestions` and merge into `destination_revisions`.
--   G-08: Offline-creatable entities carry `idempotency_key` unique indexes.
--   G-09: `media` requires `exif_stripped_at` and `exif_gps_verified_absent`
--         before entering `published` state.
--   G-10: Release 2 tables (`expeditions`, bookings/payments, live GPS tracks)
--         are explicitly excluded from this MVP schema.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- ============================================================================
-- Shared Trigger Functions (Immutability & Timestamps)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_row_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is strictly append-only; % operations are prohibited.',
    TG_TABLE_NAME, TG_OP
    USING ERRCODE = '42501';
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. Identity, Roles & Tiered Verification (FR-VER-01 .. FR-VER-09)
-- ============================================================================

CREATE TABLE public.users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject      UUID UNIQUE, -- Links to Supabase auth.users.id
  display_name      TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 100),
  preferred_locale  TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'bn')),
  email_verified_at TIMESTAMPTZ,
  phone_verified_at TIMESTAMPTZ,
  account_status    TEXT NOT NULL DEFAULT 'active'
                    CHECK (account_status IN ('active', 'pending_verification', 'suspended', 'revoked', 'deactivated')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.users IS
  'Core user identity record. Account roles and L0-L4 verification tiers are stored separately in user_roles and verification_records.';

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.user_roles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  role          TEXT NOT NULL
                CHECK (role IN ('trekker', 'organiser', 'provider', 'admin')),
  is_primary    BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by    UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  grant_reason  TEXT,
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at    TIMESTAMPTZ,
  revoked_by    UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  revoke_reason TEXT,
  CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
);

COMMENT ON TABLE public.user_roles IS
  'Account roles stored independently from verification tier (FR-VER-01). In Release 1 MVP, organiser has trekker-equivalent capabilities only (FR-VER-03, G-10).';

CREATE UNIQUE INDEX uq_user_roles_active_role
  ON public.user_roles (user_id, role)
  WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX uq_user_roles_active_primary
  ON public.user_roles (user_id)
  WHERE is_primary = TRUE AND revoked_at IS NULL;

CREATE INDEX idx_user_roles_user_active
  ON public.user_roles (user_id)
  WHERE revoked_at IS NULL;

CREATE TABLE public.verification_records (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  requested_tier      TEXT NOT NULL CHECK (requested_tier IN ('L0', 'L1', 'L2', 'L3', 'L4')),
  granted_tier        TEXT CHECK (granted_tier IN ('L0', 'L1', 'L2', 'L3', 'L4')),
  verification_method TEXT NOT NULL CHECK (
    verification_method IN (
      'anonymous',
      'email_otp',
      'phone_otp',
      'contributor_review',
      'provider_affiliation',
      'admin_appointment'
    )
  ),
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'approved', 'rejected', 'revoked', 'superseded')),
  evidence_summary    TEXT,
  evidence_metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviewed_by         UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  review_reason       TEXT,
  reviewed_at         TIMESTAMPTZ,
  valid_from          TIMESTAMPTZ,
  valid_until         TIMESTAMPTZ,
  revoked_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR granted_tier IS NOT NULL),
  CHECK (
    granted_tier IS DISTINCT FROM 'L4'
    OR (verification_method = 'admin_appointment' AND reviewed_by IS NOT NULL)
  ),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until > valid_from)
);

COMMENT ON TABLE public.verification_records IS
  'Tiered verification workflow and active tier state (L0-L4), independent of user_roles (FR-VER-02..07). L4 requires admin appointment.';

CREATE UNIQUE INDEX uq_verification_records_active_user
  ON public.verification_records (user_id)
  WHERE status = 'approved' AND revoked_at IS NULL;

CREATE INDEX idx_verification_records_status_tier
  ON public.verification_records (status, requested_tier, created_at DESC);

CREATE TRIGGER trg_verification_records_updated_at
  BEFORE UPDATE ON public.verification_records
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_l4_admin_appointment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.granted_tier = 'L4' OR (NEW.requested_tier = 'L4' AND NEW.status = 'approved') THEN
    IF NEW.verification_method <> 'admin_appointment' OR NEW.reviewed_by IS NULL THEN
      RAISE EXCEPTION 'L4 verification requires admin_appointment and a valid reviewed_by admin.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.users u
      JOIN public.user_roles ur ON ur.user_id = u.id
      WHERE u.id = NEW.reviewed_by
        AND u.account_status = 'active'
        AND ur.role = 'admin'
        AND ur.revoked_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Only an active admin account may grant or approve L4 verification.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_verification_records_l4_admin
  BEFORE INSERT OR UPDATE ON public.verification_records
  FOR EACH ROW EXECUTE FUNCTION public.enforce_l4_admin_appointment();

-- ============================================================================
-- 2. Geographic Hierarchy, Canonical Destinations & Suggestions (FR-GEO-01..12)
-- ============================================================================

CREATE TABLE public.administrative_areas (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_area_id UUID REFERENCES public.administrative_areas(id) ON DELETE RESTRICT,
  area_level     TEXT NOT NULL
                 CHECK (area_level IN ('division', 'district', 'upazila', 'union', 'locality')),
  slug           TEXT NOT NULL UNIQUE,
  pcode          TEXT UNIQUE, -- Optional Bangladesh BBS geocode
  name_en        TEXT NOT NULL CHECK (char_length(trim(name_en)) > 0),
  name_bn        TEXT NOT NULL CHECK (char_length(trim(name_bn)) > 0),
  centroid       geography(Point, 4326),
  boundary       geography(MultiPolygon, 4326),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (parent_area_id IS DISTINCT FROM id)
);

COMMENT ON TABLE public.administrative_areas IS
  'Hierarchical Bangladesh administrative taxonomy (division -> district -> upazila -> union -> locality) supporting Bandarban filtering and area-level access notices.';

CREATE INDEX idx_admin_areas_parent ON public.administrative_areas (parent_area_id, area_level);
CREATE INDEX idx_admin_areas_centroid_gist ON public.administrative_areas USING GIST (centroid);
CREATE INDEX idx_admin_areas_boundary_gist ON public.administrative_areas USING GIST (boundary);
CREATE INDEX idx_admin_areas_name_en_trgm ON public.administrative_areas USING GIN (name_en gin_trgm_ops);
CREATE INDEX idx_admin_areas_name_bn_trgm ON public.administrative_areas USING GIN (name_bn gin_trgm_ops);

CREATE TRIGGER trg_administrative_areas_updated_at
  BEFORE UPDATE ON public.administrative_areas
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.destinations (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                  TEXT NOT NULL UNIQUE,
  parent_destination_id UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  destination_type      TEXT NOT NULL CHECK (
    destination_type IN (
      'peak',
      'waterfall',
      'lake',
      'para',
      'valley',
      'trailhead',
      'viewpoint',
      'ridge',
      'river_crossing',
      'hub',
      'other'
    )
  ),
  centroid              geography(Point, 4326) NOT NULL,
  bounding_area         geography(MultiPolygon, 4326),
  elevation_m           NUMERIC(6, 1) CHECK (elevation_m IS NULL OR (elevation_m >= 0 AND elevation_m <= 1500)),
  difficulty            TEXT CHECK (
    difficulty IS NULL OR difficulty IN ('easy', 'moderate', 'hard', 'challenging', 'expert')
  ),
  summary_en            TEXT NOT NULL CHECK (char_length(trim(summary_en)) > 0),
  summary_bn            TEXT NOT NULL CHECK (char_length(trim(summary_bn)) > 0),
  season_notes_en       TEXT,
  season_notes_bn       TEXT,
  is_published          BOOLEAN NOT NULL DEFAULT TRUE,
  is_offline_packable   BOOLEAN NOT NULL DEFAULT TRUE,
  current_revision      INT NOT NULL DEFAULT 1 CHECK (current_revision >= 1),
  created_by            UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (parent_destination_id IS DISTINCT FROM id),
  -- Bandarban + immediate CHT corridor envelope (FR-GEO-11)
  CHECK (
    ST_X(centroid::geometry) BETWEEN 91.95 AND 92.85
    AND ST_Y(centroid::geometry) BETWEEN 20.90 AND 22.55
  )
);

COMMENT ON TABLE public.destinations IS
  'Admin-seeded canonical Bandarban destinations/paras/landmarks with immutable UUID primary keys (FR-GEO-01, G-07). Official access status lives solely in access_notices.';

CREATE INDEX idx_destinations_centroid_gist ON public.destinations USING GIST (centroid);
CREATE INDEX idx_destinations_bounding_gist ON public.destinations USING GIST (bounding_area);
CREATE INDEX idx_destinations_type_published ON public.destinations (destination_type, is_published);
CREATE INDEX idx_destinations_parent ON public.destinations (parent_destination_id);

CREATE TRIGGER trg_destinations_updated_at
  BEFORE UPDATE ON public.destinations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.destination_names (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id  UUID NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  language_code   TEXT NOT NULL CHECK (language_code IN ('en', 'bn', 'und')),
  name_type       TEXT NOT NULL CHECK (
    name_type IN (
      'canonical',
      'short',
      'transliteration',
      'phonetic_alias',
      'local_indigenous',
      'historical'
    )
  ),
  name_text       TEXT NOT NULL CHECK (char_length(trim(name_text)) > 0),
  normalized_text TEXT NOT NULL CHECK (char_length(trim(normalized_text)) > 0),
  is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (destination_id, language_code, name_type, normalized_text)
);

COMMENT ON TABLE public.destination_names IS
  'Bilingual canonical names (en/bn) plus Romanized Bangla and local transliteration aliases for search (FR-GEO-03, FR-LANG-05).';

CREATE UNIQUE INDEX uq_destination_names_primary_canonical
  ON public.destination_names (destination_id, language_code)
  WHERE name_type = 'canonical' AND is_primary = TRUE;

CREATE INDEX idx_destination_names_dest ON public.destination_names (destination_id);
CREATE INDEX idx_destination_names_norm_trgm ON public.destination_names USING GIN (normalized_text gin_trgm_ops);
CREATE INDEX idx_destination_names_text_trgm ON public.destination_names USING GIN (name_text gin_trgm_ops);

CREATE TABLE public.destination_administrative_areas (
  destination_id         UUID NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  administrative_area_id UUID NOT NULL REFERENCES public.administrative_areas(id) ON DELETE RESTRICT,
  is_primary             BOOLEAN NOT NULL DEFAULT FALSE,
  coverage_note          TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (destination_id, administrative_area_id)
);

COMMENT ON TABLE public.destination_administrative_areas IS
  'Many-to-many mapping between destinations and administrative areas (handles trails/areas spanning multiple upazilas).';

CREATE UNIQUE INDEX uq_dest_admin_area_primary
  ON public.destination_administrative_areas (destination_id)
  WHERE is_primary = TRUE;

CREATE INDEX idx_dest_admin_area_lookup
  ON public.destination_administrative_areas (administrative_area_id, destination_id);

CREATE TABLE public.destination_revisions (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id            UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  revision_number           INT NOT NULL CHECK (revision_number >= 1),
  change_source             TEXT NOT NULL
                            CHECK (change_source IN ('admin_seed', 'admin_edit', 'suggestion_merge')),
  source_suggestion_id      UUID,
  snapshot                  JSONB NOT NULL,
  diff_summary              JSONB NOT NULL DEFAULT '{}'::jsonb,
  changed_by                UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  attributed_contributor_id UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  change_reason             TEXT NOT NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (destination_id, revision_number)
);

COMMENT ON TABLE public.destination_revisions IS
  'Append-only canonical destination revision history (FR-GEO-08, FR-GEO-12).';

CREATE TRIGGER trg_destination_revisions_append_only
  BEFORE UPDATE OR DELETE ON public.destination_revisions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE public.destination_suggestions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_destination_id UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  suggestion_type       TEXT NOT NULL CHECK (
    suggestion_type IN (
      'new_destination',
      'coordinate_fix',
      'name_alias',
      'elevation_fix',
      'boundary_fix',
      'description_edit',
      'admin_area_link'
    )
  ),
  submitted_by          UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  proposed_name_en      TEXT,
  proposed_name_bn      TEXT,
  proposed_aliases      TEXT[] NOT NULL DEFAULT '{}'::text[],
  proposed_centroid     geography(Point, 4326),
  proposed_payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  rationale             TEXT NOT NULL CHECK (char_length(trim(rationale)) > 0),
  status                TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_review', 'approved', 'partially_approved', 'rejected', 'withdrawn')
  ),
  reviewed_by           UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  review_decision_note  TEXT,
  reviewed_at           TIMESTAMPTZ,
  merged_revision_id    UUID REFERENCES public.destination_revisions(id) ON DELETE RESTRICT,
  idempotency_key       TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    suggestion_type = 'new_destination' OR target_destination_id IS NOT NULL
  ),
  CHECK (
    proposed_centroid IS NULL
    OR (
      ST_X(proposed_centroid::geometry) BETWEEN 91.95 AND 92.85
      AND ST_Y(proposed_centroid::geometry) BETWEEN 20.90 AND 22.55
    )
  ),
  UNIQUE (submitted_by, idempotency_key)
);

COMMENT ON TABLE public.destination_suggestions IS
  'Separate community geo-edit queue (FR-GEO-05..08, G-07). Suggestions never mutate canonical destinations directly.';

ALTER TABLE public.destination_revisions
  ADD CONSTRAINT fk_destination_revisions_source_suggestion
  FOREIGN KEY (source_suggestion_id) REFERENCES public.destination_suggestions(id) ON DELETE RESTRICT;

CREATE INDEX idx_dest_suggestions_status ON public.destination_suggestions (status, created_at ASC);
CREATE INDEX idx_dest_suggestions_target ON public.destination_suggestions (target_destination_id, status);

CREATE TRIGGER trg_destination_suggestions_updated_at
  BEFORE UPDATE ON public.destination_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================================
-- 3. Trail Routes, Immutable Route Versions & Non-Tactical Stops (FR-ROUTE-01..10)
-- ============================================================================

CREATE TABLE public.routes (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  slug                   TEXT NOT NULL UNIQUE,
  title_en               TEXT NOT NULL CHECK (char_length(trim(title_en)) > 0),
  title_bn               TEXT NOT NULL CHECK (char_length(trim(title_bn)) > 0),
  summary_en             TEXT NOT NULL CHECK (char_length(trim(summary_en)) > 0),
  summary_bn             TEXT NOT NULL CHECK (char_length(trim(summary_bn)) > 0),
  route_source_type      TEXT NOT NULL
                         CHECK (route_source_type IN ('canonical', 'community_contributed')),
  is_public              BOOLEAN NOT NULL DEFAULT FALSE,
  review_status          TEXT NOT NULL DEFAULT 'pending_review'
                         CHECK (review_status IN ('draft', 'pending_review', 'published', 'rejected', 'archived')),
  difficulty             TEXT NOT NULL
                         CHECK (difficulty IN ('easy', 'moderate', 'hard', 'challenging', 'expert')),
  current_version_number INT CHECK (current_version_number IS NULL OR current_version_number >= 1),
  created_by             UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.routes IS
  'Trail routes linked to a governing destination. Deliberately omits any column implying current legal openness (G-03, FR-ROUTE-06, FR-ROUTE-07).';

CREATE INDEX idx_routes_dest_visibility ON public.routes (primary_destination_id, is_public, review_status);

CREATE TRIGGER trg_routes_updated_at
  BEFORE UPDATE ON public.routes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.route_versions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id              UUID NOT NULL REFERENCES public.routes(id) ON DELETE RESTRICT,
  version_number        INT NOT NULL CHECK (version_number >= 1),
  geometry              geography(LineString, 4326) NOT NULL,
  distance_km           NUMERIC(6, 2) NOT NULL CHECK (distance_km > 0 AND distance_km <= 500),
  elevation_gain_m      NUMERIC(6, 1) CHECK (elevation_gain_m IS NULL OR elevation_gain_m >= 0),
  elevation_loss_m      NUMERIC(6, 1) CHECK (elevation_loss_m IS NULL OR elevation_loss_m >= 0),
  estimated_duration_hr NUMERIC(5, 2) CHECK (estimated_duration_hr IS NULL OR estimated_duration_hr > 0),
  season_notes_en       TEXT,
  season_notes_bn       TEXT,
  source_format         TEXT NOT NULL DEFAULT 'geojson'
                        CHECK (source_format IN ('manual', 'gpx', 'geojson')),
  vertex_count          INT NOT NULL CHECK (vertex_count BETWEEN 2 AND 10000),
  change_summary        TEXT NOT NULL,
  created_by            UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  approved_by           UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  approved_at           TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (route_id, version_number),
  CHECK (ST_IsValid(geometry::geometry)),
  CHECK (ST_NPoints(geometry::geometry) BETWEEN 2 AND 10000),
  CHECK (
    ST_XMin(geometry::geometry) >= 91.95
    AND ST_XMax(geometry::geometry) <= 92.85
    AND ST_YMin(geometry::geometry) >= 20.90
    AND ST_YMax(geometry::geometry) <= 22.55
  )
);

COMMENT ON TABLE public.route_versions IS
  'Append-only route geometry versions (every route edit creates a new version). Enforces Bandarban corridor bounds and vertex caps (FR-ROUTE-09).';

CREATE INDEX idx_route_versions_geom_gist ON public.route_versions USING GIST (geometry);
CREATE INDEX idx_route_versions_route_ver ON public.route_versions (route_id, version_number DESC);

CREATE TRIGGER trg_route_versions_append_only
  BEFORE UPDATE OR DELETE ON public.route_versions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE public.route_stops (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_version_id        UUID NOT NULL REFERENCES public.route_versions(id) ON DELETE RESTRICT,
  stop_order              INT NOT NULL CHECK (stop_order >= 1),
  destination_id          UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  stop_type               TEXT NOT NULL CHECK (
    stop_type IN (
      'trailhead',
      'water_source',
      'para_stop',
      'ridge',
      'landmark',
      'viewpoint',
      'junction',
      'camp_spot',
      'end_point'
    )
  ),
  name_en                 TEXT NOT NULL CHECK (char_length(trim(name_en)) > 0),
  name_bn                 TEXT NOT NULL CHECK (char_length(trim(name_bn)) > 0),
  notes_en                TEXT,
  notes_bn                TEXT,
  location                geography(Point, 4326) NOT NULL,
  elevation_m             NUMERIC(6, 1),
  distance_from_start_km  NUMERIC(6, 2) CHECK (distance_from_start_km IS NULL OR distance_from_start_km >= 0),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (route_version_id, stop_order),
  CHECK (
    ST_X(location::geometry) BETWEEN 91.95 AND 92.85
    AND ST_Y(location::geometry) BETWEEN 20.90 AND 22.55
  )
);

COMMENT ON TABLE public.route_stops IS
  'Non-tactical waypoints belonging to a specific immutable route_version (FR-ROUTE-04, G-04).';

CREATE INDEX idx_route_stops_location_gist ON public.route_stops USING GIST (location);
CREATE INDEX idx_route_stops_destination ON public.route_stops (destination_id);

-- ============================================================================
-- 4. Community Posts, Revisions & Sensitivity Quarantine (FR-POST-01 .. FR-POST-12)
-- ============================================================================

CREATE TABLE public.posts (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id               UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  route_id                     UUID REFERENCES public.routes(id) ON DELETE RESTRICT,
  author_id                    UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  author_tier_snapshot         TEXT NOT NULL CHECK (author_tier_snapshot IN ('L1', 'L2', 'L3', 'L4')),
  category                     TEXT NOT NULL CHECK (
    category IN (
      'trail_condition',
      'water_weather',
      'transport',
      'general_note',
      'sensitive_safety'
    )
  ),
  language                     TEXT NOT NULL CHECK (language IN ('en', 'bn')),
  title                        TEXT,
  body                         TEXT NOT NULL CHECK (char_length(trim(body)) > 0),
  observed_at                  TIMESTAMPTZ NOT NULL,
  published_at                 TIMESTAMPTZ,
  moderation_status            TEXT NOT NULL CHECK (
    moderation_status IN (
      'published',
      'withheld_review',
      'under_review',
      'flagged',
      'restricted',
      'hidden',
      'removed',
      'archived'
    )
  ),
  verification_status          TEXT NOT NULL DEFAULT 'unverified' CHECK (
    verification_status IN (
      'unverified',
      'recent_visitor_report',
      'community_corroborated',
      'locally_confirmed',
      'officially_verified',
      'disputed',
      'outdated'
    )
  ),
  withhold_reason              TEXT CHECK (
    withhold_reason IS NULL
    OR withhold_reason IN ('safety_7_4', 'moderation_hold', 'author_retracted')
  ),
  sensitivity_flagged_by_user  BOOLEAN NOT NULL DEFAULT FALSE,
  sensitivity_auto_matched     BOOLEAN NOT NULL DEFAULT FALSE,
  is_sanitized_summary         BOOLEAN NOT NULL DEFAULT FALSE,
  title_sanitized              BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key              TEXT NOT NULL,
  edited_at                    TIMESTAMPTZ,
  retracted_at                 TIMESTAMPTZ,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (observed_at <= created_at + interval '5 minutes'),
  CHECK (
    (
      moderation_status <> 'withheld_review'
      AND NOT (moderation_status = 'under_review' AND withhold_reason = 'safety_7_4')
    )
    OR published_at IS NULL
  ),
  CHECK (
    is_sanitized_summary = FALSE
    OR (moderation_status = 'restricted' AND (title IS NULL OR title_sanitized = TRUE))
  ),
  UNIQUE (author_id, idempotency_key)
);

COMMENT ON TABLE public.posts IS
  'Community trail reports with separate observed_at and published_at, instant publishing for ordinary posts, withheld_review/safety_7_4 isolation (G-04), and idempotency_key for offline sync (G-08). Sensitivity classifier rule hits live strictly in post_sensitivity_screenings.';

CREATE INDEX idx_posts_dest_feed
  ON public.posts (destination_id, moderation_status, published_at DESC);
CREATE INDEX idx_posts_author ON public.posts (author_id, created_at DESC);
CREATE INDEX idx_posts_moderation_queue
  ON public.posts (moderation_status, created_at ASC)
  WHERE moderation_status IN ('withheld_review', 'under_review', 'flagged');

CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.post_sensitivity_screenings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id               UUID NOT NULL REFERENCES public.posts(id) ON DELETE RESTRICT,
  screening_phase       TEXT NOT NULL DEFAULT 'submission'
                        CHECK (screening_phase IN ('submission', 'author_edit', 'moderation_rescan')),
  auto_matched          BOOLEAN NOT NULL DEFAULT FALSE,
  sensitivity_rule_hits JSONB NOT NULL DEFAULT '[]'::jsonb,
  classifier_version    TEXT NOT NULL DEFAULT 'v1',
  screened_by           UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.post_sensitivity_screenings IS
  'Append-only Section 7.4 classifier trigger log restricted by RLS strictly to admin and L4 moderators (B-01); never exposed to post authors or L0-L3.';

CREATE INDEX idx_post_sensitivity_screenings_post
  ON public.post_sensitivity_screenings (post_id, created_at DESC);

CREATE TRIGGER trg_post_sensitivity_screenings_append_only
  BEFORE UPDATE OR DELETE ON public.post_sensitivity_screenings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE public.post_revisions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id         UUID NOT NULL REFERENCES public.posts(id) ON DELETE RESTRICT,
  revision_number INT NOT NULL CHECK (revision_number >= 1),
  title           TEXT,
  body            TEXT NOT NULL,
  language        TEXT NOT NULL CHECK (language IN ('en', 'bn')),
  observed_at     TIMESTAMPTZ NOT NULL,
  is_quarantined  BOOLEAN NOT NULL DEFAULT FALSE,
  edited_by       UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  edit_reason     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, revision_number)
);

COMMENT ON TABLE public.post_revisions IS
  'Append-only post edit history. When a sensitive report is sanitized into a safe summary (FR-POST-09), original tactical title and body are quarantined here (is_quarantined = TRUE) and restricted by RLS to L4/admin moderators before clearing/sanitizing posts.title and posts.body.';

CREATE INDEX idx_post_revisions_post ON public.post_revisions (post_id, revision_number DESC);

CREATE TRIGGER trg_post_revisions_append_only
  BEFORE UPDATE OR DELETE ON public.post_revisions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- ============================================================================
-- 5. Public Voting & Privacy-Preserving Integrity (FR-VOT-01 .. FR-VOT-09)
-- ============================================================================

CREATE TABLE public.vote_identities (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_type       TEXT NOT NULL CHECK (identity_type IN ('authenticated_user', 'anonymous_visitor')),
  user_id             UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  anonymous_voting_id TEXT,
  is_blocked          BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason        TEXT,
  first_seen_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (identity_type = 'authenticated_user' AND user_id IS NOT NULL AND anonymous_voting_id IS NULL)
    OR (identity_type = 'anonymous_visitor' AND anonymous_voting_id IS NOT NULL AND user_id IS NULL)
  )
);

COMMENT ON TABLE public.vote_identities IS
  'Separates authenticated voters and L0 anonymous visitors via opaque/HMAC anonymous_voting_id. Never stores raw IP addresses (FR-VOT-02, G-06).';

CREATE UNIQUE INDEX uq_vote_identities_user
  ON public.vote_identities (user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX uq_vote_identities_anon
  ON public.vote_identities (anonymous_voting_id)
  WHERE anonymous_voting_id IS NOT NULL;

CREATE TABLE public.votes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_identity_id    UUID NOT NULL REFERENCES public.vote_identities(id) ON DELETE RESTRICT,
  post_id             UUID NOT NULL REFERENCES public.posts(id) ON DELETE RESTRICT,
  user_id             UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  anonymous_voting_id TEXT,
  vote_category       TEXT NOT NULL
                      CHECK (vote_category IN ('useful', 'not_useful', 'corroborate', 'outdated')),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  idempotency_key     TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  retracted_at        TIMESTAMPTZ,
  CHECK (
    (user_id IS NOT NULL AND anonymous_voting_id IS NULL)
    OR (user_id IS NULL AND anonymous_voting_id IS NOT NULL)
  ),
  UNIQUE (vote_identity_id, idempotency_key)
);

COMMENT ON TABLE public.votes IS
  'One active vote per voter identity per post via partial unique indexes. Never stores IP addresses and never mutates access_notices (G-01, G-06).';

CREATE UNIQUE INDEX uq_votes_active_user_post
  ON public.votes (post_id, user_id)
  WHERE is_active = TRUE AND user_id IS NOT NULL;

CREATE UNIQUE INDEX uq_votes_active_anon_post
  ON public.votes (post_id, anonymous_voting_id)
  WHERE is_active = TRUE AND anonymous_voting_id IS NOT NULL;

CREATE INDEX idx_votes_post_summary
  ON public.votes (post_id, vote_category)
  WHERE is_active = TRUE;

CREATE TRIGGER trg_votes_updated_at
  BEFORE UPDATE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.vote_anomaly_events (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id               UUID REFERENCES public.posts(id) ON DELETE RESTRICT,
  vote_identity_id      UUID REFERENCES public.vote_identities(id) ON DELETE RESTRICT,
  signal_type           TEXT NOT NULL CHECK (
    signal_type IN (
      'velocity_limit_exceeded',
      'burst_spike_detected',
      'duplicate_replay_storm',
      'blocked_identity_attempt'
    )
  ),
  ephemeral_signal_hash TEXT,
  event_metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.vote_anomaly_events IS
  'Append-only privacy-preserving rate-limit and burst anomaly telemetry for moderation review (FR-VOT-05, FR-VOT-08).';

CREATE INDEX idx_vote_anomaly_post_time ON public.vote_anomaly_events (post_id, created_at DESC);

CREATE TRIGGER trg_vote_anomaly_events_append_only
  BEFORE UPDATE OR DELETE ON public.vote_anomaly_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- ============================================================================
-- 6. Official Access Notices & L4 Verification Queue (FR-ACC-01 .. FR-ACC-10)
-- ============================================================================

CREATE TABLE public.notice_sources (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type       TEXT NOT NULL CHECK (
    source_type IN (
      'district_administration',
      'upazila_administration',
      'forest_department',
      'local_council',
      'official_gazette',
      'authorised_field_verifier',
      'other_administrative'
    )
  ),
  name_en           TEXT NOT NULL CHECK (char_length(trim(name_en)) > 0),
  name_bn           TEXT NOT NULL CHECK (char_length(trim(name_bn)) > 0),
  authority_scope   TEXT,
  reference_url     TEXT,
  contact_office_en TEXT,
  contact_office_bn TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.notice_sources IS
  'Non-tactical administrative source registry for official access notices (FR-ACC-03, FR-ACC-09).';

CREATE TRIGGER trg_notice_sources_updated_at
  BEFORE UPDATE ON public.notice_sources
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.access_notices (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type            TEXT NOT NULL
                         CHECK (target_type IN ('destination', 'route', 'administrative_area')),
  destination_id         UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  route_id               UUID REFERENCES public.routes(id) ON DELETE RESTRICT,
  administrative_area_id UUID REFERENCES public.administrative_areas(id) ON DELETE RESTRICT,
  restriction_type       TEXT NOT NULL CHECK (
    restriction_type IN (
      'open',
      'restricted',
      'permit_required',
      'closed',
      'seasonal_closure',
      'unverified'
    )
  ),
  verification_status    TEXT NOT NULL CHECK (
    verification_status IN (
      'officially_verified',
      'locally_confirmed',
      'recent_visitor_report',
      'community_corroborated',
      'unverified',
      'outdated',
      'disputed'
    )
  ),
  notice_source_id       UUID REFERENCES public.notice_sources(id) ON DELETE RESTRICT,
  source_type            TEXT NOT NULL CHECK (
    source_type IN (
      'district_administration',
      'upazila_administration',
      'forest_department',
      'local_council',
      'official_gazette',
      'authorised_field_verifier',
      'other_administrative'
    )
  ),
  source_reference       TEXT NOT NULL CHECK (char_length(trim(source_reference)) > 0),
  summary_en             TEXT NOT NULL CHECK (char_length(trim(summary_en)) > 0),
  summary_bn             TEXT NOT NULL CHECK (char_length(trim(summary_bn)) > 0),
  permit_guidance_en     TEXT,
  permit_guidance_bn     TEXT,
  effective_at           TIMESTAMPTZ NOT NULL,
  review_at              TIMESTAMPTZ,
  expires_at             TIMESTAMPTZ,
  verified_at            TIMESTAMPTZ NOT NULL,
  verified_by            UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  verifier_tier_snapshot TEXT NOT NULL CHECK (verifier_tier_snapshot = 'L4'),
  supersedes_notice_id   UUID REFERENCES public.access_notices(id) ON DELETE RESTRICT,
  change_reason          TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (target_type = 'destination' AND destination_id IS NOT NULL AND route_id IS NULL AND administrative_area_id IS NULL)
    OR (target_type = 'route' AND route_id IS NOT NULL AND destination_id IS NULL AND administrative_area_id IS NULL)
    OR (target_type = 'administrative_area' AND administrative_area_id IS NOT NULL AND destination_id IS NULL AND route_id IS NULL)
  ),
  CHECK (expires_at IS NULL OR expires_at >= effective_at),
  CHECK (supersedes_notice_id IS DISTINCT FROM id)
);

COMMENT ON TABLE public.access_notices IS
  'Strictly append-only official access notices scoped to destination, route, or administrative_area. Only L4 verifiers may insert (G-01, FR-ACC-02, FR-ACC-08). Active notice is derived by linear supersedes_notice_id chain.';

CREATE UNIQUE INDEX uq_access_notices_supersedes
  ON public.access_notices (supersedes_notice_id)
  WHERE supersedes_notice_id IS NOT NULL;

CREATE INDEX idx_access_notices_dest_time
  ON public.access_notices (destination_id, effective_at DESC)
  WHERE destination_id IS NOT NULL;
CREATE INDEX idx_access_notices_route_time
  ON public.access_notices (route_id, effective_at DESC)
  WHERE route_id IS NOT NULL;
CREATE INDEX idx_access_notices_area_time
  ON public.access_notices (administrative_area_id, effective_at DESC)
  WHERE administrative_area_id IS NOT NULL;

CREATE TRIGGER trg_access_notices_append_only
  BEFORE UPDATE OR DELETE ON public.access_notices
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE public.access_notice_alerts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_notice_id       UUID REFERENCES public.access_notices(id) ON DELETE RESTRICT,
  target_type            TEXT NOT NULL
                         CHECK (target_type IN ('destination', 'route', 'administrative_area')),
  destination_id         UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  route_id               UUID REFERENCES public.routes(id) ON DELETE RESTRICT,
  administrative_area_id UUID REFERENCES public.administrative_areas(id) ON DELETE RESTRICT,
  reported_by            UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  alert_type             TEXT NOT NULL CHECK (
    alert_type IN ('outdated', 'status_changed', 'permit_rule_changed', 'reopened', 'closed')
  ),
  reason                 TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  source_clue            TEXT,
  status                 TEXT NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'in_review', 'resolved_updated', 'dismissed')),
  reviewed_by            UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  resolution_note        TEXT,
  resulting_notice_id    UUID REFERENCES public.access_notices(id) ON DELETE RESTRICT,
  idempotency_key        TEXT NOT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at            TIMESTAMPTZ,
  CHECK (
    (target_type = 'destination' AND destination_id IS NOT NULL AND route_id IS NULL AND administrative_area_id IS NULL)
    OR (target_type = 'route' AND route_id IS NOT NULL AND destination_id IS NULL AND administrative_area_id IS NULL)
    OR (target_type = 'administrative_area' AND administrative_area_id IS NOT NULL AND destination_id IS NULL AND route_id IS NULL)
  ),
  UNIQUE (reported_by, idempotency_key)
);

COMMENT ON TABLE public.access_notice_alerts IS
  'Community L1+ escalation queue (notice_verification_queue) for L4 review; never modifies access_notices automatically (FR-ACC-06, G-01).';

CREATE INDEX idx_access_notice_alerts_status
  ON public.access_notice_alerts (status, created_at ASC);

-- ============================================================================
-- 7. Accommodation & Dual-Source Append-Only Availability (FR-AVL-01 .. FR-AVL-09)
-- ============================================================================

CREATE TABLE public.availability_listings (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id      UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  slug                TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL CHECK (char_length(trim(name_en)) > 0),
  name_bn             TEXT NOT NULL CHECK (char_length(trim(name_bn)) > 0),
  listing_type        TEXT NOT NULL CHECK (
    listing_type IN ('para_homestay', 'community_lodge', 'eco_cottage', 'camp_shelter', 'other')
  ),
  location            geography(Point, 4326),
  max_capacity        INT CHECK (max_capacity IS NULL OR max_capacity > 0),
  facilities          JSONB NOT NULL DEFAULT '{}'::jsonb,
  contact_guidance_en TEXT,
  contact_guidance_bn TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_by          UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    location IS NULL
    OR (
      ST_X(location::geometry) BETWEEN 91.95 AND 92.85
      AND ST_Y(location::geometry) BETWEEN 20.90 AND 22.55
    )
  )
);

COMMENT ON TABLE public.availability_listings IS
  'Para homestays and community accommodations linked to canonical destinations. Excludes booking/payment fields (FR-AVL-01, G-10).';

CREATE INDEX idx_availability_listings_dest ON public.availability_listings (destination_id, is_active);
CREATE INDEX idx_availability_listings_loc_gist ON public.availability_listings USING GIST (location);

CREATE TRIGGER trg_availability_listings_updated_at
  BEFORE UPDATE ON public.availability_listings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.provider_listing_assignments (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id             UUID NOT NULL REFERENCES public.availability_listings(id) ON DELETE RESTRICT,
  provider_user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  verification_record_id UUID NOT NULL REFERENCES public.verification_records(id) ON DELETE RESTRICT,
  assigned_by            UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  assigned_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at             TIMESTAMPTZ
);

COMMENT ON TABLE public.provider_listing_assignments IS
  'Links L3-verified providers to specific accommodation listings they are authorized to update (FR-AVL-07).';

CREATE UNIQUE INDEX uq_provider_listing_active
  ON public.provider_listing_assignments (listing_id, provider_user_id)
  WHERE status = 'active';

CREATE TABLE public.availability_updates (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id             UUID NOT NULL REFERENCES public.availability_listings(id) ON DELETE RESTRICT,
  source_type            TEXT NOT NULL CHECK (source_type IN ('provider', 'visitor')),
  submitted_by           UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  submitter_tier_snapshot TEXT NOT NULL CHECK (submitter_tier_snapshot IN ('L1', 'L2', 'L3', 'L4')),
  provider_assignment_id UUID REFERENCES public.provider_listing_assignments(id) ON DELETE RESTRICT,
  availability_status    TEXT NOT NULL
                         CHECK (availability_status IN ('available', 'limited', 'full', 'closed', 'unknown')),
  capacity               INT CHECK (capacity IS NULL OR capacity >= 0),
  food_available         BOOLEAN,
  water_available        BOOLEAN,
  note_en                TEXT,
  note_bn                TEXT,
  note_language          TEXT CHECK (note_language IS NULL OR note_language IN ('en', 'bn')),
  observed_at            TIMESTAMPTZ NOT NULL,
  submitted_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  idempotency_key        TEXT,
  CHECK (observed_at <= submitted_at + interval '5 minutes'),
  CHECK (
    (source_type = 'provider' AND submitter_tier_snapshot IN ('L3', 'L4') AND provider_assignment_id IS NOT NULL)
    OR (source_type = 'visitor' AND provider_assignment_id IS NULL)
  )
);

COMMENT ON TABLE public.availability_updates IS
  'Strictly append-only dual-source availability ledger (availability_logs). Never overwrites prior updates; separates provider (L3+) and visitor (L1+) records (G-05, FR-AVL-02..05).';

CREATE UNIQUE INDEX uq_availability_updates_idempotency
  ON public.availability_updates (submitted_by, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX idx_availability_updates_latest
  ON public.availability_updates (listing_id, source_type, observed_at DESC, submitted_at DESC);

CREATE TRIGGER trg_availability_updates_append_only
  BEFORE UPDATE OR DELETE ON public.availability_updates
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- ============================================================================
-- 8. Media, Moderation Actions & Immutable Audit Logs
-- ============================================================================

CREATE TABLE public.media (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id                 UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  target_type                 TEXT NOT NULL CHECK (
    target_type IN ('post', 'destination', 'route', 'availability_listing')
  ),
  post_id                     UUID REFERENCES public.posts(id) ON DELETE RESTRICT,
  destination_id              UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
  route_id                    UUID REFERENCES public.routes(id) ON DELETE RESTRICT,
  availability_listing_id     UUID REFERENCES public.availability_listings(id) ON DELETE RESTRICT,
  storage_bucket              TEXT NOT NULL DEFAULT 'private-quarantine'
                              CHECK (storage_bucket IN ('public-media', 'private-quarantine')),
  storage_path                TEXT NOT NULL,
  mime_type                   TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes             BIGINT NOT NULL CHECK (file_size_bytes > 0),
  width_px                    INT CHECK (width_px IS NULL OR width_px > 0),
  height_px                   INT CHECK (height_px IS NULL OR height_px > 0),
  sha256_checksum             TEXT NOT NULL,
  exif_stripped_at            TIMESTAMPTZ,
  exif_gps_verified_absent    BOOLEAN NOT NULL DEFAULT FALSE,
  cleared_for_restricted_post BOOLEAN NOT NULL DEFAULT FALSE,
  caption_en                  TEXT,
  caption_bn                  TEXT,
  alt_text_en                 TEXT,
  alt_text_bn                 TEXT,
  moderation_status           TEXT NOT NULL DEFAULT 'pending_processing' CHECK (
    moderation_status IN (
      'pending_processing',
      'published',
      'withheld_review',
      'quarantined',
      'hidden',
      'removed'
    )
  ),
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (storage_bucket, storage_path),
  CHECK (
    (target_type = 'post' AND post_id IS NOT NULL AND destination_id IS NULL AND route_id IS NULL AND availability_listing_id IS NULL)
    OR (target_type = 'destination' AND destination_id IS NOT NULL AND post_id IS NULL AND route_id IS NULL AND availability_listing_id IS NULL)
    OR (target_type = 'route' AND route_id IS NOT NULL AND post_id IS NULL AND destination_id IS NULL AND availability_listing_id IS NULL)
    OR (target_type = 'availability_listing' AND availability_listing_id IS NOT NULL AND post_id IS NULL AND destination_id IS NULL AND route_id IS NULL)
  ),
  -- G-09 / FR-POST-04 / B-03: Never publish media or place in public-media until EXIF GPS stripping is verified;
  -- pending_processing, withheld_review, quarantined, hidden, and removed media MUST remain in private-quarantine.
  CHECK (
    (
      moderation_status = 'published'
      AND exif_stripped_at IS NOT NULL
      AND exif_gps_verified_absent = TRUE
    )
    OR storage_bucket = 'private-quarantine'
  )
);

COMMENT ON TABLE public.media IS
  'Uploaded images with mandatory EXIF GPS stripping and bucket segregation (public-media vs private-quarantine) (FR-POST-04, G-09, B-03). Excludes verification_evidence in MVP per no-government-ID policy.';

CREATE INDEX idx_media_post ON public.media (post_id, moderation_status) WHERE post_id IS NOT NULL;
CREATE INDEX idx_media_dest ON public.media (destination_id, moderation_status) WHERE destination_id IS NOT NULL;

CREATE TRIGGER trg_media_updated_at
  BEFORE UPDATE ON public.media
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.moderation_actions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type         TEXT NOT NULL CHECK (
    target_type IN (
      'post',
      'media',
      'destination_suggestion',
      'route',
      'vote_anomaly',
      'access_notice_alert'
    )
  ),
  target_id           UUID NOT NULL,
  action_type         TEXT NOT NULL CHECK (
    action_type IN (
      'flag_submitted',
      'auto_withheld_sensitive',
      'approve_publish',
      'mark_under_review',
      'mark_disputed',
      'restrict',
      'hide',
      'redact_and_publish_summary',
      'restore',
      'remove',
      'archive',
      'dismiss_flag'
    )
  ),
  previous_status     TEXT,
  new_status          TEXT,
  actor_id            UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_role_snapshot TEXT,
  actor_tier_snapshot TEXT,
  reason              TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  metadata            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.moderation_actions IS
  'Append-only moderation action ledger for flags, automated sensitive withholding, redactions, and state transitions (FR-POST-06..09).';

CREATE INDEX idx_moderation_actions_target ON public.moderation_actions (target_type, target_id, created_at DESC);

CREATE TRIGGER trg_moderation_actions_append_only
  BEFORE UPDATE OR DELETE ON public.moderation_actions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE public.audit_logs (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_category         TEXT NOT NULL CHECK (
    event_category IN (
      'role_change',
      'verification_tier_change',
      'provider_assignment',
      'access_notice_change',
      'geo_canonical_merge',
      'route_approval',
      'moderation_override',
      'security_anomaly'
    )
  ),
  actor_id               UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  target_user_id         UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  entity_table           TEXT NOT NULL,
  entity_id              UUID NOT NULL,
  action                 TEXT NOT NULL,
  previous_value         JSONB,
  new_value              JSONB,
  reason                 TEXT,
  request_correlation_id TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.audit_logs IS
  'Immutable platform audit trail covering all role/verification changes (FR-VER-09), access notice updates, geo merges, and security events (NFR-06, NFR-09).';

CREATE INDEX idx_audit_logs_category_time ON public.audit_logs (event_category, created_at DESC);
CREATE INDEX idx_audit_logs_target_user ON public.audit_logs (target_user_id, created_at DESC)
  WHERE target_user_id IS NOT NULL;
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_table, entity_id, created_at DESC);

CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- ============================================================================
-- 8b. Offline Sync Idempotency Store (FR-OFF-07, T-108 §4.4)
-- ============================================================================

CREATE TABLE public.idempotency_records (
  actor_scope     TEXT NOT NULL CHECK (char_length(trim(actor_scope)) > 0),
  idempotency_key TEXT NOT NULL CHECK (char_length(trim(idempotency_key)) > 0),
  endpoint        TEXT NOT NULL CHECK (char_length(trim(endpoint)) > 0),
  request_sha256  TEXT NOT NULL CHECK (request_sha256 ~ '^[0-9a-f]{64}$'),
  http_status     SMALLINT NOT NULL CHECK (http_status BETWEEN 100 AND 599),
  response_body   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  PRIMARY KEY (actor_scope, idempotency_key),
  CHECK (expires_at > created_at)
);

COMMENT ON TABLE public.idempotency_records IS
  'Server-side replay cache for offline sync and mutation endpoints (T-108 §4.4, G-08). Stores sanitized responses only (withheld_review replays never cache raw sensitive text or rule hits).';

CREATE INDEX idx_idempotency_records_expires ON public.idempotency_records (expires_at);

-- ============================================================================
-- 9. Canonical Read Views (Security Invoker & Non-Conflation Helpers)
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

-- ============================================================================
-- 10. Explicit MVP Exclusions (Do NOT Implement in Release 1)
-- ============================================================================
-- Deferred to Release 2+ (FR-VER-03, G-10):
--   - `expeditions`, `expedition_participants`, `expedition_itineraries`
--   - Live GPS tracking / user track recording tables
--   - Booking, checkout, payment, or escrow tables
--   - Push notification subscription or live chat tables
-- ============================================================================
