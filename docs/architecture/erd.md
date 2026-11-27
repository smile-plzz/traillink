# TrailLink Release 1 MVP — Entity-Relationship Diagram & Data Model (T-102)

- **Owner:** `A3 (Data & Geo)`
- **Task:** `T-102` (Wave 1 Contract Baseline — Gate G1 Review)
- **Logical DDL:** [schema-logical.sql](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/db/schema-logical.sql)
- **Inputs:** [fr-register.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/prd/fr-register.md), [mvp-guardrails-checklist.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/prd/mvp-guardrails-checklist.md)

---

## 1. Architecture & Guardrail Summary

This data model enforces every PRD v0.2 Release 1 MVP requirement and safety/trust invariant in PostgreSQL 15/16 + PostGIS 3.x (SRID 4326 `geography`):

1. **Official vs. Community Separation (`G-01`, `FR-ACC-02`, `FR-ACC-05`):**
   `access_notices`, `posts`, `votes`, `destinations`, `routes`, and `availability_updates` live in strictly separate tables. `destinations` and `routes` carry **zero** columns implying current legal openness (`G-03`), and `access_notices` accepts inserts only from `L4` authorised notice verifiers (`verifier_tier_snapshot = 'L4'`, enforced at API + RLS + CHECK constraint).
2. **Independent Role & Verification Tier (`FR-VER-01`–`FR-VER-09`):**
   `user_roles` (`trekker`, `organiser`, `provider`, `admin`; `'public'` rows disallowed) and `verification_records` (`L0`–`L4`, with `enforce_l4_admin_appointment()` trigger ensuring only active `admin` accounts approve/appoint `L4`) are independent tables. All role/tier mutations record immutable events in `audit_logs`. In Release 1 MVP, `organiser` has `trekker`-equivalent permissions only.
3. **Seeded Canonical Geography & Transliteration (`G-07`, `FR-GEO-01`–`12`, `FR-LANG-05`):**
   Canonical `destinations` use immutable UUID primary keys, many-to-many links to `administrative_areas` (supporting trails spanning multiple upazilas), separate bilingual/transliteration entries in `destination_names` (indexed with `pg_trgm`), and a quarantined `destination_suggestions` queue that merges atomically into `destination_revisions`.
4. **Instant Publishing vs. Sensitive Withholding (`G-04`, `FR-POST-03`, `FR-POST-07`–`09`):**
   Ordinary posts enter `published` immediately with separate `observed_at` and `published_at`. Sensitive/tactical reports (`withheld_review`, or `under_review` with `withhold_reason = 'safety_7_4'`) enforce `published_at IS NULL`, store classifier rule hits strictly in `post_sensitivity_screenings` (admin/L4-only), and when redacted (`restricted`, `is_sanitized_summary = TRUE`), quarantine original `title` and `body` in `post_revisions` (`is_quarantined = TRUE`) while clearing/sanitizing `posts.title` and `posts.body` (`title_sanitized` guard).
5. **Privacy-Preserving Anonymous Voting (`G-06`, `FR-VOT-01`–`09`):**
   `vote_identities` and `votes` support nullable `user_id` or opaque/HMAC `anonymous_voting_id` with partial unique indexes enforcing one active vote per identity per post and **zero** raw IP columns.
6. **Dual-Source Append-Only Availability (`G-05`, `FR-AVL-01`–`09`):**
   `availability_updates` (also exposed via `availability_logs` view) is strictly append-only (`BEFORE UPDATE OR DELETE` trigger) and separates `provider` updates (requiring `L3+` and active `provider_listing_assignments`) from `visitor` observations (`L1+`).
7. **Offline Idempotency, Security-Invoker Views & Media Bucket Segregation (`G-08`, `G-09`, `FR-OFF-07`, `FR-POST-04`):**
   Offline-creatable entities enforce per-table unique keys alongside a dedicated `idempotency_records` table (`(actor_scope, idempotency_key)` PK with `request_sha256`, `endpoint`, `http_status`, `response_body`, `expires_at`). All read views specify `WITH (security_invoker = true)`. `media` enforces bucket segregation (`public-media` vs `private-quarantine`), excludes `verification_evidence` in MVP (no-government-ID rule), and `v_public_media` hides attachments on non-`published` posts unless explicitly cleared.

---

## 2. Mermaid Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ user_roles : "holds"
    users ||--o{ verification_records : "requests_or_holds"
    users ||--o{ audit_logs : "acts_or_targeted"

    administrative_areas ||--o{ administrative_areas : "parent_area"
    administrative_areas ||--o{ destination_administrative_areas : "contains"
    destinations ||--o{ destination_administrative_areas : "spans"
    destinations ||--o{ destinations : "parent_destination"
    destinations ||--o{ destination_names : "named_in_bn_en_aliases"
    destinations ||--o{ destination_revisions : "versioned_by"
    destinations ||--o{ destination_suggestions : "targeted_by"
    destination_suggestions ||--o| destination_revisions : "merges_into"

    destinations ||--o{ routes : "governs"
    routes ||--o{ route_versions : "versioned_by"
    route_versions ||--o{ route_stops : "has_ordered_stops"
    destinations ||--o{ route_stops : "referenced_at"

    destinations ||--o{ posts : "discussed_in"
    routes ||--o{ posts : "referenced_in"
    users ||--o{ posts : "authors"
    posts ||--o{ post_revisions : "edited_or_quarantined_in"
    posts ||--o{ post_sensitivity_screenings : "screened_in"

    users ||--o| vote_identities : "maps_to"
    vote_identities ||--o{ votes : "casts"
    posts ||--o{ votes : "receives"
    posts ||--o{ vote_anomaly_events : "triggers_telemetry"
    vote_identities ||--o{ vote_anomaly_events : "flagged_in"

    notice_sources ||--o{ access_notices : "cited_by"
    destinations ||--o{ access_notices : "governed_by"
    routes ||--o{ access_notices : "governed_by"
    administrative_areas ||--o{ access_notices : "governed_by"
    access_notices ||--o| access_notices : "supersedes"
    access_notices ||--o{ access_notice_alerts : "flagged_by"
    users ||--o{ access_notices : "L4_verifies"

    destinations ||--o{ availability_listings : "hosts"
    availability_listings ||--o{ provider_listing_assignments : "assigned_to_L3"
    users ||--o{ provider_listing_assignments : "verified_provider"
    availability_listings ||--o{ availability_updates : "logged_in"
    provider_listing_assignments ||--o{ availability_updates : "authorises_provider"
    users ||--o{ availability_updates : "submits"

    posts ||--o{ media : "attaches"
    destinations ||--o{ media : "showcases"
    routes ||--o{ media : "illustrates"
    availability_listings ||--o{ media : "depicts"

    users ||--o{ moderation_actions : "performs"
```

---

## 3. Core Entity & Relationship Dictionary

### 3.1 Identity, Roles & Verification (`FR-VER-01`..`09`)

| Table                  | Purpose                                                                             | Key Constraints & Indexes                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                | Canonical user identity (`auth_subject` links to Supabase Auth).                    | `preferred_locale IN ('en', 'bn')`, `account_status IN ('active', 'pending_verification', 'suspended', 'revoked', 'deactivated')`.        |
| `user_roles`           | Independent account role assignments (`trekker`, `organiser`, `provider`, `admin`). | Disallows `'public'` rows; partial unique active role `(user_id, role) WHERE revoked_at IS NULL`; `organiser` scoped to `trekker` in MVP. |
| `verification_records` | Tiered `L0`–`L4` requests, approvals, and revocations.                              | Partial unique active record per user; `enforce_l4_admin_appointment()` trigger enforces active `admin` reviewer for `L4`.                |
| `audit_logs`           | Strictly append-only security, role, tier, notice, and geo-merge audit ledger.      | `BEFORE UPDATE OR DELETE` trigger blocks mutations (`v_verification_audit_logs` view supports `FR-VER-09`).                               |

### 3.2 Geography, Names, Suggestions & Routes (`FR-GEO-01`..`12`, `FR-ROUTE-01`..`10`)

| Table                              | Purpose                                                                                                 | Key Constraints & Indexes                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `administrative_areas`             | Division → District → Upazila → Union → Locality hierarchy with PostGIS geometries.                     | Self-FK `parent_area_id`, GiST indexes on `centroid` and `boundary`, trigram GIN on `name_en` / `name_bn`.                                                       |
| `destinations`                     | Admin-seeded canonical Bandarban places/paras with immutable UUID PKs.                                  | `centroid geography(Point, 4326)` with Bandarban corridor bounds CHECK, `bounding_area geography(MultiPolygon, 4326)`, GiST indexes. Zero access-status columns. |
| `destination_names`                | Separate table for `en`, `bn`, `transliteration`, `phonetic_alias`, `local_indigenous`, `historical`.   | Partial unique primary canonical `(destination_id, language_code)`, trigram GIN indexes on `normalized_text` and `name_text`.                                    |
| `destination_administrative_areas` | M2M bridge between `destinations` and `administrative_areas` (multi-upazila trails).                    | Composite PK `(destination_id, administrative_area_id)`; partial unique `is_primary = TRUE` per destination.                                                     |
| `destination_suggestions`          | Community geo-edit queue (`L1+`), including `idempotency_key` for offline drafts.                       | Separate from `destinations`; Bandarban bounds CHECK on `proposed_centroid`; unique `(submitted_by, idempotency_key)`.                                           |
| `destination_revisions`            | Append-only canonical geo revision history (`admin_seed`, `admin_edit`, `suggestion_merge`).            | Unique `(destination_id, revision_number)`; append-only trigger.                                                                                                 |
| `routes`                           | Route metadata linked to `primary_destination_id` with `is_public` & `review_status`.                   | Deliberately omits any legal-openness column (`G-03`).                                                                                                           |
| `route_versions`                   | Append-only route geometries (`geography(LineString, 4326)`) per edit.                                  | `ST_IsValid`, vertex cap `2..10000`, Bandarban corridor bounds CHECK, GiST spatial index, append-only trigger.                                                   |
| `route_stops`                      | Ordered non-tactical waypoints (`trailhead`, `water_source`, `para_stop`, etc.) per `route_version_id`. | `location geography(Point, 4326)` with bounds CHECK, unique `(route_version_id, stop_order)`.                                                                    |

### 3.3 Community Posts, Voting & Moderation (`FR-POST-01`..`12`, `FR-VOT-01`..`09`)

| Table                         | Purpose                                                                                                                   | Key Constraints & Indexes                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `posts`                       | Community reports with distinct `observed_at` and `published_at`, `language`, `moderation_status`, `verification_status`. | `withheld_review` and `under_review` (`safety_7_4`) force `published_at IS NULL`; `is_sanitized_summary` requires `title IS NULL OR title_sanitized = TRUE`; unique `(author_id, idempotency_key)`. |
| `post_sensitivity_screenings` | Admin/L4-only Section 7.4 classifier trigger log (`sensitivity_rule_hits`, `auto_matched`, `classifier_version`).         | Append-only trigger; isolated from `posts` so author `SELECT` cannot probe rules (`B-01`).                                                                                                          |
| `post_revisions`              | Append-only edit history and `is_quarantined` vault for raw sensitive `title` + `body` (`FR-POST-09`).                    | Unique `(post_id, revision_number)`; append-only trigger; quarantined rows locked to L4/admin RLS.                                                                                                  |
| `vote_identities`             | Maps `authenticated_user` (`user_id`) or `anonymous_visitor` (`anonymous_voting_id`).                                     | Strict XOR CHECK; zero raw IP columns.                                                                                                                                                              |
| `votes`                       | Active/retracted votes (`useful`, `not_useful`, `corroborate`, `outdated`).                                               | Partial unique indexes per `(post_id, user_id)` and `(post_id, anonymous_voting_id)` where `is_active = TRUE`; unique `(vote_identity_id, idempotency_key)`.                                        |
| `vote_anomaly_events`         | Append-only burst/rate-limit telemetry (`FR-VOT-05`, `FR-VOT-08`).                                                        | Uses `ephemeral_signal_hash` only; zero raw IP columns.                                                                                                                                             |
| `media`                       | Uploaded photos linked via polymorphic XOR target (`post`, `destination`, `route`, `availability_listing`).               | Bucket segregation (`public-media` vs `private-quarantine`) enforced with EXIF GPS verification CHECK; `v_public_media` excludes non-`published` posts unless `cleared_for_restricted_post = TRUE`. |
| `moderation_actions`          | Append-only record of flags, automated sensitive withholding, redactions, and status transitions.                         | Append-only trigger (`BEFORE UPDATE OR DELETE`).                                                                                                                                                    |
| `idempotency_records`         | Server-side offline sync replay store (`T-108` §4.4).                                                                     | Composite PK `(actor_scope, idempotency_key)`, `request_sha256`, `endpoint`, `http_status`, `response_body`, `expires_at` (30-day default TTL).                                                     |

### 3.4 Official Access Notices & Dual-Source Availability (`FR-ACC-01`..`10`, `FR-AVL-01`..`09`)

| Table                          | Purpose                                                                                        | Key Constraints & Indexes                                                                                                                                                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notice_sources`               | Registry of non-tactical administrative notice sources.                                        | `source_type` restricted to administrative/verified source classes.                                                                                                                                                                             |
| `access_notices`               | Strictly append-only official access notices for a destination, route, or administrative area. | Polymorphic XOR target; `verifier_tier_snapshot = 'L4'`; 7-value `VerificationLabel`; unique `supersedes_notice_id`; `v_current_access_notices` / `v_access_notice_history` derive `moderation_status` (`published`/`archived`) & `is_expired`. |
| `access_notice_alerts`         | `L1+` community escalation queue (`notice_verification_queue`) for L4 verification.            | Unique `(reported_by, idempotency_key)`; never mutates `access_notices` directly.                                                                                                                                                               |
| `availability_listings`        | Para accommodations/homestays linked to canonical `destinations`.                              | Excludes booking/payment fields (`G-10`).                                                                                                                                                                                                       |
| `provider_listing_assignments` | Verified `L3` provider-to-listing ownership mapping (`FR-AVL-07`).                             | Partial unique active assignment `(listing_id, provider_user_id) WHERE status = 'active'`.                                                                                                                                                      |
| `availability_updates`         | Strictly append-only dual-source availability ledger (`availability_logs` view alias).         | `provider` requires `submitter_tier_snapshot IN ('L3', 'L4')` + `provider_assignment_id`; `v_latest_dual_availability` separates `provider` and `visitor` panels.                                                                               |

---

## 4. Explicit MVP Exclusions & Future Extension Points (`G-10`)

The following Release 2+ concepts are **intentionally absent** from [schema-logical.sql](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/db/schema-logical.sql) and must not be added during Release 1:

- **Expeditions (`v0.1 FR-09`):** `expeditions`, `expedition_members`, `expedition_itineraries`, and expedition chat tables are deferred to Release 2. The `organiser` role exists in `user_roles` (`FR-VER-03`) for forward compatibility only.
- **Live GPS Tracking:** No user location breadcrumb or turn-by-turn tracking tables (`FR-ROUTE-02`).
- **Payments & Bookings:** No reservation, pricing, invoice, or payment tables (`FR-AVL-01`).
- **Security/Military Activity Tracking:** Prohibited across `destinations`, `route_stops`, `posts`, and `access_notices` (`FR-POST-10`, `G-04`).
