# TrailLink Permission Matrix & Authorization Specification (`T-104`)

- **Owner:** `A5 (Identity & Roles)`
- **Version:** `1.1 (Wave 1 Contract — Gate G1 /grill-me Locked)`
- **Last Updated:** `2026-11-27`
- **Status:** `Locked for Gate G1 Sign-off & A17 Security Review`
- **Satisfies:** `FR-VER-01` through `FR-VER-09`, Guardrails `G-01`, `G-04`, `G-05`, `G-06`, `G-07`, `G-09`, `G-10`, `NFR-03`, `NFR-04`, `NFR-05`, `NFR-06`
- **Consumers:** `A2` (OpenAPI `T-103`), `A3` (Schema & RLS `T-102`), `A4` (API auth guards), `A6` (UI gating specs `T-106`), `A12` (Trust policy `T-105`), `A15` (Admin portal), `A16` (QA tests), `A17` (Threat model `T-107` & Security Review)

---

## 1. Core Authorization Model & Invariants

TrailLink enforces a strict **two-axis authorization model** where **Account Role (`role`)** and **Verification Tier (`verification_tier`)** are stored, mutated, and evaluated as **independent attributes** (`FR-VER-01`), bounded by **Account Status (`account_status`)**.

### 1.1 Independent Axes

1. **Account Role (`role`) — Who the account represents:**
   - `public`: Unauthenticated / anonymous visitor (no persistent account row; may carry an opaque `anonymous_voting_id`).
   - `trekker`: Standard individual hiker/contributor account (default registered role).
   - `organiser`: Trek/trip organiser account type. **MVP Scope Invariant (`FR-VER-03`, `G-10`):** In Release 1 MVP, `organiser` has **identical operational capabilities to `trekker`** at the same `verification_tier`. All expedition-planning, group-roster, and shared-itinerary features (`v0.1 FR-09`) are **explicitly excluded** and must not exist as endpoints or UI controls.
   - `provider`: Para homestay / accommodation / local service host account type. Grants eligibility to be linked to canonical `accommodations` via `provider_accommodations` and submit `provider`-sourced availability once verified at `L3` (`FR-AVL-02`, `FR-AVL-07`).
   - `admin`: Platform administrator and content/geography moderator. Manages strict verification approvals (`L3` providers), optional `L2` trust badges, `L4` appointments, post moderation (`FR-POST-06`, `FR-POST-09`), `geo_suggestions` merges (`FR-GEO-07`), canonical geography/accommodation seeding, and abuse review. **Critical Invariant (`FR-VER-07`, `FR-ACC-02`, `G-01`):** Having `role = 'admin'` alone **NEVER** grants `L4` notice-publishing authority.

2. **Verification Tier (`verification_tier`) — Trust & capability level (`FR-VER-02`):**
   - `L0`: Public / unauthenticated visitor (browse, search, map, offline save, anonymous voting).
   - `L1`: Instant contributor account (`account_status = 'active'` immediately upon email/password or Google/OAuth sign-up; **no OTP or admin gate**). Unlocks authenticated profile and **all MVP community contributions**: community posts, photo uploads, GPX/GeoJSON route proposals (`FR-ROUTE-05`), geo/destination suggestions, visitor availability observations, post flagging, and notice outdatedness alerts.
   - `L2`: Optional trusted-contributor badge (kept in schema/enum; **non-blocking in MVP**). Retains the exact same functional capabilities as `L1` (`L1+` already unlocks route creation/proposals and all community contributions) and displays an optional `L2` contributor trust badge.
   - `L3`: Professional / provider verified (**admin approval strictly required**). Retains all `L1+` contributor capabilities and, **only when paired with `role = 'provider'` and an active `provider_accommodations` link**, unlocks `provider`-sourced availability updates and linked accommodation detail management. Does **NOT** grant `organiser` expedition tools (excluded) or `admin` / `L4` privileges.
   - `L4`: Authorised information verifier (**admin appointment strictly required**). Unlocks publishing, updating, and superseding `access_notices` (`officially_verified` official status), resolving `notice_verification_queue` alerts (`FR-ACC-06`), and participating in `withheld_review` non-tactical safety summary redaction (`FR-POST-09`).

3. **Account Status (`account_status`) — Lifecycle circuit-breaker:**
   - `active`: Normal operation evaluated against `(role, verification_tier)`. Standard instant sign-up (email/password or Google/OAuth) sets `account_status = 'active'` and `verification_tier = 'L1'` immediately.
   - `pending_verification`: Retained in schema/enum for legacy or explicit hold compatibility; **not used on standard MVP sign-up** (zero-friction `L1` onboarding bypasses this state). If any row holds `pending_verification`, it is treated identically to `L0` for all write endpoints.
   - `suspended`: Temporary administrative hold. **Blocks all authenticated mutations** (`HTTP 403`) across posts, votes (authenticated), geo suggestions, route proposals, availability, notices, and admin actions; forces immediate session/token revocation check.
   - `revoked`: Permanently deactivated/banned account. All authenticated API requests fail (`HTTP 401`/`403`); historical public contributions retain anonymized or deactivated attribution per data retention policy without breaking append-only integrity.

### 1.2 Valid `(role, verification_tier)` Combinations

| Role        |     `L0`     |   `L1`    |   `L2`    |   `L3`    |   `L4`    | Notes                                                                                                                                                                          |
| :---------- | :----------: | :-------: | :-------: | :-------: | :-------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public`    |  **Valid**   |  Invalid  |  Invalid  |  Invalid  |  Invalid  | Anonymous visitor only; no DB account row with `L1`–`L4`.                                                                                                                      |
| `trekker`   | Pending only | **Valid** | **Valid** | **Valid** | **Valid** | Instant sign-up starts at `L1` (`active`). May hold optional `L2` badge, `L3` (without provider write scope unless role is `provider`), or be appointed `L4` verifier.         |
| `organiser` | Pending only | **Valid** | **Valid** | **Valid** | **Valid** | Identical operational permissions to `trekker` at every tier in MVP (`FR-VER-03`). `L3` verifies affiliation without unlocking expedition tools or provider updates.           |
| `provider`  | Pending only | **Valid** | **Valid** | **Valid** | **Valid** | Instant sign-up starts at `L1` (`active`). Must obtain admin-approved `L3` AND an active `provider_accommodations` assignment to submit `provider` availability (`FR-AVL-07`). |
| `admin`     |   Invalid    | **Valid** | **Valid** | **Valid** | **Valid** | `admin` accounts must be `>= L1` and `active`. `admin` at `L1`/`L2`/`L3` **cannot** write `access_notices`; only `admin` with `verification_tier = 'L4'` can.                  |

**DB Constraint Invariant:** Enforce a `CHECK` constraint on `user_profiles` so `role = 'public'` cannot exist as an active registered user, and `role = 'admin'` requires `verification_tier IN ('L1', 'L2', 'L3', 'L4')`. Standard instant sign-up creates `verification_tier = 'L1'` with `account_status = 'active'` directly; any registered account with `account_status = 'pending_verification'` (if ever present) must have `verification_tier = 'L0'`.

### 1.3 Non-Negotiable Security & Product Rules

1. **Role and Tier Independence (`FR-VER-01`):** Upgrading or downgrading `verification_tier` never mutates `role`, and changing `role` never silently elevates `verification_tier`.
2. **Official Beats Popular (`FR-ACC-02`, `FR-ACC-05`, `FR-VOT-06`, `G-01`):** Only `verification_tier = 'L4'` (with `account_status = 'active'`) may insert/supersede `access_notices`. `L0`–`L3` and non-`L4` `admin` are unconditionally denied (`HTTP 403` + RLS deny).
3. **No Implicit L4 on Admin (`FR-VER-07`):** `role = 'admin'` grants moderation and identity-administration powers, **never** `L4` access-notice authority.
4. **No Self-Service Escalation (`FR-VER-07`):** Instant sign-up (email/password or Google/OAuth) grants `L1` (`active`) with zero OTP/admin gate, and `L1+` already unlocks all community contributions including route proposals (`FR-ROUTE-05`). Self-service endpoints cannot escalate to `L3` (admin approval strictly required), `L4` (admin appointment strictly required), or `admin`. Requests attempting to self-assign `role = 'admin'`, `verification_tier = 'L3'` (directly without approval), or `verification_tier = 'L4'` return `HTTP 403`.
5. **Sensitive Security Withholding (`FR-POST-07`–`09`, `G-04`, `POL-TRUST-001`):** Posts routed to `withheld_review` (canonical `moderation_state = 'under_review'` with `withhold_reason = 'safety_7_4'`) are invisible to `L0`, `L1`, `L2`, and `L3` (except the author viewing only their own post's non-leaking `under_review` status/metadata, never exposing redacted admin notes or classifier triggers). Only `admin` and `L4` (in the safety redaction workflow) may inspect `under_review` (`withheld_review`) items; transitioning to `restricted` (`redacted`) publishes only a sanitized `redacted_summary` while raw text stays permanently RLS-isolated.
6. **No Government ID Collection by Default:** TrailLink MVP does **NOT** collect, upload, or store National ID (NID), passport, or driving licence documents/numbers for `L0`, `L1`, `L2`, `L3`, or `L4` accounts. See Section 5 for identity-privacy rules.

---

## 2. Full `(Role × Verification Level)` Capability Matrix

### Legend

- **`ALLOW`** — Permitted (subject to `account_status = 'active'`, validation, and rate limits).
- **`ALLOW (Own)`** — Permitted only on records owned by `auth.uid()` (or matching `provider_accommodations` assignment for `provider`).
- **`ALLOW (Cap)`** — Permitted with stricter new-account velocity/quota caps (see Section 5.2).
- **`ALLOW (L4)`** — Permitted **only** when `verification_tier = 'L4'`.
- **`DENY (401)`** — Unauthenticated visitor must authenticate (`L1+`) to proceed.
- **`DENY (403)`** — Authenticated principal lacks required `role` or `verification_tier` (or required ownership link).
- **`EXCLUDED`** — Feature does not exist in Release 1 MVP (`G-10`); endpoint/UI must not be built.
- **`N/A`** — Invalid `(role, tier)` combination (enforced as `DENY (403)` if ever encountered).

> **Equivalence Rule (`FR-VER-03`):** Unless explicitly noted otherwise, `organiser` permissions at `L1`, `L2`, `L3`, and `L4` are **100% identical** to `trekker` at the same tier.

### 2.1 Public Discovery, Mapping & Offline Capabilities

| Capability / Action                                                                                            | FR Ref                                    | `public` (`L0`) | `trekker` / `organiser` (`L1`–`L4`) | `provider` (`L1`–`L4`) | `admin` (`L1`–`L3`) | `admin` (`L4`) |
| :------------------------------------------------------------------------------------------------------------- | :---------------------------------------- | :-------------: | :---------------------------------: | :--------------------: | :-----------------: | :------------: |
| Browse `/explore`, search, filter, Banglish transliteration                                                    | `FR-01.01`, `FR-01.02`, `FR-LANG-05`      |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |
| View destination detail, Official Notice Banner, routes, dual-source availability, `published` posts & gallery | `FR-01.03`–`05`, `FR-AVL-03`, `FR-ACC-04` |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |
| View interactive map, toggle layers, view route geometry & waypoints                                           | `FR-05.01`–`08`, `FR-ROUTE-01`–`04`       |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |
| Toggle UI language (`bn` ↔ `en`) online & offline                                                              | `FR-LANG-01`, `FR-LANG-08`                |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |
| Save/remove offline destination packs & permitted map tiles                                                    | `FR-OFF-02`–`04`, `FR-ROUTE-10`           |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |
| Sync personal saved bookmarks across devices (profile-backed)                                                  | `FR-VER-02`                               | **DENY (401)**  |              **ALLOW**              |       **ALLOW**        |      **ALLOW**      |   **ALLOW**    |

### 2.2 Public Voting & Integrity Capabilities

| Capability / Action                                            | FR Ref                   |          `public` (`L0`)          | `trekker` / `organiser` (`L1`–`L4`) |      `provider` (`L1`–`L4`)      |       `admin` (`L1`–`L4`)        | Edge Cases & Guards                                                                           |
| :------------------------------------------------------------- | :----------------------- | :-------------------------------: | :---------------------------------: | :------------------------------: | :------------------------------: | :-------------------------------------------------------------------------------------------- |
| Cast / toggle `helpful` or `outdated` vote on `published` post | `FR-VOT-01`–`03`         | **ALLOW** (`anonymous_voting_id`) |  **ALLOW** (authenticated signal)   | **ALLOW** (authenticated signal) | **ALLOW** (authenticated signal) | Single active vote per `(voter_identity, target_type, target_id)`; rate-limited (`HTTP 429`). |
| Queue vote offline & replay with `idempotency_key`             | `FR-VOT-07`              |             **ALLOW**             |              **ALLOW**              |            **ALLOW**             |            **ALLOW**             | Re-auth prompt if an authenticated token expired (`FR-OFF-08`).                               |
| Vote on `withheld_review`, `hidden`, or `deleted` post         | `FR-VOT-09`              |        **DENY (403/409)**         |         **DENY (403/409)**          |        **DENY (403/409)**        |        **DENY (403/409)**        | Frozen across all roles and tiers.                                                            |
| View vote abuse telemetry / spike alerts                       | `FR-VOT-08`              |          **DENY (401)**           |           **DENY (403)**            |          **DENY (403)**          |            **ALLOW**             | `admin` only; raw IPs never stored or exposed.                                                |
| Mutate official access notice via vote count                   | `FR-VOT-06`, `FR-ACC-05` |       **DENY (Invariant)**        |        **DENY (Invariant)**         |       **DENY (Invariant)**       |       **DENY (Invariant)**       | Zero code path or trigger exists (`G-01`).                                                    |

### 2.3 Community Posts, Media & Moderation Capabilities

| Capability / Action                                                                    | FR Ref                          | `public` (`L0`) | `trekker` / `organiser` (`L1`) | `trekker` / `organiser` (`L2`–`L3`) |            `trekker` / `organiser` (`L4`)            | `provider` (`L1`–`L4`) |     `admin` (`L1`–`L3`)      |        `admin` (`L4`)        |
| :------------------------------------------------------------------------------------- | :------------------------------ | :-------------: | :----------------------------: | :---------------------------------: | :--------------------------------------------------: | :--------------------: | :--------------------------: | :--------------------------: |
| Create ordinary community post (instant `published`), queue offline draft              | `FR-POST-01`–`03`, `FR-POST-11` | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |                      **ALLOW**                       | **ALLOW (Cap at L1)**  |          **ALLOW**           |          **ALLOW**           |
| Upload post photo (MIME/size checked, EXIF GPS stripped)                               | `FR-POST-04`                    | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |                      **ALLOW**                       | **ALLOW (Cap at L1)**  |          **ALLOW**           |          **ALLOW**           |
| Edit or retract (`deleted_by_author`) own ordinary post                                | `FR-POST-12`                    | **DENY (401)**  |        **ALLOW (Own)**         |           **ALLOW (Own)**           |                   **ALLOW (Own)**                    |    **ALLOW (Own)**     |       **ALLOW (Own)**        |       **ALLOW (Own)**        |
| Self-unwithhold a `withheld_review` post                                               | `FR-POST-12`                    | **DENY (401)**  |         **DENY (403)**         |           **DENY (403)**            |                    **DENY (403)**                    |     **DENY (403)**     | **ALLOW** (via mod workflow) | **ALLOW** (via mod workflow) |
| Flag a `published` post for moderation                                                 | `FR-POST-06`                    | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |                      **ALLOW**                       | **ALLOW (Cap at L1)**  |          **ALLOW**           |          **ALLOW**           |
| Read `withheld_review` post raw body (non-author)                                      | `FR-POST-07`, `FR-POST-09`      | **DENY (401)**  |       **DENY (403/404)**       |         **DENY (403/404)**          |         **ALLOW** (Mod/Redaction queue only)         |   **DENY (403/404)**   |          **ALLOW**           |          **ALLOW**           |
| Moderate post (`hidden`, `disputed`, `redacted`, `restored`, reject `withheld_review`) | `FR-POST-06`, `FR-POST-09`      | **DENY (401)**  |         **DENY (403)**         |           **DENY (403)**            | **ALLOW** (`withheld_review` redaction/summary only) |     **DENY (403)**     |          **ALLOW**           |          **ALLOW**           |

> **Note on `L4` & `withheld_review` (`FR-POST-09` vs `FR-POST-06`):** General post moderation (`hidden`, `disputed`, `restored` on ordinary posts) belongs to `admin`. For sensitive security reports in `withheld_review` (`FR-POST-09`), both `admin` and `L4` verifiers may review the withheld queue to reject or publish a sanitized non-tactical `redacted_summary`, while raw tactical text remains permanently inaccessible to `L0`–`L3` and public APIs (`G-04`).

### 2.4 Geography, Routes & Seeded Destinations Capabilities

| Capability / Action                                                                           | FR Ref                       | `public` (`L0`) | `trekker` / `organiser` (`L1`) | `trekker` / `organiser` (`L2`–`L4`) | `provider` (`L1`) | `provider` (`L2`–`L4`) | `admin` (`L1`–`L4`) |
| :-------------------------------------------------------------------------------------------- | :--------------------------- | :-------------: | :----------------------------: | :---------------------------------: | :---------------: | :--------------------: | :-----------------: |
| Submit `geo_suggestions` (coordinate fix, bilingual name/alias, new para/landmark suggestion) | `FR-GEO-05`, `FR-GEO-06`     | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |  **ALLOW (Cap)**  |       **ALLOW**        |      **ALLOW**      |
| Suggest new destination (into `geo_suggestions`, never direct canonical insert)               | `FR-GEO-05`, `FR-GEO-06`     | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |  **ALLOW (Cap)**  |       **ALLOW**        |      **ALLOW**      |
| Submit route proposal (sanitized GPX/GeoJSON into `pending_review`)                           | `FR-ROUTE-05`, `FR-ROUTE-09` | **DENY (401)**  |        **ALLOW (Cap)**         |              **ALLOW**              |  **ALLOW (Cap)**  |       **ALLOW**        |      **ALLOW**      |
| Inspect, edit, approve/merge, or reject `geo_suggestions` & `pending_review` routes           | `FR-GEO-07`, `FR-GEO-08`     | **DENY (401)**  |         **DENY (403)**         |           **DENY (403)**            |  **DENY (403)**   |     **DENY (403)**     |      **ALLOW**      |
| Seed or directly edit canonical `destinations` or canonical `routes`                          | `FR-GEO-01`, `FR-GEO-09`     | **DENY (401)**  |         **DENY (403)**         |           **DENY (403)**            |  **DENY (403)**   |     **DENY (403)**     |      **ALLOW**      |

> **Capability Alignment Note (`FR-GEO-05` & `FR-ROUTE-05` — No `L2` Hard Gate in MVP):** All registered `L1+` users (`trekker`, `organiser`, `provider`, `admin`) can submit **both** community `geo_suggestions` (including proposing a missing para/landmark/destination into the suggestion queue) **and** GPX/GeoJSON trail route proposals (`FR-ROUTE-05`) into `pending_review` (subject to new-account quota caps at `age < 24h`). `L2` is kept in schema/enum solely as an optional, non-blocking trusted-contributor badge. Canonical publication still requires `admin` approval.

### 2.5 Accommodation & Dual-Source Availability Capabilities

| Capability / Action                                                                                 | FR Ref                                | `public` (`L0`) | `trekker` / `organiser` (`L1`–`L4`) | `provider` (`L1`–`L2`) |                  `provider` (`L3`–`L4`)                   |                                          `admin` (`L1`–`L4`)                                          |
| :-------------------------------------------------------------------------------------------------- | :------------------------------------ | :-------------: | :---------------------------------: | :--------------------: | :-------------------------------------------------------: | :---------------------------------------------------------------------------------------------------: |
| View accommodation listings & dual-source `availability_logs` history                               | `FR-AVL-01`, `FR-AVL-03`, `FR-AVL-05` |    **ALLOW**    |              **ALLOW**              |       **ALLOW**        |                         **ALLOW**                         |                                               **ALLOW**                                               |
| Submit `visitor`-sourced availability observation (`source_type = 'visitor'`)                       | `FR-AVL-02`, `FR-AVL-04`              | **DENY (401)**  |          **ALLOW** (`L1+`)          |   **ALLOW** (`L1+`)    |                     **ALLOW** (`L1+`)                     |                                               **ALLOW**                                               |
| Submit `provider`-sourced availability update (`source_type = 'provider'`)                          | `FR-AVL-02`, `FR-AVL-07`              | **DENY (401)**  |           **DENY (403)**            |     **DENY (403)**     | **ALLOW (Own)** (`provider_accommodations` link required) | **DENY (403)** (unless also linked `provider`? No — `admin` role alone cannot impersonate `provider`) |
| Manage accommodation metadata (bilingual name, capacity, facilities, contact notes) for linked para | `FR-AVL-01`, `FR-AVL-07`              | **DENY (401)**  |           **DENY (403)**            |     **DENY (403)**     | **ALLOW (Own)** (`provider_accommodations` link required) |                       **ALLOW** (canonical catalog & provider link management)                        |
| Create/delete canonical accommodation record or assign `provider_accommodations` link               | `FR-AVL-01`, `FR-AVL-07`              | **DENY (401)**  |           **DENY (403)**            |     **DENY (403)**     |                      **DENY (403)**                       |                                               **ALLOW**                                               |
| `UPDATE` or `DELETE` existing rows in `availability_logs`                                           | `FR-AVL-05`, `NFR-06`                 | **DENY (RLS)**  |           **DENY (RLS)**            |     **DENY (RLS)**     |                      **DENY (RLS)**                       |                                **DENY (RLS)** (append-only invariant)                                 |

### 2.6 Official Access Notices & Verification Administration

| Capability / Action                                                                 | FR Ref                                             |                `public` (`L0`)                 |       `trekker` / `organiser` / `provider` (`L1`–`L3`)        | `trekker` / `organiser` / `provider` (`L4`) |             `admin` (`L1`–`L3`)              |          `admin` (`L4`)           |
| :---------------------------------------------------------------------------------- | :------------------------------------------------- | :--------------------------------------------: | :-----------------------------------------------------------: | :-----------------------------------------: | :------------------------------------------: | :-------------------------------: |
| Read active `access_notices` and version history                                    | `FR-ACC-01`, `FR-ACC-04`                           |                   **ALLOW**                    |                           **ALLOW**                           |                  **ALLOW**                  |                  **ALLOW**                   |             **ALLOW**             |
| Submit community access-change alert into `notice_verification_queue`               | `FR-ACC-06`                                        |                 **DENY (401)**                 |                       **ALLOW** (`L1+`)                       |                  **ALLOW**                  |                  **ALLOW**                   |             **ALLOW**             |
| View & triage `notice_verification_queue`                                           | `FR-ACC-06`                                        |                 **DENY (401)**                 |                        **DENY (403)**                         |                  **ALLOW**                  |      **ALLOW** (read/triage queue only)      |             **ALLOW**             |
| Publish, update, or supersede `access_notices` (`officially_verified`)              | `FR-ACC-02`, `FR-ACC-03`, `FR-ACC-08`, `FR-VER-07` |                 **DENY (401)**                 |                        **DENY (403)**                         |               **ALLOW (L4)**                |                **DENY (403)**                |          **ALLOW (L4)**           |
| Hard-delete or overwrite `access_notices` history                                   | `FR-ACC-08`, `NFR-06`                              |                 **DENY (RLS)**                 |                        **DENY (RLS)**                         |               **DENY (RLS)**                |                **DENY (RLS)**                |          **DENY (RLS)**           |
| Instant `L1` sign-up (email/password or Google/OAuth; no OTP/admin gate)            | `FR-VER-04`                                        | **ALLOW** (grants `L1` + `active` immediately) |                    **N/A** (already `L1+`)                    |                   **N/A**                   |                   **N/A**                    |              **N/A**              |
| Submit optional `L2` badge or strictly gated `L3` provider application              | `FR-VER-05`, `FR-VER-06`                           |                 **DENY (401)**                 |   **ALLOW** (`L1` for optional L2 badge; `L1`/`L2` for L3)    |                   **N/A**                   |                   **N/A**                    |              **N/A**              |
| Self-service request or grant `L4` or `admin`                                       | `FR-VER-07`                                        |                 **DENY (401)**                 |                        **DENY (403)**                         |               **DENY (403)**                | **DENY (403)** (no self-L4 via self-service) |          **DENY (403)**           |
| Approve/reject `L3` provider (or optional `L2`) applications; revoke; suspend       | `FR-VER-05`, `FR-VER-06`, `FR-VER-09`              |                 **DENY (401)**                 |                        **DENY (403)**                         |               **DENY (403)**                |                  **ALLOW**                   |             **ALLOW**             |
| Appoint or revoke `L4` authorised notice verifier (launch bootstrap or multi-admin) | `FR-VER-07`, `FR-VER-09`                           |                 **DENY (401)**                 |                        **DENY (403)**                         |               **DENY (403)**                |      **ALLOW** (audited; see Sec. 3.3)       | **ALLOW** (audited; see Sec. 3.3) |
| Change user `role` (e.g., `trekker` ↔ `provider`, or grant `admin`)                 | `FR-VER-01`, `FR-VER-09`                           |                 **DENY (401)**                 |                        **DENY (403)**                         |               **DENY (403)**                |             **ALLOW** (audited)              |        **ALLOW** (audited)        |
| Read `verification_audit_logs`                                                      | `FR-VER-09`                                        |                 **DENY (401)**                 | **DENY (403)** (may view own tier history summary in profile) |               **DENY (403)**                |                  **ALLOW**                   |             **ALLOW**             |
| Modify or delete `verification_audit_logs`                                          | `FR-VER-09`, `NFR-06`                              |                 **DENY (RLS)**                 |                        **DENY (RLS)**                         |               **DENY (RLS)**                |                **DENY (RLS)**                |          **DENY (RLS)**           |

### 2.7 Explicitly Excluded MVP Capabilities (`G-10`)

| Excluded Capability                                          | Reference                    | `public` (`L0`) | `trekker` (`L1`–`L4`) | `organiser` (`L1`–`L4`) | `provider` (`L1`–`L4`) | `admin` (`L1`–`L4`) |
| :----------------------------------------------------------- | :--------------------------- | :-------------: | :-------------------: | :---------------------: | :--------------------: | :-----------------: |
| Create/manage expeditions, group rosters, shared itineraries | `FR-VER-03`, `v0.1 FR-09`    |  **EXCLUDED**   |     **EXCLUDED**      |      **EXCLUDED**       |      **EXCLUDED**      |    **EXCLUDED**     |
| Live GPS tracking, route recording, turn-by-turn navigation  | `FR-ROUTE-02`, `FR-ROUTE-08` |  **EXCLUDED**   |     **EXCLUDED**      |      **EXCLUDED**       |      **EXCLUDED**      |    **EXCLUDED**     |
| Integrated bookings, payments, live chat, push notifications | `FR-AVL-01`, `G-10`          |  **EXCLUDED**   |     **EXCLUDED**      |      **EXCLUDED**       |      **EXCLUDED**      |    **EXCLUDED**     |
| Crowdsourced military/checkpoint activity tracking           | `FR-POST-10`, `G-04`         |  **EXCLUDED**   |     **EXCLUDED**      |      **EXCLUDED**       |      **EXCLUDED**      |    **EXCLUDED**     |

---

## 3. State Transitions & Lifecycle Workflows

### 3.1 Verification Tier State Machine (`L0 -> L4` and Revocations)

```text
[Unauthenticated Visitor: L0]
   │
   ├──(1) Instant Sign-Up (email/password or Google/OAuth; no OTP/admin gate)──▶ [L1: Active Contributor (account_status = 'active')]
   │                                                                                  │
   │   ┌──────────────────────────────────────────────────────────────────────────────┘
   │   ├──(2) Optional L2 trust badge (non-blocking in MVP; L1+ already has route/post rights)──▶ [L2: Optional Trusted Badge]
   │   │                                                                                               │
   │   ├──(3) User submits L3 affiliation + Admin approval strictly required (FR-VER-06)─────────────┼──▶ [L3: Verified Provider / Organiser]
   │   │                                                                                               │      │
   │   └──(4) Admin explicit L4 appointment strictly required (FR-VER-07; launch bootstrap allowed)────┴──────┴──▶ [L4: Authorised Notice Verifier]
   │
   ▼
[Downgrade / Revocation Transitions (Admin only, mandatory reason + audit row)]
   • L4 ──(Revoke L4)──▶ L2 or L1 (restores previous_verified_tier or L1; never auto-suspends unless specified)
   • L3 ──(Revoke L3 / unlink provider_accommodations)──▶ L2 or L1
   • L2 ──(Revoke optional L2 badge)──▶ L1
   • L1..L4 ──(Suspend / Revoke account)──▶ account_status = 'suspended' | 'revoked' (tier retained for audit, all writes denied)
```

#### Transition Rules

1. **Zero-Friction `L1` Onboarding; Strict Admin Gate on `L3`/`L4`:** Instant sign-up (email/password or Google/OAuth, no OTP/admin gate) directly provisions `verification_tier = 'L1'` and `account_status = 'active'` (`FR-VER-04`). `L2` is retained as an optional, non-blocking trusted-contributor badge. Transitions into `L3` (Providers) and `L4` (Authorised Notice Verifiers) strictly require an `active` `admin` actor.
2. **Rejection Does Not Mutate Tier:** Rejecting an `L3` (or optional `L2`) `verification_requests` application leaves the user's current `verification_tier` unchanged and records a `rejected` decision in `verification_requests` plus an entry in `verification_audit_logs`.
3. **Revocation Preserve-Previous Rule:** When revoking `L4` (e.g., verifier leaves official role), the admin specifies the target fallback tier (`L1` or `L2` or `L3`, defaulting to `L1` or the user's pre-L4 tier if documented). Removing `L3` from a `provider` also deactivates (`revoked_at = NOW()`) active `provider_accommodations` links so provider writes fail immediately.
4. **Pending Application Deduplication:** A user may have at most **one** `pending` `verification_requests` row per `target_tier` (`L2` or `L3`) at any time. No `verification_requests` type exists for `L4` (`FR-VER-07`: `L4` is admin-appointed only; any `POST /api/v1/verification-requests` with `target_tier = 'L4'` returns `HTTP 403`).

### 3.2 Role Transition Rules (`FR-VER-01`, `FR-VER-03`)

- **At Registration:** User selects `trekker`, `organiser`, or `provider`. Cannot select `admin` (`HTTP 403`).
- **Self-Service Role Changes:** Users **cannot** self-promote to `admin` or switch to `provider` with active `L3` privileges automatically. Allowing `trekker <-> organiser` in MVP is permitted via profile settings only if `verification_tier` remains untouched and an audit log is written; switching to `provider` requires `L3` re-verification before `provider_accommodations` linkage. (Recommended MVP default: `role` is immutable post-signup except via `admin` action with audit log, eliminating role-confusion edge cases.)
- **`admin` Promotion/Demotion:** Only an existing `active` `admin` (or initial seed/bootstrap migration) may assign or remove `role = 'admin'`, always generating a `verification_audit_logs` row.

### 3.3 `L4` Appointment, Launch Bootstrap & Anti-Self-Escalation Rules (`FR-VER-07`)

- **Self-Service `L4` Block (`FR-VER-07`):** Any request by a non-admin or via self-service verification endpoints requesting `L4` or `role = 'admin'` returns `HTTP 403`.
- **Single-Admin `L4` Launch Bootstrap Allowed; Dual-Admin Recommended at Scale:**
  - **At Launch (1 active `admin`):** Single-admin `L4` appointment/bootstrap is **explicitly allowed** (`actor_user_id` may appoint or bootstrap initial `L4` status, including `actor_user_id = target_user_id`, or via a controlled DB migration / CLI seed script). Every appointment MUST atomically write an immutable `verification_audit_logs` row (`action_type = 'tier_l4_granted'` with `actor_user_id` set, or `'bootstrap_seed'` with `actor_user_id = NULL` for CLI/migration seeds) and a non-empty `reason`.
  - **Once >1 active `admin` exists:** Dual-admin separation (`actor_user_id <> target_user_id`) is **recommended** so a second `admin` approves `L4` appointments for existing `admin` accounts.

### 3.4 Suspension & Revocation Effects

When `account_status` transitions to `suspended` or `revoked`:

1. **Immediate Enforcement:** Privileged endpoints (`posts`, `geo_suggestions`, `routes/proposals`, `availability`, `access_notices`, `admin/*`, `verification-requests`) check live `user_profiles.account_status` in DB (via API guard & RLS) rather than trusting JWT expiry alone.
2. **Session Invalidation:** Auth service revokes refresh tokens (`auth.admin.signOut` / session revocation).
3. **Offline Sync Replay (`FR-OFF-08`):** Queued drafts/votes replayed after suspension fail with `HTTP 403` (`ACCOUNT_SUSPENDED`), preserving local draft state cleanly without server mutation.
4. **Historical Records Preserved:** Existing `published` posts, `availability_logs`, `access_notices`, and `verification_audit_logs` remain intact (immutable/append-only).

---

## 4. Audit Schema Requirements (`FR-VER-09`, `NFR-06`)

Every change (or attempted/rejected admin decision) to `role`, `verification_tier`, `account_status`, or `provider_accommodations` assignment **MUST** atomically write an append-only row to `verification_audit_logs` in the same database transaction as the mutation.

### 4.1 Required Logical Schema: `verification_audit_logs`

| Column             | Type                | Nullable | Constraints / Description                                                                                                                                                                                                                                                                                                                                                              |
| :----------------- | :------------------ | :------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | `uuid`              | NOT NULL | Primary key (`gen_random_uuid()`).                                                                                                                                                                                                                                                                                                                                                     |
| `target_user_id`   | `uuid`              | NOT NULL | FK → `user_profiles(id)` (user whose role/tier/status changed).                                                                                                                                                                                                                                                                                                                        |
| `actor_user_id`    | `uuid`              |   NULL   | FK → `user_profiles(id)`; `NULL` only for system instant `L1` onboarding or CLI/migration `bootstrap_seed`. For single-admin launch `L4` bootstrap via admin API, stores the bootstrapping admin's UUID (may equal `target_user_id` when only 1 admin exists).                                                                                                                         |
| `action_type`      | `text`              | NOT NULL | Enum: `'tier_self_verified_l1'`, `'tier_request_submitted'`, `'tier_request_approved'`, `'tier_request_rejected'`, `'tier_l4_granted'`, `'tier_revoked'`, `'role_changed'`, `'account_suspended'`, `'account_reinstated'`, `'account_revoked'`, `'provider_link_granted'`, `'provider_link_revoked'`, `'bootstrap_seed'`. (`'tier_self_verified_l1'` records instant `L1` onboarding.) |
| `previous_role`    | `app_role`          | NOT NULL | Role before change (`public`, `trekker`, `organiser`, `provider`, `admin`).                                                                                                                                                                                                                                                                                                            |
| `new_role`         | `app_role`          | NOT NULL | Role after change.                                                                                                                                                                                                                                                                                                                                                                     |
| `previous_tier`    | `verification_tier` | NOT NULL | Tier before change (`L0`–`L4`).                                                                                                                                                                                                                                                                                                                                                        |
| `new_tier`         | `verification_tier` | NOT NULL | Tier after change (`L0`–`L4`).                                                                                                                                                                                                                                                                                                                                                         |
| `previous_status`  | `account_status`    | NOT NULL | Status before change (`pending_verification`, `active`, `suspended`, `revoked`).                                                                                                                                                                                                                                                                                                       |
| `new_status`       | `account_status`    | NOT NULL | Status after change.                                                                                                                                                                                                                                                                                                                                                                   |
| `reason`           | `text`              | NOT NULL | Non-empty justification (`min length 5` for admin actions; structured code for `L0->L1`).                                                                                                                                                                                                                                                                                              |
| `request_id`       | `uuid`              |   NULL   | FK → `verification_requests(id)` when triggered by an application.                                                                                                                                                                                                                                                                                                                     |
| `accommodation_id` | `uuid`              |   NULL   | FK → `accommodations(id)` when triggered by `provider_accommodations` change.                                                                                                                                                                                                                                                                                                          |
| `correlation_id`   | `text`              |   NULL   | Request trace ID for observability (`NFR-09`); **must never contain PII or secrets**.                                                                                                                                                                                                                                                                                                  |
| `created_at`       | `timestamptz`       | NOT NULL | `DEFAULT now()`; immutable server timestamp.                                                                                                                                                                                                                                                                                                                                           |

### 4.2 Immutability & Access Controls on `verification_audit_logs`

- **Append-Only (`NFR-06`):**
  - `REVOKE UPDATE, DELETE, TRUNCATE ON verification_audit_logs FROM authenticated, anon;`
  - Add a `BEFORE UPDATE OR DELETE` PostgreSQL trigger raising an exception (`ERRCODE = '42501'`) even for privileged roles in normal app execution.
- **Read Access:**
  - `admin` (`active`): May `SELECT` all rows for audit & compliance review.
  - `L1`–`L4` non-admin users: May `SELECT` only sanitized own-account tier history (`target_user_id = auth.uid()`, excluding internal admin moderator notes if separated, or via a narrow DTO).
  - `public` (`anon`): **No access** (`DENY`).

---

## 5. Identity-Privacy & Abuse-Control Rules

### 5.1 Privacy & Minimal Data Collection (`NFR-04`, `G-09`)

1. **No Government ID by Default:**
   - TrailLink does **not** ask for, upload, or store National Identity Cards (NID), passports, birth certificates, or driving licences during `L0`, `L1`, `L2`, `L3`, or `L4` onboarding.
   - `L1`: Instant sign-up via email/password or Google/OAuth (no OTP/admin gate; handled by Supabase Auth; public profile stores only `display_name` and `verification_tier`, never raw email/phone).
   - `L2` (optional non-blocking badge): Evaluated on platform contribution history, trail/community references, or local trekker community vouching notes.
   - `L3` (strictly required for Providers): Evaluated on non-government host/business affiliation (para homestay listing confirmation, local contact phone verification, field/admin check).
   - `L4` (strictly required for Notice Verifiers): Evaluated offline through administrative appointment and recorded with an opaque institutional/appointment reference string (`source_reference` / `reason`) — no scanned citizen IDs stored in TrailLink object storage.
2. **Public Attribution Hygiene:**
   - Public API DTOs for posts, routes, availability, and notices expose only `author_id` (UUID), `display_name`, `verification_tier` (`L1`–`L4`), and `role` (shown when `provider`). `email`, `phone`, `auth_provider_id`, and `verification_requests` evidence fields are **never** returned on public endpoints.
3. **Anonymous Voting Privacy (`FR-VOT-02`, `NFR-04`, `G-06`):**
   - `L0` voting uses client-generated/cookie-persisted opaque `anonymous_voting_id`.
   - `votes` table contains **no raw IP address column**. Rate limiting and burst anomaly detection (`FR-VOT-08`) use ephemeral/HMAC-hashed keys with rotating server salt (`VOTING_HMAC_SALT`).
4. **Media EXIF Stripping (`FR-POST-04`, `G-09`):**
   - All uploaded post images undergo server-side EXIF/GPS/device metadata stripping before writing to public storage buckets.

### 5.2 Newly Created Account Contribution Limits (`NFR-05`)

To mitigate Sybil spam and coordinated abuse while preserving low-friction onboarding for legitimate trekkers:

| Account Profile                     | Post Creation (`FR-POST-01`) | Photo Uploads (`FR-POST-04`) | `geo_suggestions` (`FR-GEO-05`) | Route Proposals (`FR-ROUTE-05`) | Post Flags & Notice Alerts (`FR-POST-06`, `FR-ACC-06`) |                Visitor Availability (`FR-AVL-02`)                |
| :---------------------------------- | :--------------------------: | :--------------------------: | :-----------------------------: | :-----------------------------: | :----------------------------------------------------: | :--------------------------------------------------------------: |
| **`L1` New Account** (`age < 24h`)  |       Max **3 / 24h**        |       Max **3 / 24h**        |         Max **3 / 24h**         |         Max **2 / 24h**         |                    Max **5 / 24h**                     |                         Max **3 / 24h**                          |
| **`L1` Established** (`age >= 24h`) |       Max **10 / 24h**       |       Max **15 / 24h**       |        Max **10 / 24h**         |         Max **5 / 24h**         |                    Max **15 / 24h**                    |                         Max **10 / 24h**                         |
| **`L2` / `L3` / `L4`**              |       Max **30 / 24h**       |       Max **40 / 24h**       |        Max **25 / 24h**         |        Max **15 / 24h**         |                    Max **30 / 24h**                    | Max **25 / 24h** (`L3` provider: **20 / 24h** per accommodation) |

- Exceeding any quota returns `HTTP 429` with `Retry-After` header and structured error code `RATE_LIMIT_EXCEEDED`.
- Burst protection (e.g., > 5 mutations / minute per user) applies across all tiers (`NFR-05`).
- Exact numeric thresholds may be tuned via server environment config / A17 Threat Model (`T-107`) without altering the tier gating rules.

---

## 6. Enforcement Hooks for A3 (Database / RLS), A4 (API), and A6 (UI)

Defense-in-depth (`FR-VER-08`) requires **all three layers** (UI, API, PostgreSQL RLS) to enforce `(role, verification_tier, account_status)` independently.

### 6.1 Database & PostgreSQL RLS Hooks (for `A3 — T-102`)

#### Recommended DB Types & Profile Columns

```sql
CREATE TYPE app_role AS ENUM ('public', 'trekker', 'organiser', 'provider', 'admin');
CREATE TYPE verification_tier AS ENUM ('L0', 'L1', 'L2', 'L3', 'L4');
CREATE TYPE account_status AS ENUM ('pending_verification', 'active', 'suspended', 'revoked');
```

#### Critical RLS Design Rule: Live DB Lookup Over Raw JWT Claims

Because JWT claims can remain valid until expiry after a revocation (`L4` revoked, `L3` unlinked, or user `suspended`), **all write RLS policies and `withheld_review` read policies MUST resolve the caller's live `role`, `verification_tier`, and `account_status` from `user_profiles` via `SECURITY DEFINER` helper functions**, rather than trusting unrefreshed JWT `app_metadata` alone:

- `auth_current_role() -> app_role`: Returns `user_profiles.role` for `auth.uid()` where `account_status = 'active'`, else `'public'`.
- `auth_current_tier() -> verification_tier`: Returns `user_profiles.verification_tier` for `auth.uid()` where `account_status = 'active'`, else `'L0'`.
- `auth_is_active() -> boolean`: Returns `EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND account_status = 'active')`.
- `auth_is_admin() -> boolean`: `auth_is_active() AND auth_current_role() = 'admin'`.
- `auth_is_l4_verifier() -> boolean`: `auth_is_active() AND auth_current_tier() = 'L4'`.
- `auth_owns_provider_accommodation(acc_id uuid) -> boolean`: `auth_is_active() AND auth_current_role() = 'provider' AND auth_current_tier() IN ('L3', 'L4') AND EXISTS (SELECT 1 FROM provider_accommodations pa WHERE pa.user_id = auth.uid() AND pa.accommodation_id = acc_id AND pa.revoked_at IS NULL)`.

#### Table-by-Table RLS Enforcement Summary

| Table                                 | `SELECT` Policy                                                                                                                                                                                                                                                                                                                                                       | `INSERT` Policy                                                                                                                                            | `UPDATE` Policy                                                                                                                                                                                                                                                                                                                             | `DELETE` Policy                                       |
| :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------- |
| `user_profiles`                       | Own full row (`id = auth.uid()`) or `auth_is_admin()`; public view uses sanitized projection without PII                                                                                                                                                                                                                                                              | Auth signup trigger / service role only (`role <> 'admin'`, defaults to `tier = 'L1'`, `account_status = 'active'`)                                        | Own non-privileged fields only (`display_name`, `preferred_locale`); `role`/`verification_tier`/`account_status` updatable ONLY via `auth_is_admin()` RPC/service path with audit log                                                                                                                                                       | **DENY** (soft-revoke via `account_status`)           |
| `verification_requests`               | Own rows (`user_id = auth.uid()`) or `auth_is_admin()`                                                                                                                                                                                                                                                                                                                | `auth_is_active()` AND `auth_current_tier() IN ('L1','L2')` AND `target_tier IN ('L2','L3')` AND `user_id = auth.uid()`                                    | `auth_is_admin()` only (status transition + audit)                                                                                                                                                                                                                                                                                          | **DENY**                                              |
| `verification_audit_logs`             | `auth_is_admin()` (or own sanitized rows)                                                                                                                                                                                                                                                                                                                             | Server/trigger in same tx as profile/request/link change                                                                                                   | **DENY** (trigger + `REVOKE`)                                                                                                                                                                                                                                                                                                               | **DENY** (trigger + `REVOKE`)                         |
| `destinations` / `routes` (canonical) | Public (`true`) for `published`/`canonical`; `pending_review` routes visible to author or `auth_is_admin()`                                                                                                                                                                                                                                                           | `auth_is_admin()` for canonical; `auth_is_active()` AND `auth_current_tier() >= 'L1'` for `pending_review` route proposals (`FR-ROUTE-05`)                 | `auth_is_admin()` only                                                                                                                                                                                                                                                                                                                      | **DENY** (archive/status flag instead of hard delete) |
| `geo_suggestions`                     | `auth_is_admin()` or `submitted_by = auth.uid()` (or public approved log)                                                                                                                                                                                                                                                                                             | `auth_is_active()` AND `auth_current_tier() >= 'L1'` AND `submitted_by = auth.uid()`                                                                       | `auth_is_admin()` only                                                                                                                                                                                                                                                                                                                      | **DENY**                                              |
| `community_posts`                     | `moderation_state IN ('published', 'flagged', 'restricted')` for all (`restricted` exposes only `redacted_summary`, never raw `body`); `moderation_state = 'under_review'` (`withheld_review`) **ONLY** for `auth_is_admin()` OR `auth_is_l4_verifier()` OR (`author_id = auth.uid()` limited to status/metadata); `hidden`/`removed` for `auth_is_admin()` or author | `auth_is_active()` AND `auth_current_tier() >= 'L1'` AND `author_id = auth.uid()` AND `moderation_state IN ('published', 'under_review')`                  | Author may edit own ordinary post (`moderation_state = 'published'`, never self-unwithhold `under_review` or retract to bypass review); `auth_is_admin()` may moderate (`flagged`, `hidden`, `restricted`, `removed`, `published`); `auth_is_l4_verifier()` may transition `under_review` to `restricted` (`redacted_summary`) or `removed` | **DENY** (use `removed` / `hidden`)                   |
| `post_flags`                          | `auth_is_admin()` or `reporter_id = auth.uid()`                                                                                                                                                                                                                                                                                                                       | `auth_is_active()` AND `auth_current_tier() >= 'L1'` AND `reporter_id = auth.uid()`                                                                        | `auth_is_admin()` only                                                                                                                                                                                                                                                                                                                      | **DENY**                                              |
| `accommodations`                      | Public (`true`)                                                                                                                                                                                                                                                                                                                                                       | `auth_is_admin()`                                                                                                                                          | `auth_is_admin()` OR `auth_owns_provider_accommodation(id)` (metadata only, not verification fields)                                                                                                                                                                                                                                        | **DENY**                                              |
| `provider_accommodations`             | `auth_is_admin()` or `user_id = auth.uid()`                                                                                                                                                                                                                                                                                                                           | `auth_is_admin()` (requires target user `role = 'provider'` and `verification_tier >= 'L3'`)                                                               | `auth_is_admin()` (e.g., set `revoked_at`)                                                                                                                                                                                                                                                                                                  | **DENY** (use `revoked_at`)                           |
| `availability_logs`                   | Public (`true`)                                                                                                                                                                                                                                                                                                                                                       | `source_type = 'visitor'` requires `auth_current_tier() >= 'L1'`; `source_type = 'provider'` requires `auth_owns_provider_accommodation(accommodation_id)` | **DENY** (append-only `FR-AVL-05`)                                                                                                                                                                                                                                                                                                          | **DENY** (append-only `FR-AVL-05`)                    |
| `access_notices`                      | Public (`true`)                                                                                                                                                                                                                                                                                                                                                       | `auth_is_l4_verifier()` **ONLY** (`FR-ACC-02`)                                                                                                             | **DENY** for historical content/status (append new superseding version + link `supersedes_id` via `L4` only; `superseded_by` linked atomically)                                                                                                                                                                                             | **DENY** (`FR-ACC-08`)                                |
| `notice_verification_queue`           | `auth_is_l4_verifier()` OR `auth_is_admin()` OR `submitted_by = auth.uid()`                                                                                                                                                                                                                                                                                           | `auth_is_active()` AND `auth_current_tier() >= 'L1'` AND `submitted_by = auth.uid()`                                                                       | `auth_is_l4_verifier()` (resolve/verify) or `auth_is_admin()` (triage only)                                                                                                                                                                                                                                                                 | **DENY**                                              |
| `votes`                               | Public aggregate counts via view/RPC; raw rows restricted (`auth_is_admin()` or own voter identity)                                                                                                                                                                                                                                                                   | Public `L0` (`anonymous_voting_id` via API/RPC) or `L1+` on `published` posts ONLY (`FR-VOT-09`)                                                           | Toggle vote state (`helpful` ↔ `outdated` / withdraw) for matching voter identity only                                                                                                                                                                                                                                                      | **DENY** (withdraw via status/toggle)                 |

### 6.2 Backend API Guard Hooks (for `A4 — apps/web/server`)

Standardized composable middleware / route guards in `apps/web/auth`:

```ts
export type AppRole = 'public' | 'trekker' | 'organiser' | 'provider' | 'admin';
export type VerificationTier = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
export type AccountStatus = 'pending_verification' | 'active' | 'suspended' | 'revoked';

export interface AuthPrincipal {
  userId: string | null; // null when role === 'public'
  role: AppRole;
  verificationTier: VerificationTier;
  accountStatus: AccountStatus | 'anonymous';
  accountCreatedAt: string | null;
  anonymousVotingId: string | null; // opaque token for L0 voting
}
```

Required guard primitives:

1. `resolvePrincipal(req)`: Resolves Supabase session + **fresh** `user_profiles` row (`role`, `verification_tier`, `account_status`). Never trusts client-supplied `role` or `tier` headers/body fields.
2. `requireAuthenticated(principal)`: Rejects `L0` / `public` / `pending_verification` with `401 AUTH_REQUIRED`; rejects `suspended` / `revoked` with `403 ACCOUNT_INACTIVE`.
3. `requireMinTier(principal, minTier)`: Compares monotonic rank `L0(0) < L1(1) < L2(2) < L3(3) < L4(4)`; throws `403 INSUFFICIENT_VERIFICATION_TIER`.
4. `requireRole(principal, allowedRoles)`: Rejects mismatch with `403 FORBIDDEN_ROLE`. Note: `organiser` is accepted wherever `trekker` is accepted (`FR-VER-03`).
5. `requireProviderAccommodation(principal, accommodationId)`: Verifies `role === 'provider'`, `verificationTier >= 'L3'`, `accountStatus === 'active'`, and active `provider_accommodations` row (`revoked_at IS NULL`); else `403 PROVIDER_NOT_LINKED`.
6. `requireL4NoticeVerifier(principal)`: Verifies `accountStatus === 'active'` AND `verificationTier === 'L4'`; explicitly ignores `role === 'admin'` if `verificationTier !== 'L4'` (`403 L4_VERIFIER_REQUIRED`).
7. `enforceNewAccountQuota(principal, actionType)`: Applies Section 5.2 rate/daily limits (`429 RATE_LIMIT_EXCEEDED`).

### 6.3 UI Gating & Prompt Contract (for `A6 — T-106`)

- **No Dead-End Walls (`FR-01.06`):** `L0` visitors browsing `/explore`, `/map`, `/destinations/[slug]`, or `/routes/[id]` never hit a login gate.
- **Contextual Sign-In / Upgrade Prompts:**
  - `L0` clicking "Write Post", "Propose Trail Route", "Suggest Geo Edit", "Log Visitor Availability", "Flag Post", or "Flag Official Notice" → opens non-destructive `L1` Sign-In / Sign-Up modal (email/password or Google/OAuth; instant `L1` activation with zero OTP/admin gate) preserving return URL + draft intent.
  - `L1+` clicking "Propose Trail Route (GPX/GeoJSON)" → opens route proposal submission directly (no `L2` gate in MVP; `L2` displays only as an optional trusted-contributor badge if earned).
  - `L1`/`L2` `provider` clicking "Post Provider Availability" → displays `L3` Provider Verification prompt (admin approval strictly required); `L3` `provider` unlinked to the accommodation sees "Awaiting accommodation link".
  - Non-`L4` `admin` in Admin Portal sees `notice_verification_queue` as **read-only triage**; "Publish Official Notice" button is disabled/absent unless `verificationTier === 'L4'`.
  - `organiser` UI navigation and profile must contain **zero** expedition-creation or group-roster menus (`FR-VER-03`, `G-10`).

---

## 7. A17 Security Review Checklist (`T-107` / Gate G1)

A17 must verify and sign off on the following security invariants before Gate G1 passes:

- [ ] **Role/Tier Separation (`FR-VER-01`):** Schema, JWT claims, API DTOs, and UI state represent `role` and `verification_tier` as independent fields; updating one never overwrites the other.
- [ ] **Admin != L4 (`FR-VER-07`, `FR-ACC-02`, `G-01`):** Non-`L4` `admin` users are rejected with `HTTP 403` at API and denied by PostgreSQL RLS when attempting to `INSERT` or supersede `access_notices`.
- [ ] **Zero-Friction `L1` & No `L2` Hard Gate:** Email/password and Google/OAuth sign-ups provision `verification_tier = 'L1'` and `account_status = 'active'` immediately (no OTP/admin gate), and `L1+` unlocks all community contributions including route proposals (`FR-ROUTE-05`), while `L2` remains an optional non-blocking badge in schema/enum.
- [ ] **Strict `L3`/`L4` Gating & Launch Bootstrap:** Self-service registration and `/verification-requests` endpoints reject any attempt to request/set `role = 'admin'`, directly grant `L3` without admin approval, or request `verification_tier = 'L4'` with `HTTP 403`; single-admin `L4` launch bootstrap and subsequent dual-admin appointments are atomically logged in `verification_audit_logs`.
- [ ] **Live Revocation Consistency:** `L4` revocation, `L3` provider unlinking, and user `suspended` status take effect immediately via DB-backed RLS helpers and server principal lookup (no stale-JWT grace window for privileged writes).
- [ ] **Provider IDOR Prevention (`FR-AVL-07`):** An `L3` `provider` cannot post `source_type = 'provider'` availability or edit accommodation metadata for any `accommodation_id` not actively linked in `provider_accommodations`.
- [ ] **`withheld_review` Isolation (`FR-POST-07`, `G-04`):** `L0`, `L1`, `L2`, and `L3` principals cannot read raw `withheld_review` posts via public feed, search, media gallery, direct `GET /posts/[id]`, or direct Supabase PostgREST RLS queries.
- [ ] **Append-Only Audit & Availability Ledgers (`FR-VER-09`, `FR-AVL-05`, `NFR-06`):** `UPDATE` and `DELETE` on `verification_audit_logs`, `availability_logs`, and historical `access_notices` are blocked at DB privilege + trigger + RLS layers.
- [ ] **Organiser MVP Scope Isolation (`FR-VER-03`, `G-10`):** Zero expedition, group roster, live GPS tracking, or payment routes exist; `organiser` permissions match `trekker` exactly.
- [ ] **Identity Privacy & No Govt ID (`NFR-04`, `G-09`):** No NID/passport/govt-ID upload fields or storage buckets exist in MVP; `votes` table stores no raw IP addresses; public post/user DTOs omit `email` and `phone`.
- [ ] **New-Account Abuse Controls (`NFR-05`):** Newly verified `L1` accounts (`< 24h`) are subject to tightened daily submission caps and burst rate limits returning `HTTP 429`.
