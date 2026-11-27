# TrailLink Wave 1 Cross-Contract Security & Privacy Review (`A17`)

- **Reviewer:** `A17 (Security & Privacy)`
- **Date:** `2026-11-27`
- **Target Gate:** `Gate G1 (Wave 1 Contract Freeze)`
- **Baseline Threat Model:** [threat-model.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/security/threat-model.md) (`SEC-TM-001` / `T-107`)
- **Reviewed Contracts:**
  1. [permission-matrix.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/auth/permission-matrix.md) (`T-104` — `A5`)
  2. [voting-integrity-design.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/voting/voting-integrity-design.md) (`T-109` — `A10`)
  3. [schema-logical.sql](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/db/schema-logical.sql) (`T-102` — `A3`)
  4. [offline-sync-contract.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/offline/offline-sync-contract.md) (`T-108` — `A13`)

---

## Executive Summary

| Contract                     | Task    | Owner | Verdict                                         | Summary                                                                                                                                                                                                                                                                     |
| :--------------------------- | :------ | :---- | :---------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permission-matrix.md`       | `T-104` | `A5`  | **PASS**                                        | Satisfies role/tier separation, `admin != L4`, no govt ID by default, `under_review` (`withheld_review`) isolation, and all 10 checklist items in §7. Needs table-name alignment with `T-102` before `T-203`/`T-204`.                                                       |
| `voting-integrity-design.md` | `T-109` | `A10` | **PASS**                                        | Satisfies zero IP-as-identity, zero raw IP persistence in DB/logs, rotating 1h HMAC salt for coarse `/24`/`/48` burst signals, `L0` notice isolation, and moderation freeze (`FR-VOT-09`). Minor token-rejection & env-var naming hardening noted.                          |
| `schema-logical.sql`         | `T-102` | `A3`  | **CONDITIONAL / BLOCKERS FOR WAVE 2 (`T-203`)** | Core guardrails and append-only triggers are strong, and `votes` tables contain zero raw IP columns. However, **3 high-priority security blockers** and **2 schema gaps** (detailed in §3) must be resolved in `T-102`/`T-203` prior to RLS freeze and implementation.      |
| `offline-sync-contract.md`   | `T-108` | `A13` | **PASS WITH HARDENING**                         | Strong offline honesty (`last_synced_at`, `"Not Live"`), `withheld_review` replay screening & purge, `idempotency_key` + `request_sha256`, and tile allowlist (`NFR-11`). Two Wave 2/4 hardening controls required for shared-device drafts and two-phase media quarantine. |

---

## 1. Review of `apps/web/auth/permission-matrix.md` (`T-104`) — **PASS**

### Verified Security & Privacy Invariants

1. **Strict `role` vs `verification_tier` Separation (`FR-VER-01`, `FR-VER-03`, `G-10`):**
   - `role` (`public`, `trekker`, `organiser`, `provider`, `admin`) and `verification_tier` (`L0`–`L4`) plus `account_status` are independent axes (§1.1–§1.3).
   - `organiser` is explicitly scoped identically to `trekker` at every tier; expedition, live GPS, and payment capabilities are marked `EXCLUDED` (§2.7).
2. **`admin != L4` Official Notice Isolation (`FR-ACC-02`, `FR-VER-07`, `G-01`):**
   - §1.3 #3, §2.6, §6.1, and §6.2 (`requireL4NoticeVerifier`) strictly prohibit non-`L4` `admin` accounts from publishing or superseding `access_notices`, and block self-service `L4` / `admin` escalation (`HTTP 403`).
   - Live DB lookup helpers (`auth_current_role()`, `auth_current_tier()`, `auth_is_active()`, `auth_is_l4_verifier()`) prevent stale-JWT exploitation after `L4` revocation, `L3` unlinking, or `suspended` status (§3.4, §6.1).
3. **No Government ID Storage by Default (`NFR-04`, `G-09`):**
   - §1.3 #6 and §5.1 #1 explicitly prohibit collecting, uploading, or storing NID, passports, birth certificates, or driving licences for `L0`–`L4`. Public DTOs exclude `email`, `phone`, and verification evidence.
4. **`under_review` (`withheld_review`) Isolation (`FR-POST-07`, `FR-POST-09`, `G-04`):**
   - §1.3 #5, §2.3, and §6.1 isolate `withheld_review` (`under_review`) from `L0`–`L3`, prevent author self-unwithholding (`FR-POST-12`), and keep raw body isolated on `restricted` (`redacted`) items.
5. **Section 7 (10-Item A17 Security Review Checklist):**
   - All 10 checklist items align with `SEC-TM-001` (`docs/security/threat-model.md`) and Wave 2/3 verification gates (`T-203`, `T-204`, `T-205`).

### Non-Blocking Alignment Notes

- **Identifier Reconciliation (`T-104` vs `T-102`):** `T-104` references `user_profiles`, `verification_requests`, `verification_audit_logs`, `community_posts`, `availability_logs`, `provider_accommodations`, and `notice_verification_queue`, whereas `T-102` uses `users` + `user_roles` + `verification_records`, `audit_logs` (`v_verification_audit_logs`), `posts`, `availability_updates` (view `availability_logs`), `provider_listing_assignments`, and `access_notice_alerts`. Reconcile canonical table/view names in `T-103` (OpenAPI) and `T-203` (RLS migrations).
- **Moderation Enum Parity (`T-104` §6.1):** `T-104` §6.1 `SELECT` policy lists `('published', 'disputed', 'redacted')` vs `POL-TRUST-001` / `T-102` (`'published'`, `'flagged'`, `'restricted'`). Align to canonical states in `T-203`.

---

## 2. Review of `apps/web/voting/voting-integrity-design.md` (`T-109`) — **PASS**

### Verified Privacy & Anti-Abuse Controls

1. **IP Not Used as Identity (`FR-VOT-02`, `NFR-04`, `G-06`):**
   - §1.1 #1 and §2.1 explicitly reject IP-as-identity due to Bangladesh mobile CGNAT and trail roaming. Voter identity uses server-signed `HttpOnly; Secure; SameSite=Lax` cookie `tl_anon_vid` (`v1.<uuid_v4>.<base64url_hmac_sha256>`) + offline continuity UUIDv4 handle, stored server-side solely as `HMAC-SHA256(VOTING_HMAC_SECRET, raw_token_uuid)`.
2. **Zero Raw IP Storage in DB & Logs (`NFR-04`, `NFR-09`, `G-06`):**
   - Verified in both `T-109` (§1.1 #2, §2.5, §4.5) and `db/schema-logical.sql` (lines 606–695): `vote_identities`, `votes`, and `vote_anomaly_events` contain **no** `ip`, `ip_address`, `user_agent`, `email`, or `phone` columns. Structured logs strip `Cookie`, raw `tl_anon_vid`, `X-Forwarded-For`, `CF-Connecting-IP`, and `X-Real-IP`.
3. **Rotating HMAC Salt for Ephemeral Burst Signals (`FR-VOT-05`, `FR-VOT-08`):**
   - §4.2 extracts only coarse `/24` (IPv4) or `/48` (IPv6) network prefixes in memory/edge middleware and computes `ephemeral_signal_hash = HMAC-SHA256(ROTATING_SUBNET_SALT_1H, coarse_prefix)` with automatic 1-hour salt rotation and zero multi-day salt persistence.
4. **Notice Isolation & Moderation Freeze (`FR-VOT-06`, `FR-VOT-09`, `G-01`):**
   - §5 enforces zero write paths from voting to `access_notices` and confirms `L0` `corroborate` votes never auto-promote `community_corroborated`. §3.5 freezes voting strictly on `posts.moderation_status <> 'published'`, and §7.3 routes `L0` writes through server routines rather than direct `anon` PostgREST inserts.

### Minor Hardening Recommendations (For `T-205` / `T-307`–`T-309`)

1. **No Fallback on Invalid Signed Cookie (`T-109` §2.2–§2.3):** If a request presents a `tl_anon_vid` cookie with an invalid HMAC signature alongside an `anonymous_voting_id` body/header handle, reject immediately (`HTTP 400 INVALID_VOTER_TOKEN`) rather than falling back to the body handle.
2. **Environment Variable Naming Consistency:** Standardize `VOTING_HMAC_SECRET` / `VOTING_TOKEN_SIGNING_SECRET` (`T-109`) vs `ANONYMOUS_VOTING_HMAC_SECRET` (`T-101`, `T-107`, `T-108`) in `T-103` / `infra`.

---

## 3. Review of `db/schema-logical.sql` (`T-102`) — **CONDITIONAL / BLOCKERS IDENTIFIED**

`T-102` enforces strong structural invariants (`access_notices` `L4` snapshot check + append-only trigger, `availability_updates` append-only trigger, `audit_logs`/`moderation_actions`/`post_revisions` append-only triggers, zero raw IP columns on `vote_identities`/`votes`/`vote_anomaly_events`, Bandarban bounds constraints, and `media` `exif_gps_verified_absent` check). However, the following **blockers and schema gaps** must be addressed in `T-102` (or explicitly gated in `T-203` before Wave 2 freeze):

### Blockers (`Must Fix Before Gate G1 / T-203 Migration Freeze`)

1. **Blocker `B-01` — `posts.sensitivity_rule_hits` & Dual `'withheld_review'`/`'under_review'` State Exposure Risk (`G-04`, `POL-TRUST-001` §5.4):**
   - In `public.posts` (lines 518–560), raw `body` and `sensitivity_rule_hits JSONB` reside on the main `posts` table. Because PostgreSQL RLS operates at the **row** level (not column level), allowing an author (`author_id = auth.uid()`) to `SELECT` their own withheld post status (`T-104` §6.1) would expose `sensitivity_rule_hits` (allowing classifier probing/evasion per `TM-03.1`) unless `sensitivity_rule_hits` is moved to an `admin`/`L4`-only table (e.g., `moderation_actions.metadata` or a private `post_sensitivity_assessments` table) or column-level `REVOKE SELECT (sensitivity_rule_hits)` is applied.
   - Additionally, `posts.moderation_status` permits both `'withheld_review'` and `'under_review'` (lines 524–525), whereas line 559 (`CHECK (moderation_status <> 'withheld_review' OR published_at IS NULL)`) checks only `'withheld_review'`. **Fix:** Unify on one canonical withheld state or ensure every constraint, index, and RLS policy checks both identically.
2. **Blocker `B-02` — PostgreSQL Views Omit `WITH (security_invoker = true)` & Missing RLS DDL (`NFR-03`):**
   - `db/schema-logical.sql` defines 5 views (`v_current_access_notices`, `availability_logs`, `v_latest_dual_availability`, `v_public_posts`, `v_verification_audit_logs` at lines 1095–1156) without `WITH (security_invoker = true)`. In PostgreSQL/Supabase, views default to executing with **view-owner** privileges (`security_invoker = false`), bypassing RLS on underlying tables — critically, `v_verification_audit_logs` exposes `audit_logs` rows if `SELECT` is not revoked from `anon`/`authenticated`.
   - `T-203` migrations **must** enable `ENABLE ROW LEVEL SECURITY` on all tables, define the `SECURITY DEFINER` live-lookup helpers (`SET search_path = public, pg_temp`) from `T-104` §6.1, add `WITH (security_invoker = true)` to all views, and restrict `v_verification_audit_logs` to `admin` (or sanitized own-user projection).
3. **Blocker `B-03` — `media.target_type = 'verification_evidence'` vs No-Govt-ID Rule & Bucket Segregation (`G-04`, `G-09`, `T-104` §1.3 #6):**
   - Line 956 allows `media.target_type = 'verification_evidence'` linked to `verification_records`, creating an implicit document/ID upload surface without a constraint blocking public bucket placement or government ID uploads.
   - **Fix:** Either remove `'verification_evidence'` from MVP `media.target_type` (per `T-104` §5.1 text/contact/field verification) OR enforce at DB + Storage RLS that `'verification_evidence'`, `'pending_processing'`, and `'withheld_review'` rows **cannot** reference the public `storage_bucket` (e.g., `CHECK ((moderation_status = 'published' AND target_type <> 'verification_evidence') OR storage_bucket = 'private-quarantine')`) and require `admin`-only signed URLs.

### Non-Blocking Schema Gaps (Recommended Before `T-203` / `T-103`)

4. **Gap `G-01` — Missing `idempotency_records` Table (`T-108` §4.4, `ADR-002` §2.4, `SEC-TM-001` `TM-07.1`):**
   - Per-table `UNIQUE` indexes prevent duplicate rows, but `idempotency_records(actor_scope, endpoint, idempotency_key, request_sha256, response_status, response_body, created_at)` is required in `T-102`/`T-203` to return `HTTP 409 IDEMPOTENCY_PAYLOAD_MISMATCH` on modified-payload replays and replay non-leaking `withheld_review` responses.
5. **Gap `G-02` — `user_roles` Allows `'public'` Row & `L4` Reviewer Role Check (`T-104` §1.2):**
   - Line 88 permits `role = 'public'` in `user_roles`; `T-104` §1.2 forbids `'public'` as an active registered row (`CHECK (role <> 'public')`). Also ensure RLS/trigger on `verification_records` enforces that `reviewed_by` for `granted_tier = 'L4'` is an `active` `admin` (and `reviewed_by <> user_id` in production if dual-admin `L4` is ratified at Gate G1).

---

## 4. Review of `apps/web/offline/offline-sync-contract.md` (`T-108`) — **PASS WITH HARDENING**

### Verified Safety & Offline Controls

- Offline `access_notices` authoring is blocked (`L4` live-only, §1 #2); cached views require `verified_at`, `last_synced_at`, `"Cached Offline Notice — Not Live"`, and device clock-skew warning (§3.1–§3.2).
- `OfflineDestinationPack` generation filters strictly to `published` + sanitized `restricted` summaries (`is_sanitized_summary = true`) and `exif_gps_verified_absent = TRUE` media (§2.3, lines 304–307).
- Offline-queued posts pass through Section 7.4 screening on sync replay; `withheld_review` responses omit raw text/rules and purge raw draft body + `staged_media` from local cache (§4.4 #3, §5.1).
- `tl-map-tiles-v1` enforces `TileProviderOfflineConfig.offlineCacheAllowed === true` + `allowlisted_origins` (`NFR-11`, §2.1).
- Server Node.js EXIF stripper remains mandatory even after client canvas downscaling (§4.5 #1).

### Required Hardening for Wave 2/3 (`T-205`) & Wave 4 (`T-402`–`T-404`)

1. **Hardening `H-01` — Shared-Device Actor Isolation on `sync_queue` (`TM-07.4`):**
   - Because `sync_queue` and `staged_media` are never auto-evicted (§6.3), the Wave 4 sync runner (`T-404`) **must** gate execution on `item.actor_hint.user_id === currentSessionUserId` for all authenticated operations (never draining User A's queued drafts under User B's session), and explicit Sign-Out must prompt to sync or purge local user drafts + `staged_media`.
2. **Hardening `H-02` — Two-Phase Upload Step A Quarantine (`T-108` §4.5 #3, `TM-05.4`):**
   - `Step A` (`POST /api/v1/media/upload`) uploads `pending_processing` media before `Step B` (`POST /api/v1/posts`) runs the Section 7.4 sensitivity classifier. `T-205` / `T-305` **must** store `Step A` uploads in a **private** Storage bucket and promote/expose them publicly **only** if `Step B` commits `moderation_status = 'published'`.

---

## 5. Consolidated Open Decisions for Gate G1 (HUMAN Owner)

1. **Blocker Resolution Ownership:** Confirm `A3` updates `db/schema-logical.sql` (`T-102`) or carries `B-01`, `B-02`, `B-03`, `G-01`, and `G-02` into the Wave 2 migration spec (`T-203`) before Gate G1 sign-off (specifically deciding whether `verification_evidence` media is removed for MVP).
2. **Distributed Rate-Limit Store (`ADR-001` §5.3, `T-109` §8 #2):** Upstash Redis / Vercel KV vs PostgreSQL atomic bucket table.
3. **Challenge Provider (`T-109` §8 #3):** Confirm Cloudflare Turnstile for conditional voting spike challenges (`HTTP 428`).
4. **Retention Schedules (`POL-TRUST-001` §9 #3 & #7, `T-109` §8 #1):** Confirm `vote_anomaly_events` TTL (recommended `30 days`) and permanently `removed` `withheld_review` post retention window.
5. **Dual-Admin `L4` Appointment (`T-104` §3.3, `T-107` §5.2):** Confirm `actor_user_id <> target_user_id` for `L4` grants in production (with controlled `bootstrap_seed` exception).
