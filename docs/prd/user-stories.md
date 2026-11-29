# TrailLink PRD v0.2 — User Stories (Release 1 MVP)

- **Owner:** A1 (Product & Requirements)
- **Version:** PRD v0.2 (Release 1 MVP Baseline)
- **Last Updated:** 2026-11-27
- **Traceability:** All stories map to Requirement IDs in [fr-register.md](./fr-register.md).

---

## Epic A: Public Discovery & Interactive Mapping

**Linked FRs:** `FR-01.01`–`FR-01.08`, `FR-05.01`–`FR-05.08` | **Status:** MVP

- **`US-A01` — Browse Bandarban Destinations Without Login (`L0 Public`)**
  - _As a_ prospective trekker (`L0`), _I want_ to browse and search Bandarban destinations without creating an account, _so that_ I can quickly evaluate trail options and current access conditions.
  - _FRs:_ `FR-01.01`, `FR-01.02`, `FR-01.07`
  - _Acceptance Criteria:_ Explore page loads without login; filters (upazila, difficulty, access status, permit requirement, accommodation) narrow results accurately; destination URLs are directly shareable.

- **`US-A02` — Inspect Trust Labels & Official vs Community Separation (`L0 Public`)**
  - _As a_ trekker (`L0`), _I want_ to see clearly separated official access notices, community posts, source labels, observation dates (`observed_at`), and verification tiers on every destination page, _so that_ I never confuse unverified chatter with official rules.
  - _FRs:_ `FR-01.03`, `FR-01.04`, `FR-01.05`, `FR-01.08`
  - _Acceptance Criteria:_ Official Access Notice Banner sits above community posts; every community item displays source type, `observed_at`, and author tier (`L1`–`L4`); staleness indicators appear without "live" wording.

- **`US-A03` — Explore Destinations & Trails on Interactive Map (`L0 Public`)**
  - _As a_ trekker (`L0`), _I want_ an interactive map of Bandarban showing status-coded destination pins, trail layers, para markers, and a clear non-permission disclaimer, _so that_ I can understand geography without assuming mapped routes grant access.
  - _FRs:_ `FR-05.01`–`FR-05.08`
  - _Acceptance Criteria:_ MapLibre GL JS renders OSM-derived map with status-coded pins, layer toggles, summary drawer on click, OSM attribution, and visible "route/pin is not permission" disclaimer.

- **`US-A04` — Seamless Prompt for Gated Contributions (`L0 Public`)**
  - _As an_ unauthenticated visitor (`L0`), _I want_ clear guidance when an action requires `L1+` verification while keeping voting and offline saving accessible, _so that_ I know why sign-in is needed and don't lose my place.
  - _FRs:_ `FR-01.06`
  - _Acceptance Criteria:_ Clicking "Add Post" or "Suggest Map Edit" prompts `L1` sign-in and returns to the same destination page afterward; voting works immediately at `L0`.

---

## Epic B: Tiered Accounts & Verification

**Linked FRs:** `FR-VER-01`–`FR-VER-09` | **Status:** MVP

- **`US-B01` — Instant Sign-Up to L1 Account (`L0 → L1 Trekker/Provider/Organiser`)**
  - _As a_ visitor (`L0`), _I want_ to sign up instantly via email/password or OAuth with zero OTP or admin approval barrier and choose my account type (`trekker`, `organiser`, `provider`), _so that_ I can immediately post trail observations, propose routes, log visitor availability, flag inaccuracies, and suggest geo edits.
  - _FRs:_ `FR-VER-01`, `FR-VER-02`, `FR-VER-04`
  - _Acceptance Criteria:_ Completing email/password or OAuth sign-up grants `L1` immediately (no OTP or admin approval required) independently of account `role`.

- **`US-B02` — Organiser Account Scoped to Trekker Capabilities in MVP (`L1–L3 Organiser`)**
  - _As an_ `organiser` in Release 1, _I want_ an account labelled with my role while using standard trekker intelligence capabilities, _so that_ my identity is ready for future releases without exposing unbuilt expedition tools.
  - _FRs:_ `FR-VER-01`, `FR-VER-03`
  - _Acceptance Criteria:_ `organiser` accounts authenticate cleanly and exercise `trekker` capabilities at their `L*` tier; zero expedition-planning/group-management screens exist.

- **`US-B03` — Earn Optional L2 Contributor Badge or L3 Provider Verification (`L1 → L2/L3`)**
  - _As a_ regular contributor or para homestay host, _I want_ to apply for an optional `L2` (verified contributor) trust badge or `L3` (verified provider) status through admin review, _so that_ trekkers can recognize trusted trail contributors or official host availability updates.
  - _FRs:_ `FR-VER-05`, `FR-VER-06`, `FR-VER-09`
  - _Acceptance Criteria:_ Verification requests enter admin review queue; approval updates `verification_tier` and writes an audit log entry. In Release 1 MVP, `L2` is an optional non-blocking trust badge only (never a hard permission gate), while `L3` unlocks provider-sourced availability submissions.

- **`US-B04` — Admin Appointment of L4 Authorised Notice Verifiers (`Admin → L4`)**
  - _As a_ platform `admin`, _I want_ to grant and audit `L4` notice verifier credentials only to authorised verifiers, _so that_ official access statuses remain tightly governed.
  - _FRs:_ `FR-VER-07`, `FR-VER-08`, `FR-VER-09`
  - _Acceptance Criteria:_ Only `admin` can assign/revoke `L4`; every change is logged in `verification_audit_logs`; RLS enforces `L4` requirement on official notices.

---

## Epic C: Community Intelligence, Instant Publishing & Sensitive Safety Exception

**Linked FRs:** `FR-POST-01`–`FR-POST-12` | **Status:** MVP

- **`US-C01` — Instant Publishing of Ordinary Trail Posts (`L1+`)**
  - _As an_ `L1+` trekker, _I want_ my ordinary trail-condition, water, weather, or transport report (with `observed_at` date and optional photo) to publish immediately, _so that_ fellow trekkers get timely ground reports without waiting in an approval backlog.
  - _FRs:_ `FR-POST-01`–`FR-POST-05`
  - _Acceptance Criteria:_ Non-sensitive post enters `published` immediately; EXIF GPS metadata is stripped from uploaded photos; post displays `observed_at` and author tier.

- **`US-C02` — Post-Publication Flagging & Moderation (`L1+` & `Moderator/Admin`)**
  - _As an_ `L1+` user or moderator, _I want_ to flag inaccurate, abusive, or outdated posts so moderators can hide, dispute, or redact them with an audit trail, _so that_ instant publishing stays safe and accountable.
  - _FRs:_ `FR-POST-06`, `FR-POST-12`
  - _Acceptance Criteria:_ Flagged posts enter moderation queue; moderator transitions to `hidden`/`disputed`/`restored` take effect immediately and record immutable audit logs.

- **`US-C03` — Automatic Withholding of Sensitive Security/Tactical Reports (`Section 7.4`)**
  - _As a_ safety-conscious trekker or moderator, _I want_ any post containing or flagged for tactical/security details (troop movements, patrol schedules, checkpoint staffing) to be automatically withheld (`withheld_review`) and never published publicly, _so that_ TrailLink never becomes a tactical security tracker or puts locals/trekkers at risk.
  - _FRs:_ `FR-POST-07`–`FR-POST-10`
  - _Acceptance Criteria:_ Sensitive/tactical keywords or self-flagged safety reports immediately enter `withheld_review`; public API/UI never expose raw content; moderators may reject or publish only a sanitized non-tactical safety summary.

---

## Epic D: Public Anonymous Voting & Anti-Abuse

**Linked FRs:** `FR-VOT-01`–`FR-VOT-09` | **Status:** MVP

- **`US-D01` — Vote on Community Posts Without Logging In (`L0 Public`)**
  - _As an_ anonymous visitor (`L0`), _I want_ to upvote helpful or confirm/flag outdated community posts without creating an account, _so that_ useful ground observations surface naturally.
  - _FRs:_ `FR-VOT-01`–`FR-VOT-04`, `FR-VOT-09`
  - _Acceptance Criteria:_ Browser assigns/persists an `anonymous_voting_id` (not raw IP); visitor can cast/toggle one vote per item; voting is disabled on non-published posts.

- **`US-D02` — Rate-Limited Voting & Official Status Isolation (`System / A10`)**
  - _As a_ platform steward, _I want_ anonymous and authenticated voting to be rate-limited against burst manipulation and strictly decoupled from official access notices, _so that_ popularity or brigading can never reopen a closed destination.
  - _FRs:_ `FR-VOT-05`, `FR-VOT-06`, `FR-VOT-08`
  - _Acceptance Criteria:_ Rapid bursts return HTTP 429; any number of votes on community posts leaves official `access_notices` unchanged.

---

## Epic E: Seeded-Community Geography & Route Mapping

**Linked FRs:** `FR-GEO-01`–`FR-GEO-12`, `FR-ROUTE-01`–`FR-ROUTE-10` | **Status:** MVP

- **`US-E01` — Admin-Seeded Canonical Destinations & Community Geo Suggestions (`Admin` & `L1+`)**
  - _As an_ `L1+` trekker, _I want_ to suggest coordinate corrections, bilingual names/aliases, or missing paras via a community suggestion form without altering canonical records directly, _so that_ Bandarban geography improves safely under admin review.
  - _FRs:_ `FR-GEO-01`–`FR-GEO-12`
  - _Acceptance Criteria:_ Seed corpus covers all 7 Bandarban upazilas and ~21 canonical destinations (including Sherkor Para, Sunsowang Para, Darjeeling Para, Ruma Bazar, Thanchi Bazar); suggestion writes to `geo_suggestions`; admin approves/rejects; approval updates canonical record while preserving `destination_id` and writing revision history.

- **`US-E02` — View Multiple Trail Routes with Non-Permission Warning (`L0 Public`)**
  - _As a_ trekker (`L0`), _I want_ to inspect mapped routes, distance, elevation gain, and water/para waypoints alongside the governing official access notice and an explicit "route is not permission" disclaimer, _so that_ I can plan safely without relying on live GPS tracking.
  - _FRs:_ `FR-ROUTE-01`–`FR-ROUTE-04`, `FR-ROUTE-06`–`FR-ROUTE-08`, `FR-ROUTE-10`
  - _Acceptance Criteria:_ Route detail shows geometry, static elevation/waypoint stats, linked official access status, and explicit bilingual disclaimer; no live GPS recording exists.

- **`US-E03` — Propose New or Updated Trail Routes (`L1+ Contributor`)**
  - _As an_ `L1+` contributor, _I want_ to upload a sanitized GPX/GeoJSON route proposal for review, _so that_ valid alternate approaches can be added to canonical destinations with zero extra verification friction.
  - _FRs:_ `FR-ROUTE-05`, `FR-ROUTE-09`
  - _Acceptance Criteria:_ `L1+` validated GPX/GeoJSON enters `pending_review`; invalid bounds or unsafe XML/XSS tags are rejected; `L0` cannot submit route geometry.

---

## Epic F: Expeditions (`v0.1 FR-09`) — DEFERRED TO RELEASE 2

**Linked FRs:** `v0.1 FR-09` (Excluded from PRD v0.2 MVP) | **Status:** `DEFERRED — Release 2`

- **`US-F01` — Create & Manage Trekking Expeditions (`DEFERRED — Release 2`)**
  - _Status:_ **Explicitly Deferred to Release 2.** Not implemented in Release 1 MVP.
  - _Rationale:_ PRD v0.2 locks Release 1 to intelligence, mapping, availability, access notices, bilingual support, and offline PWA. The `organiser` role exists in MVP (`FR-VER-03`) with `trekker` capabilities only; expedition rosters, shared itineraries, group invites, and expedition chat are out of scope.

---

## Epic G: Dual-Source Accommodation & Availability

**Linked FRs:** `FR-AVL-01`–`FR-AVL-09` | **Status:** MVP

- **`US-G01` — Publish Provider-Sourced Para Availability (`L3 Verified Provider`)**
  - _As an_ `L3` verified para homestay `provider`, _I want_ to post current room/bed availability (`available`, `limited`, `full`, `closed`) with an `observed_at` date, _so that_ trekkers see direct host updates without any booking/payment integration.
  - _FRs:_ `FR-AVL-01`, `FR-AVL-02`, `FR-AVL-04`, `FR-AVL-05`, `FR-AVL-07`
  - _Acceptance Criteria:_ `L3` provider posts update for linked accommodation; row appends to `availability_logs` without overwriting prior entries.

- **`US-G02` — Submit Visitor Availability Observations & Compare Both Sources (`L1+` & `L0`)**
  - _As an_ `L1+` trekker who stayed at a para, _I want_ to log visitor-observed availability, and _as a_ `L0` browser _I want_ to see Provider Availability and Visitor Availability displayed separately with freshness stamps, _so that_ discrepancies are transparent.
  - _FRs:_ `FR-AVL-02`–`FR-AVL-06`, `FR-AVL-08`, `FR-AVL-09`
  - _Acceptance Criteria:_ Provider and visitor cards render separately with independent `observed_at` and staleness badges; conflicting reports remain visible side by side; history is append-only.

---

## Epic H: Official Accessibility & Restriction Intelligence

**Linked FRs:** `FR-ACC-01`–`FR-ACC-10` | **Status:** MVP

- **`US-H01` — Publish & Update Official Access Notices (`L4 Authorised Notice Verifier`)**
  - _As an_ `L4` authorised notice verifier, _I want_ to publish or supersede bilingual official access notices (`open`, `restricted`, `permit_required`, `closed`, `seasonal_closure`, `unverified`) with source reference and `verified_at`, _so that_ trekkers receive authoritative non-tactical guidance.
  - _FRs:_ `FR-ACC-01`–`FR-ACC-04`, `FR-ACC-08`, `FR-ACC-09`
  - _Acceptance Criteria:_ Only `L4` writes succeed; bilingual summary, `verified_at`, and source reference are required; previous notices are preserved in audit history.

- **`US-H02` — Flag Outdated Official Notices for L4 Review (`L1+`)**
  - _As an_ `L1+` trekker who encounters an administrative change on the ground, _I want_ to flag an official notice as potentially outdated, _so that_ an `L4` verifier reviews it without my flag prematurely changing the official status.
  - _FRs:_ `FR-ACC-05`, `FR-ACC-06`, `FR-ACC-07`
  - _Acceptance Criteria:_ Flag queues a review task for `L4`; active official notice status remains unchanged until `L4` acts; expired notices display `Needs Re-verification`.

---

## Epic I: Bilingual Bangla & English Experience

**Linked FRs:** `FR-LANG-01`–`FR-LANG-08` | **Status:** MVP

- **`US-I01` — Switch Seamlessly Between Bangla & English (`L0–L4`)**
  - _As a_ user, _I want_ to toggle the entire platform between Bangla (`bn`) and English (`en`)—including safety banners, trust labels, and canonical names—and have community posts clearly show their original language, _so that_ both local and international trekkers get equal clarity.
  - _FRs:_ `FR-LANG-01`–`FR-LANG-04`, `FR-LANG-06`–`FR-LANG-08`
  - _Acceptance Criteria:_ Locale toggle updates all UI strings and canonical bilingual fields immediately (including offline); single-language community posts show original language badge without unverified auto-translation.

- **`US-I02` — Search Destinations Using Bangla, English, or Banglish Transliteration (`L0–L4`)**
  - _As a_ trekker typing in Bangla script, English, or Romanized Bangla (e.g., `"keokradong"`, `"bogalake"`, `"নাফাখুম"`), _I want_ instant matching across transliteration aliases, _so that_ spelling variations never hide critical destination or notice pages.
  - _FRs:_ `FR-LANG-05`
  - _Acceptance Criteria:_ Queries in Bangla script, standard English, and common phonetic transliterations resolve to the matching canonical destination.

---

## Epic J: Offline PWA & Resilient Sync

**Linked FRs:** `FR-OFF-01`–`FR-OFF-08`, `FR-ACC-10`, `FR-VOT-07`, `FR-POST-11` | **Status:** MVP

- **`US-J01` — Save Destinations & Map Regions for Offline Trail Use (`L0–L4`)**
  - _As a_ trekker heading into no-signal areas of Bandarban, _I want_ to save a destination pack (summary, routes, waypoints, availability, official notice, recent posts, and self-hosted Bandarban PMTiles/Protomaps OSM-derived map tiles) and see clear `last_synced_at` stamps when offline, _so that_ I have reliable reference data without ever mistaking cached notices for live updates.
  - _FRs:_ `FR-OFF-01`–`FR-OFF-05`, `FR-ACC-10`, `FR-ROUTE-10`
  - _Acceptance Criteria:_ Saved pack works with `navigator.onLine === false`; all cached views show `last_synced_at` and explicit Offline/Cached warning; uncached tiles fall back gracefully; user can delete saved packs to free storage.

- **`US-J02` — Queue Posts & Votes Offline and Sync Idempotently on Reconnect (`L0/L1+`)**
  - _As a_ trekker on the trail, _I want_ to draft a trail post (`L1+`) or cast a vote (`L0`) while offline and have it sync automatically without duplicates once signal returns, _so that_ field observations aren't lost to spotty connectivity.
  - _FRs:_ `FR-OFF-06`–`FR-OFF-08`, `FR-VOT-07`, `FR-POST-11`
  - _Acceptance Criteria:_ Offline actions save to IndexedDB `sync_queue` with `idempotency_key`; reconnect replays queue exactly once per key, handles `withheld_review` or expired auth safely without losing drafts, and updates status badges (`queued` → `synced`).
