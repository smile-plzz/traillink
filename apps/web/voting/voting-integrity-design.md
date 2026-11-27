# TrailLink — Anonymous Voting Identity & Abuse-Control Design (`T-109`)

- **Owner:** `A10 (Voting & Integrity)`
- **Task:** `T-109` (Wave 1 Contract Design — Gate G1 Target)
- **Status:** `Ready for Review (A2 / A12 / A17 & Gate G1 Sign-Off)`
- **Last Updated:** `2026-11-27`
- **Target Region:** Bandarban, Bangladesh (bilingual `bn` / `en`, offline-capable PWA)
- **Satisfies:** `FR-VOT-01`–`FR-VOT-09`, `NFR-04`, `NFR-05`, `NFR-06`, `NFR-07`, `NFR-09`, Guardrails `G-01`, `G-06`, `G-07`, `G-08`
- **Aligned Contracts:**
  - [overview.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/architecture/overview.md) (`T-101`)
  - [ADR-001-stack.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/architecture/ADR-001-stack.md) & [ADR-002-offline-sync.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/architecture/ADR-002-offline-sync.md)
  - [erd.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/architecture/erd.md) & [schema-logical.sql](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/db/schema-logical.sql) (`T-102`)
  - [permission-matrix.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/auth/permission-matrix.md) (`T-104`)
  - [trust-policy.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/docs/policy/trust-policy.md) (`T-105` / `POL-TRUST-001`)
  - [offline-sync-contract.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/offline/offline-sync-contract.md) (`T-108`)
  - [localisation-spec.md](file:///C:/Users/ismai/.gemini/antigravity/scratch/traillink/apps/web/i18n/localisation-spec.md) (`T-110`)

---

## 1. Purpose, Core Invariants & Requirement Traceability

TrailLink allows unauthenticated public visitors (`L0`) and authenticated accounts (`L1`–`L4`) to provide lightweight community feedback on published trail reports (`posts`) without creating a login wall (`FR-VOT-01`). Because trekkers in Bangladesh routinely share Carrier-Grade NAT (CGNAT) mobile IPs, household Wi-Fi, or para hotspots, **IP addresses MUST NEVER be used as voter identity or stored permanently**.

### 1.1 Non-Negotiable Design Invariants

1. **Zero IP-as-Identity (`FR-VOT-02`, `NFR-04`, `G-06`):** Public (`L0`) voting identity is an opaque, server-signed token (`anonymous_voting_id`), stored server-side solely as a keyed HMAC-SHA256 digest. Changing IP addresses does not create a new voting identity, and multiple trekkers sharing one CGNAT IP retain independent identities.
2. **Zero Raw IP Persistence (`NFR-04`, `G-06`):** `vote_identities`, `votes`, `vote_anomaly_events`, and structured application logs contain **no raw IP address columns**. Network burst detection uses ephemeral rotating-salt hashes in short-lived rate-limit memory/KV only.
3. **One Active Vote Per Identity Per Post (`FR-VOT-03`):** Enforced at API and PostgreSQL partial unique indexes (`uq_votes_active_user_post`, `uq_votes_active_anon_post`), supporting category switching and clean withdrawal (`is_active = FALSE`).
4. **Strict Freeze on Non-`published` Items (`FR-VOT-09`, `POL-TRUST-001` §4.1):** Voting is permitted **only** when `posts.moderation_status = 'published'`. Any post in `withheld_review`, `under_review`, `flagged`, `restricted`, `hidden`, `removed`, or `archived` rejects votes (`HTTP 403` / `409`) and removes voting controls from the UI.
5. **Official Beats Popular (`G-01`, `G-07`, `FR-VOT-06`):** Vote counts are strictly community feedback on `posts`. No vote count, ratio, or `corroborate` total can ever mutate `access_notices`, `destinations`, `geo_suggestions`, or `officially_verified` status.
6. **Offline-Safe & Idempotent (`FR-VOT-07`, `G-08`, `NFR-06`):** Offline votes queue in IndexedDB with client-generated UUIDv4 `idempotency_key` values and replay safely without double-counting.

### 1.2 Requirement Traceability Matrix

| Requirement / Guardrail       | Design Mechanism                                                                                                                                  | Section        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `FR-VOT-01`, `NFR-07`         | `L0` zero-login voting UI/API; WCAG 2.1 AA bilingual controls (`44x44px`, `aria-pressed`, keyboard nav)                                           | §2.6, §3.1, §7 |
| `FR-VOT-02`, `NFR-04`, `G-06` | `HttpOnly; SameSite=Lax` signed cookie + IndexedDB offline continuity handle + server HMAC-SHA256 digest; zero raw IP storage                     | §2.1–§2.5      |
| `FR-VOT-03`, `NFR-06`         | `vote_identities` XOR (`user_id` vs `anonymous_voting_id`), partial unique active indexes, category switch, soft withdrawal (`is_active = FALSE`) | §3.2–§3.4      |
| `FR-VOT-04`                   | Vote summary DTO splitting `authenticated_votes` (`L1+`) vs `anonymous_votes` (`L0`) per category                                                 | §3.6, §7.2     |
| `FR-VOT-05`, `NFR-05`         | Multi-layer token-bucket rate limits per identity + coarse rotating-salt `/24` burst detection + `HTTP 429` (`Retry-After`)                       | §4.1–§4.3      |
| `FR-VOT-06`, `G-01`, `G-07`   | Zero DB triggers/paths from `votes` to `access_notices` or `destinations`; `L4`-only official notice boundary                                     | §5             |
| `FR-VOT-07`, `G-08`           | IndexedDB `sync_queue` with `idempotency_key`, optimistic UI, `401`/`409`/`428`/`429` reconnect handling                                          | §6             |
| `FR-VOT-08`                   | Conditional Turnstile challenge on spikes + `vote_anomaly_events` append-only telemetry + admin review/block workflow                             | §4.4–§4.6      |
| `FR-VOT-09`                   | Server + RLS + UI freeze when `posts.moderation_status <> 'published'`                                                                            | §3.5           |

---

## 2. Anonymous Voting Identity (`anonymous_voting_id`) & Privacy Architecture

### 2.1 Why IP Address Is Rejected as Voter Identity

In Bandarban and across Bangladesh mobile networks (Grameenphone, Robi, Banglalink, Teletalk):

- Hundreds or thousands of unrelated trekkers share a small pool of CGNAT IPv4 egress addresses. Using IP-as-identity would cause one trekker's vote to silently overwrite or block another trekker's vote.
- Conversely, a trekker moving from town 4G to para Wi-Fi changes IP mid-trip; IP-based tracking would erroneously allow duplicate voting while leaking sensitive location/network history if stored.

Therefore, **IP address is strictly excluded from `vote_identities` and `votes`**, and **raw IPs are never written to PostgreSQL or application logs**.

### 2.2 Dual-Layer Token Lifecycle (Online Cookie + Offline Continuity Handle)

Because TrailLink is an offline-capable PWA (`ADR-002`), an `L0` visitor may save a destination pack while online, hike into a zero-signal corridor, and cast their first-ever vote offline before any prior `POST /votes` request has reached the server. The identity design handles both online-first and offline-first flows cleanly:

```text
[Browser: L0 Visitor]
   │
   ├──(Online Visit / First Vote)──▶ Server issues HttpOnly, Secure, SameSite=Lax cookie:
   │                                 `tl_anon_vid = v1.<token_uuid>.<hmac_sig>`
   │                                 (signed with VOTING_TOKEN_SIGNING_SECRET)
   │
   ├──(Offline Before Cookie Issued)▶ Client generates UUIDv4 `anonymous_voting_id` handle in
   │                                 IndexedDB (`traillink_offline_v1.app_preferences`),
   │                                 sent on sync in `vote_cast` payload / `X-Anonymous-Voter-Handle`
   │                                 ONLY when `tl_anon_vid` cookie is absent.
   │                                 Server mints/binds canonical `tl_anon_vid` cookie on first sync.
   │
   ▼
[Server: /apps/web/server/voting]
   │  Verifies cookie HMAC signature (or validates offline UUIDv4 handle on first mint)
   │  Computes non-reversible DB key:
   │     `anon_digest = HMAC-SHA256(VOTING_HMAC_SECRET, raw_token_uuid)`
   │  Upserts `vote_identities (identity_type = 'anonymous_visitor', anonymous_voting_id = anon_digest)`
   ▼
[PostgreSQL: vote_identities & votes]
   Stores ONLY `anon_digest` (64-char hex / base64url). Never stores raw token or raw IP.
```

#### Token & Cookie Specifications

| Attribute             | Value / Rule                                                                                                                                        | Rationale                                                                                                                                                                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cookie Name**       | `tl_anon_vid`                                                                                                                                       | Dedicated voting cookie; independent of Supabase auth session cookies.                                                                                                                                                                               |
| **Cookie Format**     | `v1.<uuid_v4>.<base64url_hmac_sha256>`                                                                                                              | Versioned (`v1`) so keys/formats can rotate cleanly.                                                                                                                                                                                                 |
| **Signing Secret**    | `VOTING_TOKEN_SIGNING_SECRET` (server env, 256-bit+)                                                                                                | Prevents forged or arbitrarily enumerated client token IDs (`token_uuid` cannot be spoofed without valid signature).                                                                                                                                 |
| **Cookie Flags**      | `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=15552000` (180 days, sliding refresh)                                                              | `HttpOnly` blocks XSS exfiltration; `SameSite=Lax` mitigates CSRF; `Secure` required outside `localhost`.                                                                                                                                            |
| **DB Storage Secret** | `VOTING_HMAC_SECRET` (separate server env secret from signing key)                                                                                  | `anonymous_voting_id = "hmac_v1:" + hex(HMAC-SHA256(VOTING_HMAC_SECRET, token_uuid))`. Even full DB read access cannot recover the browser cookie value.                                                                                             |
| **Offline Bootstrap** | `POST /api/v1/voting/identity` (optional lightweight prefetch during "Save for Offline") + IndexedDB `app_preferences.anonymous_voting_id` fallback | Ensures `tl_anon_vid` is normally already set when saving an offline pack; if missing, the client UUIDv4 handle is accepted **once** to mint a bound `tl_anon_vid` cookie without allowing arbitrary multi-identity rotation (rate-limited, see §4). |

### 2.3 Protection Against Client-Side Token Tampering & Churn

- An attacker deleting cookies or minting random client `anonymous_voting_id` UUIDs to simulate 500 voters triggers **new-identity velocity & `/24` subnet burst anomaly checks** (§4.2–§4.4), stepping up to a Cloudflare Turnstile challenge (`HTTP 428`) and logging `burst_spike_detected`.
- A forged `tl_anon_vid` cookie with an invalid HMAC signature is **rejected immediately** (`HTTP 400 INVALID_VOTER_TOKEN` / cleared cookie) and never trusted as a valid identity.
- On authenticated endpoints (`L1+` session present), the server **ignores** `tl_anon_vid` and binds the vote strictly to `auth.uid()` (`identity_type = 'authenticated_user'`).

### 2.4 `L0` to `L1+` Account Transition Rules

- When an `L0` visitor creates or signs into an `L1+` account, future votes are recorded under `user_id` (`identity_type = 'authenticated_user'`).
- **No Retroactive Deanonymization:** Existing `anonymous_visitor` votes cast while `L0` are **not** silently merged into `user_id`. Keeping them separate preserves `L0` privacy and prevents confusion over historical `authenticated_votes` vs `anonymous_votes` breakdowns (`FR-VOT-04`).
- **Client UX Continuity:** If a logged-in user previously cast an `L0` vote on `post_id` in the same browser session before signing in, the UI highlights their current authenticated state (`viewer_vote` from `user_id`) and does not restrict them from casting their `L1+` vote once per `user_id`.

### 2.5 Privacy & Logging Hygiene (`NFR-04`, `NFR-09`)

- **Database:** Neither `vote_identities`, `votes`, nor `vote_anomaly_events` may contain `ip`, `ip_address`, `user_agent`, `email`, or `phone` columns (verified in `db/schema-logical.sql` lines 601–685).
- **Structured Logs:** Route handlers log `{ request_id, route, status, actor_tier, vote_identity_prefix_8chars, post_id, vote_category, latency_ms }` and **must strip** `Cookie` headers, raw `tl_anon_vid`, `X-Forwarded-For`, `CF-Connecting-IP`, and `X-Real-IP`.
- **Public DTOs:** Public vote summary responses never return `vote_identity_id`, `anonymous_voting_id`, or `user_id` lists of voters — only aggregate counts and the caller's own `viewer_vote`.

### 2.6 Accessibility (`NFR-07` — WCAG 2.1 AA in `en` & `bn`)

Voting controls in `/apps/web/voting` must satisfy WCAG 2.1 AA across 360px+ mobile viewports:

- **Touch Targets:** Minimum `44x44px` hit area per vote button (`useful`, `not_useful`, `corroborate`, `outdated`) with clear spacing (`>= 8px`) to prevent mis-taps on trails.
- **Semantic Controls:** Native `<button type="button" aria-pressed={isSelected}>` inside a `role="group"` labelled with the post's short context (`aria-label` in active `en` or `bn` locale from `apps/web/i18n/localisation-spec.md`).
- **Screen-Reader Status Announcements:** Live region (`aria-live="polite"`) announces vote confirmation, withdrawal, offline queue status (`voting.queued_offline`), cooldown (`voting.rate_limited_notice`), or frozen state (`voting.frozen_moderated_item`) in both `en` and `bn` (`Noto Sans Bengali`).
- **Non-Color Indicators:** Active vote selection and `authenticated` vs `anonymous` breakdown pills pair color with icon + text/numeric label (never color-only).

---

## 3. Voting Semantics, Categories & State Lifecycle (`FR-VOT-01`..`06`, `FR-VOT-09`)

### 3.1 Eligible Target Entities

- **MVP Target Scope:** Community posts (`public.posts`, `target_type = 'post'`).
- **Excluded Targets:** Official `access_notices` (`G-01` — cannot be voted on directly; `L1+` users use `access_notice_alerts`), canonical `destinations` (`G-07`), and `availability_updates` (which use dual-source chronological comparison per `G-05`).

### 3.2 Canonical Voting Categories

Aligned 1:1 with `db/schema-logical.sql` (`CHECK (vote_category IN ('useful', 'not_useful', 'corroborate', 'outdated'))`) and `apps/web/i18n/localisation-spec.md`:

| `vote_category` Enum | Semantic Meaning                                                                   | UI Label (`en`)       | UI Label (`bn` — for A14 confirmation) |
| -------------------- | ---------------------------------------------------------------------------------- | --------------------- | -------------------------------------- |
| `useful`             | Report is helpful, clear, and actionable for trek planning (`FR-VOT-01` `helpful`) | `Useful`              | `সহায়ক`                                |
| `not_useful`         | Report is vague, off-topic, or unhelpful                                           | `Not useful`          | `সহায়ক নয়`                             |
| `corroborate`        | Voter independently observed consistent conditions (`FR-VOT-01` `confirm`)         | `Confirm / Same here` | `সমর্থন / একই অভিজ্ঞতা`                  |
| `outdated`           | Conditions have changed since `observed_at` (`FR-VOT-01` `outdated`)               | `Outdated`            | `পুরোনো তথ্য`                            |

### 3.3 Single Active Vote, Changing & Withdrawal Semantics (`FR-VOT-03`)

Each voter identity (`user_id` for `L1+`, or `anonymous_voting_id` HMAC digest for `L0`) may hold **at most one active vote** (`is_active = TRUE`) per `post_id`.

| Operation                         | Prior State for `(identity, post_id)`              | Request                                                                         | Resulting DB State (`public.votes`)                                                                 | Timestamps Updated                                                   | HTTP Status                                     |
| --------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------- |
| **Cast new vote**                 | None (`is_active = TRUE` row absent)               | `vote_category = 'useful'`, `action = 'cast'`                                   | Inserts row with `is_active = TRUE`, `retracted_at = NULL`                                          | `created_at = now()`, `updated_at = now()`                           | `201 Created`                                   |
| **Change category**               | Active row (`useful`)                              | `vote_category = 'outdated'`, `action = 'cast'`                                 | Updates active row `vote_category = 'outdated'`, `idempotency_key = new_key`                        | `created_at` preserved; `updated_at = now()`                         | `200 OK`                                        |
| **Withdraw (explicit or toggle)** | Active row (`useful`)                              | `action = 'withdraw'` OR toggle click on `'useful'` with new `idempotency_key`  | Updates active row `is_active = FALSE`, `retracted_at = now()`, `idempotency_key = new_key`         | `created_at` preserved; `updated_at = now()`, `retracted_at = now()` | `200 OK`                                        |
| **Re-vote after withdrawal**      | Inactive row (`is_active = FALSE`)                 | `vote_category = 'corroborate'`, `action = 'cast'`                              | Inserts new active row (`is_active = TRUE`) — partial unique index permits historical inactive rows | New row `created_at = now()`, `updated_at = now()`                   | `201 Created`                                   |
| **Idempotent retry**              | Row matching `(vote_identity_id, idempotency_key)` | Exact same payload + same `idempotency_key`                                     | **No mutation**; returns stored outcome + fresh tally                                               | Unchanged                                                            | `200 OK`                                        |
| **Idempotency key collision**     | Row matching `(vote_identity_id, idempotency_key)` | **Different** `post_id`/`vote_category`/`is_active` with same `idempotency_key` | **Rejected** (prevents silent corruption)                                                           | Unchanged                                                            | `409 Conflict` (`IDEMPOTENCY_PAYLOAD_MISMATCH`) |

- **No Hard `DELETE`:** Physical `DELETE` on `public.votes` is denied by RLS (`permission-matrix.md` §6.1). Retraction always transitions `is_active = FALSE` + sets `retracted_at`, preserving auditability and `created_at` / `updated_at` history.

### 3.4 Vote State Machine

```text
   [No Active Vote]
         │
         │ cast(category, idempotency_key)
         ▼
   [Active Vote: is_active = TRUE] ◄───┐
         │                             │
         ├── cast(different_category) ─┘ (updates vote_category + updated_at)
         │
         │ withdraw() / toggle_same_category(new_idempotency_key)
         ▼
   [Withdrawn: is_active = FALSE, retracted_at = now()]
         │
         │ cast(category, new_idempotency_key)
         └──────────────────────────────────────▶ [New Active Row: is_active = TRUE]
```

### 3.5 Voting Freeze on Non-`published` Posts (`FR-VOT-09`, `POL-TRUST-001` §4.1)

Voting is **strictly gated** on `posts.moderation_status = 'published'`:

| `posts.moderation_status`             | Voting Allowed? | Server Response                                                                  | UI Behavior                                                                                          |
| ------------------------------------- | --------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `published`                           | **Yes**         | `200` / `201` (subject to rate limits)                                           | Active vote buttons rendered (`useful`, `not_useful`, `corroborate`, `outdated`).                    |
| `withheld_review` / `under_review`    | **No (Frozen)** | `404` (public isolation per `G-04`) or `403/409 VOTING_FROZEN_ON_MODERATED_ITEM` | Post hidden from `L0`–`L3`; voting controls absent.                                                  |
| `restricted` (`redacted` safety note) | **No (Frozen)** | `409 VOTING_FROZEN_ON_MODERATED_ITEM`                                            | Sanitized safety summary renders without vote buttons; displays frozen notice.                       |
| `flagged`                             | **No (Frozen)** | `409 VOTING_FROZEN_ON_MODERATED_ITEM`                                            | Vote buttons disabled/removed with `"Voting paused during review"` (`voting.frozen_moderated_item`). |
| `hidden` / `removed` / `archived`     | **No (Frozen)** | `409` / `404` `VOTING_FROZEN_ON_MODERATED_ITEM`                                  | Post hidden or tombstone shown; voting controls removed.                                             |

> **Policy Alignment Note:** `POL-TRUST-001` §4.1 notes that a `flagged` post may optionally allow voting during a non-safety dispute or freeze upon escalation. For Release 1 MVP safety simplicity and strict alignment with `FR-VOT-09` (_"Attempting to vote on a non-`published` post returns HTTP 403/409 and removes voting controls from UI"_), TrailLink enforces `moderation_status === 'published'` as the single unambiguous gate at API, RLS, and UI layers.

### 3.6 Transparent Breakdown (`FR-VOT-04`)

Vote summary payloads expose both aggregate totals and tier-origin transparency (`authenticated_votes` vs `anonymous_votes`) without exposing any voter identities:

```json
{
  "post_id": "uuid",
  "voting_enabled": true,
  "moderation_status": "published",
  "counts": {
    "useful": { "total": 14, "authenticated": 6, "anonymous": 8 },
    "not_useful": { "total": 1, "authenticated": 0, "anonymous": 1 },
    "corroborate": { "total": 5, "authenticated": 3, "anonymous": 2 },
    "outdated": { "total": 2, "authenticated": 1, "anonymous": 1 }
  },
  "total_votes": 22,
  "viewer_vote": {
    "vote_category": "useful",
    "is_active": true,
    "updated_at": "2026-11-27T08:15:00Z"
  },
  "integrity_flags": {
    "under_burst_review": false
  }
}
```

- **UI Presentation (`localisation-spec.md` §8):** Renders primary total count plus subtle secondary breakdown (`"{auth} verified · {anon} public"` / `"{auth} যাচাইকৃত · {anon} সাধারণ"`), so `L0` feedback is never hidden while `L1+` corroboration remains transparent.

---

## 4. Anti-Abuse, Rate Limiting & Anomaly Detection (`FR-VOT-05`, `FR-VOT-08`, `NFR-05`)

Because `L0` voting requires zero login, abuse controls must resist bots, cookie-clearing spam, and coordinated brigading **without** blocking legitimate trekkers sharing Bangladesh CGNAT or para Wi-Fi networks.

### 4.1 Token-Bucket Rate Limits (Per Identity & Per Target)

Implemented via the `/apps/web/server` distributed rate-limiter interface (`ADR-001` §5.3: Redis / Vercel KV in production, atomic PostgreSQL/in-memory adapter in local/CI):

| Scope Key                                                                          | Algorithm                        | Burst Capacity                                              | Sustained Refill / Cap                                                              | Action When Exceeded                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Per `vote_identity_id` (Global)**                                                | Token Bucket                     | `10` tokens                                                 | `+1` token / `6s` (max `10/min`); daily cap `150 / 24h` (`L0`), `300 / 24h` (`L1+`) | `HTTP 429` + `Retry-After` + log `velocity_limit_exceeded`                                                   |
| **Per `(vote_identity_id, post_id)` Toggle Cooldown**                              | Sliding Window                   | `5` mutations                                               | `5` state changes per `10 min` on the same post                                     | `HTTP 429` + `Retry-After` (blocks rapid flip-flop spam; allows 1–2 accidental mis-click fixes)              |
| **Per `L0` Cookie Mint (`POST /voting/identity` or first `offline_voter_handle`)** | Token Bucket + Subnet Soft Guard | `3` new tokens / min per browser session; soft subnet check | Triggers conditional Turnstile if `/24` mint burst exceeds threshold                | `HTTP 428` Challenge on suspicious mint spike; `429` on extreme flood                                        |
| **Per-Target Post Velocity Monitor (`post_id`)**                                   | Tumbling 5-min Window            | N/A (does **not** hard-block legitimate voters!)            | `>= 25` `L0` votes in `5 min` OR `>= 50` in `15 min` on a single post               | Emits `burst_spike_detected` + activates **Conditional Challenge** on that post for `L0` voters for `30 min` |

> **All `HTTP 429` responses** include standard `Retry-After` (seconds), `X-RateLimit-Remaining`, and structured JSON error `{ "code": "RATE_LIMIT_EXCEEDED", "retry_after_seconds": <n> }` so `A6` UI cooldown toasts and `A13` offline sync backoff operate deterministically.

### 4.2 Coarse Subnet Burst Thresholds (CGNAT-Safe Design)

To detect botnets rotating cookies from a single VPS or local Wi-Fi without penalizing shared mobile-carrier CGNAT trekkers:

1. **Ephemeral Subnet Signal Hashing:**
   - At request time in memory/edge middleware, extract coarse network prefix only: `/24` for IPv4, `/48` for IPv6 (never `/32` or `/128` host address).
   - Compute `ephemeral_signal_hash = HMAC-SHA256(ROTATING_SUBNET_SALT_1H, coarse_prefix)`.
   - `ROTATING_SUBNET_SALT_1H` rotates automatically every 1 hour (derived from a server secret + UTC hour bucket or ephemeral KV secret) and is **never** persisted across days, making long-term IP correlation mathematically infeasible.
2. **Graduated Response (Never Blanket-Ban CGNAT):**
   - **Normal Traffic (`< 40` `L0` votes / 5 min from one `/24`):** Allowed with zero friction.
   - **Concentrated Single-Post Subnet Spike (`>= 15` distinct new `L0` tokens from the same `/24` voting on the _same_ `post_id` within `5 min`, OR `>= 60` total `L0` votes / 5 min from one `/24`):**
     - **Do NOT return 429 to everyone on the carrier!**
     - Require **Conditional Challenge (Turnstile)** for unverified `L0` tokens matching that burst window (`HTTP 428 CHALLENGE_REQUIRED`).
     - Log `burst_spike_detected` to `vote_anomaly_events` with `ephemeral_signal_hash` and aggregated counts.
   - **Extreme Flood (`>= 300` unchallenged requests / min from one `/24`):**
     - Apply protective `HTTP 429` throttle _only_ to requests lacking both an `L1+` session and a valid `tl_vote_clearance` challenge cookie. Authenticated `L1+` trekkers and human trekkers who pass Turnstile once remain unaffected.

### 4.3 Bot & Automation Detection Signals

The voting risk evaluator computes a deterministic, non-blocking-first risk score from request signals (none of which are stored raw in Postgres):

- **Malformed / Missing Token Hygiene:** Invalid HMAC on `tl_anon_vid`, missing `Origin`/`Referer` parity on browser POSTs, or non-UUIDv4 `idempotency_key`.
- **Zero-Dwell / Token-Churning:** Brand-new `anonymous_voting_id` created `< 2 seconds` prior to voting across `>= 5` requests in the same `/24` window.
- **`duplicate_replay_storm`:** Client sends `> 10` rapid vote requests for the same `(vote_identity_id, post_id)` with distinct `idempotency_key`s within `30 seconds`, or replays an already-settled `idempotency_key` `> 20` times.
- **Category Skew Spike:** `>= 20` `L0` votes on a single post in `10 minutes` with `> 90%` concentrated on one category (`outdated` or `not_useful` brigading attempt) while `L1+` votes diverge.

### 4.4 Conditional CAPTCHA / Turnstile Challenge

- **Default Experience:** Zero CAPTCHA for `L0` and `L1+` users.
- **Trigger Conditions (Any):**
  1. Target `post_id` is currently in `burst_spike` protection mode (for `L0` requests without clearance).
  2. Caller's `/24` `ephemeral_signal_hash` crossed the coarse subnet burst threshold.
  3. Caller's `vote_identity_id` hit `> 80%` of its burst rate-limit or exhibited token-churning (`< 2s` age + burst).
- **Protocol Flow:**
  1. Server responds `HTTP 428 Precondition Required` with `{ "code": "CHALLENGE_REQUIRED", "provider": "turnstile", "site_key": "..." }`.
  2. Client renders accessible inline Turnstile widget (bilingual `en`/`bn` prompt) and re-submits vote with `challenge_token` (or calls `POST /api/v1/voting/challenge`).
  3. Server verifies `challenge_token` via Turnstile `siteverify` API and sets a short-lived signed `HttpOnly` cookie `tl_vote_clearance` (valid `20 minutes`, scoped to the `vote_identity_id` HMAC digest so bots cannot share one clearance across 1,000 fake identities).
  4. Legitimate trekkers on shared rural Wi-Fi or CGNAT solve the challenge **at most once per 20 minutes**, even if voting on multiple posts.

### 4.5 Privacy-Preserving Telemetry (`vote_anomaly_events`)

Aligned with `db/schema-logical.sql` lines 666–690 (`vote_anomaly_events` is append-only via `trg_vote_anomaly_events_append_only`):

| Column                  | Populated Value                                                                                                                             | Privacy Guarantee                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `post_id`               | Target post UUID (nullable for global mint floods)                                                                                          | Public entity reference only                                             |
| `vote_identity_id`      | FK to `vote_identities.id` (nullable if rejected before mint)                                                                               | References HMAC digest, never raw token                                  |
| `signal_type`           | `'velocity_limit_exceeded' \| 'burst_spike_detected' \| 'duplicate_replay_storm' \| 'blocked_identity_attempt'`                             | Enumerated telemetry signal                                              |
| `ephemeral_signal_hash` | `HMAC-SHA256(ROTATING_SUBNET_SALT_1H, prefix)` or `NULL`                                                                                    | Non-reversible, 1h rotating salt; zero raw IP                            |
| `event_metadata`        | `{ "window_sec": 300, "observed_count": 28, "distinct_identities": 19, "category_skew": "outdated", "action_taken": "challenge_required" }` | Strictly numeric/enum aggregates; zero PII/headers                       |
| `created_at`            | Server `now()`                                                                                                                              | Subject to Gate G1 retention schedule (recommended 30 days purge/rollup) |

### 4.6 Admin Review Queue & Moderation Actions (`FR-VOT-08`)

- **Automatic Review Flagging:** If a `post_id` accumulates `>= 2` `burst_spike_detected` events within `30 minutes` (or `>= 25` challenged/blocked `L0` attempts), the backend:
  1. Inserts/updates a review item in the Admin Integrity Queue (surfacing `post_id`, `authenticated_votes` vs `anonymous_votes` breakdown, and `vote_anomaly_events` summary — never any raw IP).
  2. Optionally marks `integrity_flags.under_burst_review = true` (and if severe brigading persists, transitions `posts.moderation_status = 'flagged'` via `moderation_actions`, which freezes voting per §3.5 until admin review).
- **Admin Capabilities (`role = 'admin'`, `permission-matrix.md` §2.2):**
  - Inspect `vote_anomaly_events` timeline per post or identity.
  - Block an abusive `vote_identity_id`: sets `vote_identities.is_blocked = TRUE`, `block_reason = '...'`, and writes an immutable `audit_logs` / `moderation_actions` entry. Subsequent votes from that blocked identity fail with `HTTP 403 VOTER_IDENTITY_BLOCKED` and emit `blocked_identity_attempt`.
  - Dismiss false-positive burst alert (e.g., legitimate trail event where many real trekkers passed Turnstile) and restore `published` state if `flagged`.
  - **Strict Prohibition:** Admins **cannot** manually edit or fabricate individual user votes (`votes` rows remain traceable to voter actions, and `vote_anomaly_events` is append-only).

---

## 5. Guardrail Separation & Trust Boundaries (`G-01`, `G-07`, `FR-VOT-06`, `FR-VOT-09`)

1. **Zero Effect on Official Access Notices (`G-01`, `FR-VOT-06`, `FR-ACC-05`):**
   - `apps/web/voting` and `/apps/web/server/voting` have **zero write imports or DB privileges** on `access_notices` or `notice_verification_queue`.
   - Even `1,000+` `useful` or `corroborate` votes on a post claiming a `closed` destination is `"open"` leave `access_notices.official_access_status = 'closed'` and `verification_label = 'officially_verified'` 100% untouched.
   - PostgreSQL RLS enforces `access_notices` writes exclusively for `L4` verified actors (`auth_is_l4_verifier()`), independent of any vote tally.
2. **Zero Effect on Canonical Geography (`G-07`):**
   - Votes attach solely to `posts.id`, never to `destinations`, `routes`, or `destination_suggestions`.
3. **Corroboration Label Boundary (`POL-TRUST-001` §2.1 & §9 #5):**
   - Per `trust-policy.md`, `community_corroborated` status requires `>= 2` independent `L1+` trekker reports (or moderator confirmation). `L0` anonymous `corroborate` votes are displayed as community feedback (`"Confirm / Same here"`) and **never** automatically promote a post's verification label or an official notice.
   - Any UI displaying vote counts next to a post MUST also display the persistent reminder (`voting.notice_isolation_note` from `localisation-spec.md`): _"Votes highlight helpful reports and never alter official access notices."_

---

## 6. Offline Voting Queueing & Reconnect Resolution (`FR-VOT-07`, `ADR-002`, `G-08`)

Trekkers frequently browse saved destination packs offline and tap `Useful` / `Outdated` / `Confirm` while out of cellular coverage.

### 6.1 IndexedDB Queue Schema (`traillink_offline_v1`)

Aligned with `ADR-002` §2.1 & §2.4 and `offline-sync-contract.md` (`T-108` §2.2 & §4.2):

- **`app_preferences` store:**
  - Persists `anonymous_voting_id` (client UUIDv4 continuity handle, never LRU-evicted per `T-108` §6.3) alongside `locale` and `data_saver_mode`.
- **`sync_queue` store (shared queue filtered by `operation = 'vote_cast'`):**
  ```ts
  interface OfflineVoteQueuePayload {
    post_id: string;
    vote_category: 'useful' | 'not_useful' | 'corroborate' | 'outdated';
    is_active: boolean; // true = cast/update, false = withdraw
    anonymous_voting_id?: string; // sent ONLY if HttpOnly tl_anon_vid cookie is absent
    idempotency_key: string; // UUIDv4 generated at tap time
  }
  ```
  Each `SyncQueueItem<OfflineVoteQueuePayload>` carries `queue_id`, `operation: 'vote_cast'`, `target_id: post_id`, `actor_hint: { user_id, anonymous_voting_id }`, `payload_sha256`, `status` (`'queued' | 'syncing' | 'synced' | 'failed_auth' | 'failed_conflict' | 'failed_validation' | 'failed_forbidden' | 'failed_retry_exhausted'`), `attempt_count`, and `next_retry_at` (`T-108` §4.2).

### 6.2 Local Optimistic State & Pre-Sync Coalescing

1. **Immediate Local Feedback:** When offline, tapping `Useful` writes the `SyncQueueItem` (`operation: 'vote_cast'`) to `sync_queue` and updates the local cached view projection so the UI immediately reflects the selected button + `"Queued offline — will sync when online"` (`voting.queued_offline`) and adjusts the local cached count preview without claiming server confirmation.
2. **Safe Pre-Sync Coalescing (Optional Optimization):** While items for the same `post_id` are still in `'queued'` state (never transmitted yet), if the user taps `Useful` then immediately switches to `Outdated` offline, the client may replace the un-sent `'queued'` item (generating a fresh `idempotency_key` if mutating the payload, per `T-108` §4.2). **Once an item enters `'syncing'`**, its `idempotency_key` and payload are **immutable** across all retries.
3. **Strict Auth Mode Isolation:** If the user was signed in (`L1+`) when queuing (`actor_hint.user_id !== null`), the sync engine **must never** silently fall back to `anonymous` mode if their session expired (`FR-OFF-08`).

### 6.3 Reconnect Replay & Error Resolution Matrix

Triggered automatically on `window.addEventListener('online')`, app focus/visibility return, and manual `"Sync Now"` (`T-108` §4.3 & §5.1):

| Server Response on Replay                     | Meaning                                                                                                              | Sync Engine & UI Action                                                                                                                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `200 OK` / `201 Created`                      | Vote applied OR idempotency replay matched existing stored vote                                                      | Mark queue item `synced`, reconcile local cached vote counts & `viewer_vote`, persist `tl_anon_vid` cookie if newly issued.                                                                                                                                   |
| `401 Unauthorized`                            | `L1+` session expired while offline (`FR-OFF-08`)                                                                    | Set status = `failed_auth`; preserve item in `sync_queue`; prompt user to sign back in, then automatically reset to `queued` with **same** `idempotency_key`.                                                                                                 |
| `403` / `409 VOTING_FROZEN_ON_MODERATED_ITEM` | Post transitioned to `withheld_review` / `hidden` / `removed` / `flagged` / `restricted` while offline (`FR-VOT-09`) | Mark `failed_conflict` (terminal for this vote), remove optimistic vote pill from local UI, and surface bilingual notice (`T-108` §5.1).                                                                                                                      |
| `409 IDEMPOTENCY_PAYLOAD_MISMATCH`            | Same `idempotency_key` reused with mismatched payload                                                                | Mark `failed_conflict`; surface `"Review & Resubmit as New"` (generates new UUIDv4 `idempotency_key`) or `"Discard"`.                                                                                                                                         |
| `428 CHALLENGE_REQUIRED`                      | Reconnect hit a post/subnet burst spike requiring Turnstile                                                          | Pause item (surfaced in Queue Drawer as needing verification, e.g., `failed_forbidden` / `challenge_required` subcode); prompt user once online to complete Turnstile, obtain `tl_vote_clearance`, and reset to `queued` with the **same** `idempotency_key`. |
| `429 RATE_LIMIT_EXCEEDED`                     | Per-identity velocity limit hit during bulk offline drain                                                            | Keep `queued`; schedule `next_retry_at = now + max(Retry-After, jitteredDelay)`. Sync engine paces queued vote replays (`150ms–300ms` spacing) to avoid self-inflicted bursts on reconnect.                                                                   |
| `5xx` / Network Error                         | Flaky 3G/4G drop on trail descent                                                                                    | Keep `queued`; increment `attempt_count`, retry with `T-108` §4.3 exponential backoff + jitter (`5s`..`15m`) using the **exact same `idempotency_key`**.                                                                                                      |

---

## 7. API & TypeScript Service Contracts (For `T-103` OpenAPI & Wave 3)

### 7.1 Endpoints

1. `POST /api/v1/votes` (with optional REST alias `POST /api/v1/posts/{postId}/votes`) — Cast, switch, or withdraw active vote (`L0` + `L1+`), also invoked via `POST /api/v1/sync` (`operation: 'vote_cast'`).
   - **Headers:** Optional `Cookie: tl_anon_vid=...` (for `L0`), optional `X-Anonymous-Voter-Handle: <uuid>` (or `anonymous_voting_id` in body when cookie absent), optional `X-Turnstile-Token: <token>`.
   - **Body:** `{ "post_id": "<uuid>", "vote_category": "useful" | "not_useful" | "corroborate" | "outdated", "is_active": true | false, "anonymous_voting_id"?: "<uuid>", "idempotency_key": "<uuid_v4>" }`
   - **Responses:** `200` / `201` (`VoteSummaryDTO` + `Set-Cookie: tl_anon_vid=...` if newly minted), `400`, `401` (if expired auth header sent), `403` (`VOTER_IDENTITY_BLOCKED` / `VOTING_FROZEN_ON_MODERATED_ITEM`), `404` (if post missing or `withheld_review`), `409` (`VOTING_FROZEN_ON_MODERATED_ITEM` / `IDEMPOTENCY_PAYLOAD_MISMATCH`), `422`, `428` (`CHALLENGE_REQUIRED`), `429` (`RATE_LIMIT_EXCEEDED` + `Retry-After`).
2. `DELETE /api/v1/posts/{postId}/votes` — Convenience REST alias for `is_active: false` withdrawal (requires `idempotency_key` in query/header/body; transitions `is_active = FALSE` without hard row deletion).
3. `GET /api/v1/posts/{postId}/votes/summary` — Public vote counts split by `authenticated` vs `anonymous` + caller's `viewer_vote` (`L0`–`L4`). Returns `404` if post is `withheld_review` (`G-04`).
4. `POST /api/v1/voting/identity` — Optional lightweight `L0` cookie bootstrap called during `"Save for Offline"` so `tl_anon_vid` is already `HttpOnly`-persisted prior to entering zero-signal zones.
5. `POST /api/v1/voting/challenge` — Verifies Turnstile token and sets `tl_vote_clearance` cookie.
6. `GET /api/v1/admin/voting/anomalies` — `admin`-only (`permission-matrix.md` §2.2) paginated feed of `vote_anomaly_events` and burst-flagged posts (zero raw IPs).
7. `POST /api/v1/admin/voting/identities/{voteIdentityId}/block` — `admin`-only block/unblock action with mandatory `reason`, updating `vote_identities.is_blocked` and appending to `audit_logs`.

### 7.2 Shared TypeScript Domain Types (`/apps/web/voting/types.ts` Preview)

```ts
export type VoteCategory = 'useful' | 'not_useful' | 'corroborate' | 'outdated';

export interface VoteMutationRequest {
  post_id: string;
  vote_category: VoteCategory;
  is_active: boolean; // true = cast/update, false = withdraw
  anonymous_voting_id?: string; // offline fallback when HttpOnly cookie absent
  idempotency_key: string; // UUIDv4
}

export interface CategoryVoteBreakdown {
  total: number;
  authenticated: number;
  anonymous: number;
}

export interface VoteSummaryDTO {
  post_id: string;
  voting_enabled: boolean;
  moderation_status: string;
  counts: Record<VoteCategory, CategoryVoteBreakdown>;
  total_votes: number;
  viewer_vote: {
    vote_category: VoteCategory;
    is_active: boolean;
    updated_at: string;
  } | null;
  integrity_flags: {
    under_burst_review: boolean;
  };
}
```

### 7.3 PostgreSQL RLS & Privilege Notes (For `A3` Wave 2 Migrations)

- `vote_identities` and `votes`:
  - `L0` anonymous writes execute through a tightly scoped server-side service routine (via `/apps/web/server`) after HMAC cookie verification and rate-limiting, so `anon` PostgREST clients **cannot** forge arbitrary `anonymous_voting_id` strings or bypass rate limits directly against Supabase REST.
  - `SELECT` on raw `votes` / `vote_identities` is restricted to `auth_is_admin()` or own `user_id = auth.uid()`; public reads consume aggregate summary views/RPCs (`v_post_vote_summary`) that automatically exclude non-`published` posts.
  - Database `INSERT`/`UPDATE` policy/trigger on `votes` double-checks `EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.moderation_status = 'published')` (`FR-VOT-09` defense-in-depth).
- `vote_anomaly_events`: `SELECT` restricted to `auth_is_admin()`; `UPDATE`/`DELETE` blocked by `trg_vote_anomaly_events_append_only`.

---

## 8. Open Decisions & Dependencies (Gate G1)

1. **Telemetry Retention Schedule (`POL-TRUST-001` §9 #7):** Confirm retention period (recommended **30 days**) for `vote_anomaly_events` rows and `ROTATING_SUBNET_SALT_1H` rotation cadence at Gate G1.
2. **Distributed Rate-Limit Backing Store (`ADR-001` §5.3):** Human decision required before Wave 2/3 production deployment between Upstash Redis / Vercel KV vs Supabase PostgreSQL atomic bucket table. Both adapters satisfy §4.1–§4.2 interfaces.
3. **CAPTCHA / Challenge Provider Confirmation:** Confirm Cloudflare Turnstile (recommended for low-bandwidth 3G/4G Bangladesh compatibility and WCAG accessibility) or alternative challenge provider for conditional spike mitigation (§4.4).
4. **Numeric Rate-Limit Threshold Calibration:** Provisional values (`10/min` burst, `150/24h` `L0`, `>= 15` new tokens / `5 min` per `/24` for conditional challenge) should be reviewed by `A17` in `T-107` (Threat Model) and tuned via environment configuration prior to Gate G2 beta.
5. **Corroboration Trust-Label Policy (`POL-TRUST-001` §9 #5):** Confirm at Gate G1 that `L0` `corroborate` votes remain informational community feedback only and never promote `posts.verification_status` to `community_corroborated` without `>= 2` independent `L1+` observations.
