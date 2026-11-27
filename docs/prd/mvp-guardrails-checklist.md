# TrailLink PRD v0.2 — MVP Safety/Trust Guardrails & Must-Pass Scenarios

- **Owner:** A1 (Product & Requirements)
- **Last Updated:** 2026-11-27
- **Purpose:** Traceability matrix ensuring every Wave 1–5 contract, implementation, and Gate G1/G2 verification enforces PRD v0.2 safety/trust invariants and passes the 6 mandatory release scenarios.

---

## Part 1: The 10 Safety & Trust Guardrails

| ID       | Guardrail                                                                                                                                                                                                                                                   | Linked FRs / NFRs                                                                                              | Enforcement Owners & Layers                                                                                 | Gate / Verification Method                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **G-01** | **Official Beats Popular (L4-Only Access Authority):** Votes, community posts, and provider claims NEVER set, promote, or alter official access status; only `L4` authorised notice verifiers may write `access_notices`.                                   | `FR-ACC-02`, `FR-ACC-05`, `FR-VOT-06`, `FR-VER-07`, `FR-VER-08`, `NFR-03`                                      | **A3** (RLS), **A5** (L4 matrix), **A10** (vote isolation), **A12** (notice service & policy)               | RLS negative tests (`L0`–`L3` + non-L4 `admin` denied), API 403 checks, Scenario 2 & Scenario 5.                        |
| **G-02** | **Mandatory Source, Timestamp & Tier Labelling:** Every community item and availability claim renders source type, `observed_at` (or `verified_at`), and author verification tier; no unlabelled claims.                                                    | `FR-01.04`, `FR-01.08`, `FR-POST-02`, `FR-POST-05`, `FR-AVL-06`, `FR-ACC-03`                                   | **A6** (design specs), **A7** (explore UI), **A9** (posts), **A11** (availability), **A12** (trust policy)  | Component & E2E DOM assertions checking badge + date presence on every card.                                            |
| **G-03** | **A Route Is Not Permission:** Mapped routes and destination pins never imply legal entry permission or physical safety; explicit bilingual disclaimer appears on map and route views.                                                                      | `FR-05.06`, `FR-ROUTE-06`, `FR-ROUTE-07`                                                                       | **A6** (UI placement), **A8** (map & routes), **A14** (`en`/`bn` copy)                                      | E2E visibility assertion in both `en` and `bn` on map view and every route detail page.                                 |
| **G-04** | **No Security Operations Data / Sensitive Withholding (`7.4`):** Troop movements, patrol schedules, checkpoint staffing/layout, and security tracking are prohibited; matched/flagged posts enter `withheld_review` immediately and never publish publicly. | `FR-POST-07`, `FR-POST-08`, `FR-POST-09`, `FR-POST-10`, `FR-ACC-09`, `NFR-03`                                  | **A3** (RLS on `withheld_review`), **A9** (classifier & pipeline), **A12** (policy), **A17** (threat model) | Security & RLS penetration tests verifying zero public/L1/L2/L3 read leakage of `withheld_review` rows; Scenario 3.     |
| **G-05** | **Dual-Source Availability Separation & Append-Only History:** `provider` (`L3`) and `visitor` (`L1+`) availability reports are stored and displayed separately (never blended) in an append-only `availability_logs` ledger.                               | `FR-AVL-02`, `FR-AVL-03`, `FR-AVL-05`, `FR-AVL-08`, `NFR-06`                                                   | **A3** (DB schema & append-only RLS), **A11** (dual-source UI/API)                                          | DB test blocking `UPDATE`/`DELETE` on `availability_logs`; E2E assertion of side-by-side separate display; Scenario 4.  |
| **G-06** | **Anonymous Voting Isolation & Rate Limiting:** `L0` public voting uses opaque `anonymous_voting_id` (no raw IP storage), enforces velocity/rate limits (HTTP 429), and freezes votes on moderated items.                                                   | `FR-VOT-01`, `FR-VOT-02`, `FR-VOT-03`, `FR-VOT-05`, `FR-VOT-09`, `NFR-04`, `NFR-05`                            | **A3** (schema), **A10** (voting & rate limiter), **A17** (abuse review)                                    | Integration tests for idempotency, burst 429 response, and zero raw IP column; Scenario 2.                              |
| **G-07** | **Seeded Canonical Geography Protection:** Canonical `destination_id`s are admin-seeded; community geo edits go to a separate `geo_suggestions` queue and merge only after admin review.                                                                    | `FR-GEO-01`, `FR-GEO-05`, `FR-GEO-06`, `FR-GEO-07`, `FR-GEO-08`                                                | **A3** (geo schema, RLS & merge workflow), **A15** (admin queue)                                            | Integration test verifying suggestion insert leaves `destinations` untouched until admin merge transaction.             |
| **G-08** | **Offline Honesty (`last_synced_at`, Never "Live") & Idempotent Sync:** Offline views always render `last_synced_at` and an explicit Offline/Cached warning (never "live"); offline drafts/votes sync via `idempotency_key`.                                | `FR-OFF-04`, `FR-OFF-05`, `FR-OFF-06`, `FR-OFF-07`, `FR-ACC-10`, `FR-POST-11`, `FR-VOT-07`, `NFR-02`, `NFR-06` | **A2** (sync contract), **A13** (PWA/IndexedDB/queue), **A14** (bilingual labels)                           | Offline E2E test verifying `last_synced_at`, absence of "live" copy, and zero duplicate rows on sync retry; Scenario 6. |
| **G-09** | **Privacy & Metadata Hygiene:** Uploaded photos strip EXIF GPS/device tags prior to public storage; sensitive logs are sanitized; RLS protects all private tables.                                                                                          | `FR-POST-04`, `NFR-03`, `NFR-04`, `NFR-09`                                                                     | **A4** (upload pipeline), **A9** (media handler), **A17** (security audit)                                  | Upload integration test parsing stored image bytes to verify GPS EXIF absence (`T-504`).                                |
| **G-10** | **Strict MVP Scope & Exclusion Enforcement:** Expeditions (`v0.1 FR-09`), live GPS recording/tracking, payments/bookings, push notifications, AI recommendations, and security tracking are excluded (`organiser` = `trekker` capabilities only).           | `FR-VER-03`, `FR-AVL-01`, `FR-ROUTE-02`, `FR-ROUTE-08`, `FR-POST-10`                                           | **A1** (scope guard), **A5** (role matrix), **A16** (release audit)                                         | Release checklist inspection confirming zero excluded endpoints/routes/UI controls before Gate G2.                      |

---

## Part 2: The 6 Must-Pass Test Scenarios (Gate G2 Release Verification)

Owned for automation and verification by **A16** (`T-502`) and **A17** (`T-504`), validated across Wave 4–5 implementations.

### Scenario 1: Unauthenticated Bilingual & Transliteration Discovery (`L0`)

- **Covers:** `FR-01.01`–`08`, `FR-05.01`–`08`, `FR-LANG-01`–`08`, `FR-ROUTE-06`, Guardrails `G-02`, `G-03`
- **Flow:**
  1. Unauthenticated `L0` visitor opens app on mobile viewport (360px).
  2. Toggles language `en` → `bn` and back; UI chrome, safety banners, and destination names update cleanly.
  3. Searches using Banglish transliteration (e.g., `"keokradong"` / `"bogalake"`) and Bangla script (`"নাফাখুম"`).
  4. Opens destination detail page and interactive map.
- **Pass Criteria:** Zero auth prompts blocking browse; Official Access Notice Banner renders above community posts; map and route detail visibly show "A route is not permission" and OSM attribution in both languages.

### Scenario 2: Anonymous Public Voting Integrity, Rate Limiting & Notice Isolation (`L0`)

- **Covers:** `FR-VOT-01`–`09`, `FR-ACC-05`, `NFR-04`, `NFR-05`, Guardrails `G-01`, `G-06`
- **Flow:**
  1. `L0` visitor votes on a published community post claiming a `Closed` destination is "wide open".
  2. Browser persists `anonymous_voting_id`; duplicate vote click toggles/remains idempotent.
  3. Automated burst exceeds rate limit threshold.
- **Pass Criteria:** Initial vote succeeds without login; no raw IP stored on `votes` table; burst triggers HTTP 429; destination's `Closed` official access notice remains completely unchanged.

### Scenario 3: Instant Publishing vs Sensitive Security Report Withholding (`L1+` & `L4`/Moderation)

- **Covers:** `FR-POST-01`–`12`, `NFR-03`, `NFR-04`, Guardrails `G-02`, `G-04`, `G-09`
- **Flow:**
  1. `L1` trekker submits an ordinary trail-condition post with `observed_at` and a JPEG containing GPS EXIF coordinates.
  2. Same/another `L1` trekker submits a post containing tactical/security details (e.g., patrol timing or checkpoint staffing) or marks it sensitive.
  3. Unauthenticated `L0` and another `L1`/`L2` user query public feeds and direct post endpoint; moderator inspects queue and rejects or publishes sanitized non-tactical summary.
- **Pass Criteria:** Ordinary post is immediately `published` with source/`observed_at`/tier labels and stripped GPS EXIF; sensitive post immediately enters `withheld_review` and is invisible to `L0`–`L3` across API, search, gallery, and RLS; sanitized summary (if published) contains zero tactical details.

### Scenario 4: Dual-Source Accommodation Availability Separation & Append-Only History (`L3` + `L1+`)

- **Covers:** `FR-AVL-01`–`09`, `NFR-06`, Guardrails `G-02`, `G-05`, `G-10`
- **Flow:**
  1. `L3` verified provider updates para accommodation to `available` with `observed_at = T1`.
  2. `L1` visitor submits an observation on the same accommodation as `full` with `observed_at = T2`.
  3. `L0` visitor inspects destination accommodation panel and history; test attempts `UPDATE`/`DELETE` on `availability_logs`.
- **Pass Criteria:** Both `available` (Provider) and `full` (Visitor) render separately with distinct timestamps and freshness badges (no blended status, no "live" badge, no booking UI); both records remain in `availability_logs`; `UPDATE`/`DELETE` attempts fail via RLS.

### Scenario 5: L4-Only Official Access Notice Authority & Community Alert Escalation (`L1+` vs `L4`)

- **Covers:** `FR-ACC-01`–`10`, `FR-VER-07`, `FR-VER-08`, `NFR-03`, `NFR-06`, Guardrails `G-01`, `G-02`
- **Flow:**
  1. `L1` (and `L2`/`L3`/non-L4 `admin`) attempts direct API/DB write to change official access status → must fail (403 / RLS denial).
  2. `L1` submits a community access-change alert on an official notice.
  3. `L4` authorised notice verifier reviews the alert queue and publishes an updated bilingual notice (`permit_required`) with `verified_at` and source reference.
- **Pass Criteria:** `L1` alert queues without modifying active notice; `L4` update supersedes prior notice cleanly in append-only history and updates the Official Notice Banner across explore, map, and route views.

### Scenario 6: Offline Destination Pack, Cached Notice Stamping & Idempotent Draft Sync (`PWA`)

- **Covers:** `FR-OFF-01`–`08`, `FR-ACC-10`, `FR-ROUTE-10`, `FR-POST-11`, `FR-VOT-07`, `NFR-02`, `NFR-06`, Guardrail `G-08`
- **Flow:**
  1. User saves a Bandarban destination for offline use (including permitted map tiles, routes, availability, and official notice).
  2. Device goes offline (`navigator.onLine = false`).
  3. User opens saved destination, switches language (`en`/`bn`), views map/routes/cached official notice, casts an `L0` vote, and creates an `L1` post draft.
  4. Device reconnects; sync engine replays queue twice (simulated retry) with the same `idempotency_key`.
- **Pass Criteria:** All saved content renders offline with visible `last_synced_at` and explicit Offline/Cached warning (never "live"); offline vote and draft queue cleanly; reconnect replay creates exactly 1 vote and 1 post on server (sensitive draft still routed to `withheld_review` if applicable).
