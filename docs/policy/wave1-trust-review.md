# Wave 1 Cross-Contract Trust & Safety Review (`A12`)

- **Reviewer:** `A12` (Access Notices & Trust)
- **Date:** `2026-11-27`
- **Target Gate:** `Gate G1` (Pre-Wave 2 Contract Sign-Off)
- **Reference Policy:** [trust-policy.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/policy/trust-policy.md) (`POL-TRUST-001` / `T-105`)
- **Overall Verdict:** **Conditional Sign-Off — Core Trust & Safety Invariants Enforced; 6 Minor/Medium Alignment Items Flagged for Wave 2 Closure**

---

## 1. Reviewed Artifacts & Compliance Summary

| Artifact                                                                                                                                                                                                              | Owner / Task    | `G-01` Official-Beats-Popular (`L4`-only)                                                   | 7 Verification Labels                                                                      | 7 Moderation States                                                                           | `7.4` Safety Withholding (`under_review` / `withheld_review`)                                                 | `G-05` Append-Only Dual Availability                                                                            | `G-08` Cached Notice Non-Live & `last_synced_at`                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [schema-logical.sql](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/db/schema-logical.sql)                                                                                                              | `A3` (`T-102`)  | **Pass** (`verifier_tier_snapshot = 'L4'`, append-only trigger, zero vote/post triggers)    | **Pass with minor note** (`posts` exact; `access_notices` adds `'superseded'`; see `M-02`) | **Pass** (7 states + `withheld_review`; see `H-01`, `M-05`)                                   | **Pass with minor note** (`post_revisions.is_quarantined`, `v_public_posts`; see `H-01`, `M-05`)              | **Pass** (`availability_updates` append-only trigger, `source_type` + `L3` check, `v_latest_dual_availability`) | **N/A** (DB schema)                                                                                            |
| [openapi.json](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/contracts/openapi.json) & [fr-endpoint-map.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/contracts/fr-endpoint-map.md) | `A2` (`T-103`)  | **Pass with minor note** (`POST /notices` `L4`-only `403 L4_VERIFIER_REQUIRED`; see `M-01`) | **Pass** (`VerificationLabel` exact 7-label enum)                                          | **Pass** (`ModerationStatus` exact 7 states + `withheld_review`)                              | **Pass with minor note** (`202 PostWithheldAck`, `404` isolation, `/admin/moderation/withheld`; see `M-04`)   | **Pass** (`POST /availability` only, `DualSourceAvailabilitySummary`)                                           | **Pass** (`OfflineDestinationPack` requires `snapshot_generated_at`, `verified_at`, `offline_warning_en`/`bn`) |
| [offline-sync-contract.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/offline/offline-sync-contract.md)                                                                                    | `A13` (`T-108`) | **Pass** (`access_notice_publish` online-only `L4`; offline alerts never mutate status)     | **Pass** (`official_notice` & `recent_posts` use valid subsets)                            | **Pass with minor note** (see `M-03`, `M-05`, `L-01`)                                         | **Pass** (`POST /sync` classifier enforcement, `withheld_review` purge from local cache)                      | **Pass** (separate `latest_provider` & `latest_visitor`, append-only §5.2)                                      | **Pass** (dual `verified_at` + `last_synced_at`, explicit `"Not Live"` banner, clock-skew guard)               |
| [voting-integrity-design.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/voting/voting-integrity-design.md)                                                                                 | `A10` (`T-109`) | **Pass** (zero write path to `access_notices`, `L0` `corroborate` never auto-promotes)      | **Pass** (aligned with `POL-TRUST-001` §2.1 & §9 #5)                                       | **Pass** (strictly gates voting on `moderation_status === 'published'`; see `M-03`)           | **Pass** (`404` / freeze on `withheld_review`/`under_review`, offline replay sync)                            | **Pass** (excludes `availability_updates` from voting)                                                          | **Pass** (offline vote queue + `idempotency_key`, no silent auth downgrade)                                    |
| [screen-specs.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/design/screen-specs.md)                                                                                                                | `A6` (`T-106`)  | **Pass** (Official Banner above fold; `/verifier/notices` `L4`-only `403` guard)            | **Pass** (post card anatomy & banner badges match)                                         | **Pass** (`withheld_review`/`hidden`/`removed` omitted; `restricted` shows sanitized summary) | **Pass** (composer warning, self-flag checkbox, non-leaking purple `7.4` screen, private `/admin/moderation`) | **Pass** (side-by-side `Provider Update` / `Visitor Report`, discrepancy banner, zero booking UI)               | **Pass** (`verified_at` + `last_synced_at`, `"Cached Offline"` banner, zero `"live"` copy)                     |

---

## 2. Findings & Required Wave 2 Alignment Actions

### `H-01` (High — Safety Constraint): Extend `published_at IS NULL` & Sanitization Guards to `under_review` and `posts.title`

- **Location:** `db/schema-logical.sql` lines 558–560 (`CHECK (moderation_status <> 'withheld_review' OR published_at IS NULL)`) and line 1128–1151 (`v_public_posts`).
- **Issue:**
  1. `openapi.json` (`PostWithheldAck`) allows `moderation_status` in `["withheld_review", "under_review"]`, and `POL-TRUST-001` treats `withheld_review` as `under_review` (`withhold_reason = 'safety_7_4'`). However, the DB `CHECK` constraint on `posts.published_at` guards `'withheld_review'` only and omits `'under_review'`.
  2. When a withheld post is redacted (`FR-POST-09`, `moderation_status = 'restricted'`, `is_sanitized_summary = TRUE`), `v_public_posts` selects both `p.title` and `p.body`. If `title` contained tactical terms and only `body` was replaced, `title` could leak via `v_public_posts`.
- **Action (`A3`, `A4`, `A9`):**
  1. Ensure `under_review` (when `withhold_reason = 'safety_7_4'`) also enforces `published_at IS NULL`, and treat `'withheld_review'` as the canonical initial `7.4` DB status.
  2. Ensure the `/admin/moderation/posts/{postId}/redact` transaction inserts the original `title` + `body` into `post_revisions` (`is_quarantined = TRUE`) **before** overwriting `posts.body` AND clearing/sanitizing `posts.title`.

### `M-01` (Medium — Auth Metadata): Dual-Role vs `L4`-Tier Semantics in OpenAPI `x-min-tier` Extensions

- **Location:** `contracts/openapi.json`:
  - `POST /notices/alerts/{alertId}/resolve` (lines 1502–1509): `x-min-tier: "L4"`, `x-auth-note`: _"non-L4 admin may triage to in_review/dismissed only."_
  - `GET /admin/moderation/withheld` (lines 2277–2279) and `POST /admin/moderation/posts/{postId}/redact` (lines 2359–2361): `x-min-tier: "L4"`, `x-auth-note`: _"Permitted for role=admin (L1+) OR verification_tier=L4."_
- **Issue:** Generic middleware enforcing `x-required-roles AND tier >= x-min-tier` would block `role = 'admin'` (`L1`–`L3`) on withheld-queue moderation, or conversely if relaxed without field-level checks, risk letting a non-`L4` `admin` resolve an alert with `resolved_updated` + `resulting_notice_id`.
- **Action (`A2`, `A4`, `A5`):** Implement explicit handler/policy checks matching `x-auth-note` (and `permission-matrix.md`) so:
  - Non-`L4` `admin` **cannot** set `status = 'resolved_updated'` or attach `resulting_notice_id` (`403 L4_VERIFIER_REQUIRED`).
  - `admin` (`L1+`) **or** `L4` verifier can access `/admin/moderation/withheld` and `/redact`.

### `M-02` (Medium — Enum Alignment): `access_notices.verification_status` (`'superseded'`) vs `VerificationLabel`

- **Location:** `db/schema-logical.sql` lines 749–757 (`access_notices.verification_status` includes `'superseded'`) vs `contracts/openapi.json` lines 3163–3174 (`VerificationLabel` has 7 labels without `'superseded'`) and `AccessNotice.moderation_status` (`["published", "archived"]`, line 4195).
- **Issue:** Historical notices in `/notices/{noticeId}/history` use `AccessNotice` in `openapi.json`, which requires `verification_status` to be one of the 7 `VerificationLabel` values. Storing `'superseded'` in `verification_status` creates enum drift between PostgreSQL and OpenAPI. Also `availability_updates` lacks a `verification_status` column in SQL while `AvailabilityUpdate` in OpenAPI requires it.
- **Action (`A2`, `A3`, `A4`):** Keep `access_notices.verification_status` within the 7 canonical labels (preserving `'officially_verified'` / `'outdated'` / `'disputed'` / `'unverified'` for audit history) and derive `moderation_status = 'archived'` from the `supersedes_notice_id` chain (`v_current_access_notices`). Document deterministic derivation of `AvailabilityUpdate.verification_status` (`provider` -> `locally_confirmed`, `visitor` -> `recent_visitor_report`, or `outdated`/`disputed`).

### `M-03` (Medium — Voting Freeze Harmonization): `flagged` Posts & `FR-VOT-09`

- **Location:** `POL-TRUST-001` §4.1 (`flagged` listed as vote-enabled for non-safety disputes) vs `voting-integrity-design.md` (`T-109` §3.5, lines 189–192) & `fr-endpoint-map.md` (`FR-VOT-09`, line 92) which freeze voting on **all** non-`published` statuses (`moderation_status !== 'published'`, including `flagged`).
- **Issue:** `FR-VOT-09` states _"Attempting to vote on a non-`published` post returns HTTP 403/409 and removes voting controls from UI."_
- **Action (`A12`, `A10`, `A6`):** Harmonize `POL-TRUST-001` §4.1 (and `screen-specs.md` §3.2.6 line 276) with `T-109` §3.5 at Gate G1 so `moderation_status === 'published'` is the single unambiguous voting gate across DB RLS, API, and UI (`flagged` freezes voting until cleared back to `published`).

### `M-04` (Medium — Media Isolation on Redacted/Withheld Posts): Exclude Unapproved Attachments on `restricted` Posts

- **Location:** `apps/web/offline/offline-sync-contract.md` §2.3 (line 306) and `db/schema-logical.sql` `media` table (lines 952–993).
- **Issue:** When a tactical `withheld_review` post is sanitized into `restricted` (`is_sanitized_summary = TRUE`), any photos originally uploaded by the author during that submission might still carry `media.moderation_status = 'published'` from upload step 1 unless explicitly hidden/quarantined on redaction.
- **Action (`A4`, `A9`, `A13`):** When a post transitions to `withheld_review`, `under_review`, `restricted`, `hidden`, or `removed`, the backend **MUST** simultaneously transition all attached `media` rows to `withheld_review`/`hidden`/`removed`, and `/media` + `OfflineDestinationPack` queries must exclude `media` on non-`published` posts (including `restricted` summaries unless a moderator explicitly clears non-tactical media).

### `L-01` (Low — Contract Drift): `OfflineDestinationPack` & `/sync` Schema Naming Alignment (`openapi.json` vs `offline-sync-contract.md`)

- **Location:** `contracts/openapi.json` (`/sync/packs/{destinationId}`, `OfflineDestinationPack`, `SyncBatchItem`, `CreatePostRequest.media_ids` maxItems `4`) vs `apps/web/offline/offline-sync-contract.md` (`/offline/packs/{destinationId}`, `availability_snapshots`, `operation_type` enum names, max `3` photos).
- **Issue:** Minor path/field-name mismatches (`availability_summary` vs `availability_snapshots`, `vote` vs `vote_cast`, `3` vs `4` media attachments, `20` vs `25` batch items) do not violate trust invariants, but must be reconciled between `A2` and `A13` before Wave 2/4 coding.

---

## 3. Gate G1 Sign-Off Status

- **Trust & Safety Sign-Off (`A12`):** **Approved subject to Gate G1 human decisions** in [trust-policy.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/policy/trust-policy.md) §9 (including **Open Decision #5** provisional freshness windows) and Wave 2 alignment on `H-01` and `M-01`–`M-04`.
