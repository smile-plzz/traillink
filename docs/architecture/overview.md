# TrailLink System Architecture Overview (Release 1 MVP)

- **Owner:** A2 (Architect)
- **Task:** `T-101`
- **Status:** Draft for Wave 1 Contracts & Gate G1 Review
- **Last Updated:** 2026-11-27
- **Target Region:** Bandarban, Bangladesh (bilingual Bangla `bn` & English `en`, offline-capable web PWA)

---

## 1. Architectural Purpose & Guardrails

TrailLink is a web-first, bilingual (`bn` / `en`), offline-capable Progressive Web App (PWA) for trekking intelligence in Bandarban, Bangladesh. Its architecture is contract-first and safety-driven: **community observations are strictly separated from L4-verified official access notices**, sensitive tactical/security details are withheld before publication, and offline caches remain honest about staleness.

All system layers enforce the 10 MVP Safety & Trust Guardrails (`docs/prd/mvp-guardrails-checklist.md`):

- **G-01 Official Beats Popular:** Only `L4` authorised notice verifiers may write `access_notices`. Votes, posts, and provider updates never alter official access status.
- **G-02 Mandatory Source, Timestamp & Tier Labelling:** Every community item and availability claim carries source type, `observed_at` (or `verified_at`), and author verification tier (`L1`–`L4`).
- **G-03 A Route Is Not Permission:** Map and route surfaces persistently render bilingual non-permission disclaimers.
- **G-04 No Security Operations Data:** Troop movements, patrol schedules, and checkpoint staffing/layout are prohibited; matched/flagged posts enter `withheld_review` immediately and are isolated by Row-Level Security (RLS).
- **G-05 Dual-Source Availability Separation:** `provider` (`L3`) and `visitor` (`L1+`) availability logs are stored in an append-only `availability_logs` table and rendered separately.
- **G-06 Anonymous Voting Isolation:** `L0` public votes use an opaque client `anonymous_voting_id` (HMAC-hashed server-side, zero raw IP storage on `votes`), rate-limited (`429`), and frozen on non-`published` items.
- **G-07 Seeded Canonical Geography Protection:** Admin-seeded canonical `destinations` are immutable-ID (`destination_id`) and protected from direct community edits via a separate `geo_suggestions` queue.
- **G-08 Offline Honesty & Idempotent Sync:** Cached views display `last_synced_at` and an explicit offline warning (never "live"); offline writes use client-generated UUID `idempotency_key` values.
- **G-09 Privacy & Metadata Hygiene:** Uploaded photos strip EXIF GPS/device tags prior to public object storage; logs omit PII and withheld post bodies.
- **G-10 Strict MVP Scope Enforcement:** Expeditions (`organiser` has `trekker`-only capabilities), live GPS recording/tracking, turn-by-turn navigation, bookings/payments, live chat, push notifications, and AI recommendations are excluded.

---

## 2. Four-Layer System Architecture

```text
+--------------------------------------------------------------------------------------------------+
| LAYER 1: Client & Offline PWA Layer (/apps/web/{explore,map,routes,posts,voting,providers,...})  |
| - Next.js App Router (RSC + Client Components), Tailwind CSS, Bilingual en/bn (i18n)             |
| - MapLibre GL JS Canvas + GeoJSON Overlays + Persistent Safety/Attribution Banners               |
| - Service Worker (App Shell, Locale Bundles, Permitted Tile Cache) + IndexedDB (Packs & Queue)   |
+------------------------------------------------+-------------------------------------------------+
                                                 | HTTPS / JSON (OpenAPI /contracts)
                                                 | Cookie/JWT Session + anonymous_voting_id + idempotency_key
                                                 v
+--------------------------------------------------------------------------------------------------+
| LAYER 2: Backend Service & API Layer (/apps/web/server + /apps/web/auth)                         |
| - Next.js Route Handlers (Node.js runtime for uploads/crypto, Edge/Serverless for reads)         |
| - Contract Validation, (role, verification_tier) RBAC Guard, Rate Limiter (HTTP 429)             |
| - Sensitivity Classifier (en/bn tactical rules -> withheld_review), EXIF Stripper, GPX Sanitizer |
| - Idempotency Deduplication, Anonymous Voter HMAC Hashing, Audit Event Emission                  |
+------------------------------------------------+-------------------------------------------------+
                                                 | Supabase SDK / PostgREST / Postgres Wire (TLS)
                                                 | User JWT (RLS-enforced) or Scoped Service Role
                                                 v
+--------------------------------------------------------------------------------------------------+
| LAYER 3: Data, Auth & Storage Layer (Supabase: PostgreSQL + PostGIS + Auth + Storage)            |
| - PostgreSQL 15+ / PostGIS (SRID 4326 GiST indexes): destinations, routes, access_notices,       |
|   community_posts, availability_logs (append-only), votes, geo_suggestions, audit logs           |
| - Defense-in-Depth RLS: L4-only access_notices writes, withheld_review isolation, append-only    |
| - Supabase Auth (Email/Phone OTP for L1, JWT claims) & Storage (EXIF-stripped public media)      |
+------------------------------------------------+-------------------------------------------------+
                                                 | HTTPS Tile/Style Requests (Allowlisted Origins)
                                                 v
+--------------------------------------------------------------------------------------------------+
| LAYER 4: External Map & Edge Infrastructure Layer (Vercel + OSM-Derived Map Tile Provider)       |
| - Vercel CDN/Edge Compression (gzip/brotli), Static/ISR Caching, Preview/Staging/Prod Gates      |
| - MapLibre Tile/Style Provider Abstraction (OSM attribution, licence-allowlisted offline tiles)  |
+--------------------------------------------------------------------------------------------------+
```

### Layer 1 — Client & Offline PWA Layer

- **Runtime & UI Framework:** Next.js App Router with TypeScript (`strict: true` inheriting `tsconfig.base.json`) and Tailwind CSS, designed mobile-first (`360px+` viewports) with `Noto Sans Bengali` + Latin typography.
- **Modular Feature Areas (`/apps/web/*`):**
  - `explore` (A7): Public unauthenticated discovery (`/`, `/explore`, `/destinations/[slug]`), bilingual & transliteration search, filters, dual-source cards, and Official Access Notice Banner above community sections.
  - `map` (A8): MapLibre GL JS wrapper behind a provider abstraction, Bandarban reset-bounds, clustered status-coded pins, layer toggles, summary drawer, persistent "A route is not permission" banner, and OSM attribution.
  - `routes` (A8): Route detail views, static elevation/distance breakdown, non-tactical waypoints, GPX/GeoJSON `L2+` proposal form, and linked destination official notice banner (no GPS recording or turn-by-turn navigation).
  - `posts` (A9): `L1+` structured composer (category, `observed_at`, language, photo upload, explicit anti-security-tracking notice), post cards with source/`observed_at`/tier badges, flagging, and author edit/retraction.
  - `voting` (A10): `L0` public `helpful`/`outdated` voting UI, persistent `anonymous_voting_id` management, transparent authenticated vs anonymous breakdown, frozen state on moderated items.
  - `providers` (A11): Accommodation directory (`no booking/payment`), separate `Provider Update` (`L3`) vs `Visitor Report` (`L1+`) panels, discrepancy callout, and append-only history viewer.
  - `notices` (A12): Official Access Notice Banner component, `L1+` access-change alert escalation form, `L4` notice verification & supersession console, and expiry/staleness state indicators.
  - `offline` (A13): Service Worker registration & update prompt, IndexedDB versioned store, "Save for Offline" pack manager, storage budget indicator, `last_synced_at` banners, and idempotent `sync_queue` engine.
  - `i18n` (A14): `en` / `bn` locale switcher preserving route/query context, dictionary bundle cached offline, locale-aware formatting, and original-language badge fallback (`FR-LANG-04`).
  - `admin` (A15): Moderation queue (`withheld_review` redaction/rejection, flagged posts), `L2`/`L3`/`L4` verification review, and `geo_suggestions` diff/merge queue.
  - `auth` (A5): Sign-in/sign-up flows, `L1` email/phone OTP upgrade, `L2`/`L3` verification application UI, and session/tier context guards.

### Layer 2 — Backend Service & API Layer (`/apps/web/server`)

- **API Surface:** Next.js Route Handlers under `/apps/web/app/api/*` delegating to pure TypeScript domain services in `/apps/web/server` (strictly conforming to `/contracts/openapi.yaml` from `T-103`).
- **Cross-Cutting Request Pipeline:**
  1. **Correlation & Structured Logging:** Assigns `x-request-id`; logs status/latency/actor tier without PII or post/withheld text (`NFR-09`).
  2. **Authentication & Tier Resolution:** Resolves Supabase session + canonical `(role, verification_tier)` from DB/claims (`FR-VER-01`, `FR-VER-02`). For `L0` votes, accepts opaque `anonymous_voting_id`.
  3. **Rate Limiting (`NFR-05`):** Endpoint-specific sliding-window throttling (OTP, voting, posts, geo suggestions, uploads) returning `HTTP 429` with `Retry-After`.
  4. **Input & Spatial Validation:** Schema validation against OpenAPI DTOs, Bandarban corridor bounding-box checks (`FR-GEO-11`), future-date rejection for `observed_at`, and GPX/GeoJSON XML/XSS sanitization (`FR-ROUTE-09`).
  5. **Idempotency Guard (`FR-OFF-07`, `NFR-06`):** Write endpoints (`POST /posts`, `POST /votes`, `POST /geo-suggestions`, `POST /notices/alerts`, `POST /availability`) require or accept client-generated UUID `idempotency_key` and return the prior stored entity on replay.
  6. **Domain Trust Pipelines:**
     - **Sensitivity Classifier (`FR-POST-08`):** Evaluates `en` + `bn` tactical/security patterns and user sensitivity flag before persistence; routes matches to `withheld_review`.
     - **Media Pipeline (`FR-POST-04`, `NFR-04`):** Runs in Node.js runtime; validates MIME/dimensions/size, strips all EXIF/GPS/device metadata from uploaded images, and writes only sanitized bytes to public Storage.
     - **Vote Isolation (`FR-VOT-02`, `FR-VOT-06`):** HMAC-hashes `anonymous_voting_id` with server secret `ANONYMOUS_VOTING_HMAC_SECRET`; never reads/writes `access_notices`.

### Layer 3 — Data, Auth & Storage Layer (Supabase)

- **PostgreSQL + PostGIS (SRID 4326):**
  - Canonical geographic core: `admin_areas` (`District -> Upazila -> Union/Area`), `destinations` (immutable UUID `destination_id`, stable `slug`, `name_en`/`name_bn`, `aliases[]`, PostGIS `Point` + optional polygon, `elevation_m`), `routes` (`LineString`), `route_waypoints` (non-tactical categories only).
  - Governance & separation tables: `geo_suggestions` + `geo_revision_history`, `route_proposals`, `access_notices` (versioned via `supersedes_id` / `superseded_by`), `notice_verification_queue`, `accommodations` + `provider_accommodations` + append-only `availability_logs`.
  - Community & integrity tables: `community_posts` (including `status` enum `published | withheld_review | hidden | disputed | redacted | deleted_by_author` and restricted `redacted_summary`), `post_media`, `post_flags`, `votes` (unique per voter identity + target, zero raw IP column), `idempotency_records`, and `verification_audit_logs` (append-only).
- **Row-Level Security (RLS) as Hard Boundary (`NFR-03`):**
  - API handlers execute queries under the caller's Supabase JWT wherever possible so RLS enforces permissions at the database engine boundary; privileged operations (e.g., `L0` anonymous vote insertion after HMAC hashing, `idempotency_records` lookup, or `L4`/moderator state transitions) use tightly scoped server-side service routines with explicit authorization assertions and audit logging.
  - **RLS Invariants:** `withheld_review` rows are unreadable by `L0`–`L3` and public queries; `access_notices` accepts inserts/updates solely from verified `L4` actors; `availability_logs`, `verification_audit_logs`, and historical `access_notices` reject `UPDATE`/`DELETE`.
- **Supabase Auth & Storage:**
  - Auth handles session tokens and `L1` email/phone OTP verification. Canonical `role` and `verification_tier` are enforced server-side and reflected safely in session claims.
  - Storage stores EXIF-stripped post media in a public-read bucket keyed by `post_id` / `media_id` and serves only media attached to `published` posts (`FR-POST-05`).

### Layer 4 — External Map & Edge Infrastructure Layer

- **Vercel Deployment:** Serves SSR/ISR App Router pages, static assets with immutable caching headers, and gzip/brotli compression for low-bandwidth 3G/4G performance (`NFR-01`). Deployment environments (`local`, `preview`, `staging`, `production`) follow `infra/README.md`, requiring **Gate G2** human approval before `production`.
- **Map Provider Abstraction:** MapLibre GL JS renders base tiles from `NEXT_PUBLIC_MAPLIBRE_STYLE_URL` and attribution from `NEXT_PUBLIC_MAP_ATTRIBUTION` (`© OpenStreetMap contributors` + provider credit). An allowlist of tile origins governs whether base tiles may be cached offline (`FR-OFF-04`, `NFR-11`).

---

## 3. Security, Trust & Compliance Boundaries

### 3.1 Verification Tiers (`L0`–`L4`) vs Account Roles

Role (`public`, `trekker`, `organiser`, `provider`, `admin`) and verification tier (`L0`–`L4`) are independent attributes (`FR-VER-01`). In Release 1 MVP, `organiser` is strictly capped at `trekker` capabilities (`FR-VER-03`, `G-10`).

| Tier           | How Obtained                                                            | Core Write / Read Boundary                                                                                                                              | Cannot Do                                                                                                   |
| -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `L0`           | Unauthenticated / default                                               | Browse public catalog, map, routes, notices, availability; `L0` vote (`anonymous_voting_id`); save offline packs & queue offline votes                  | Create posts, flag items, submit geo edits, submit availability, write notices                              |
| `L1`           | Email or Phone OTP (`FR-VER-04`)                                        | `L0` + create community posts, upload stripped photos, flag posts, submit `geo_suggestions`, submit `visitor` availability, submit access-change alerts | Submit `L2` route proposals, submit `provider` availability, read `withheld_review`, write `access_notices` |
| `L2`           | Admin approval (`FR-VER-05`)                                            | `L1` + submit `route_proposals` (reviewed before publish) + `L2` trust badge                                                                            | Submit `provider` availability (unless `provider`+`L3`), write `access_notices`, moderate others            |
| `L3`           | Admin approval linking `provider`/`organiser` affiliation (`FR-VER-06`) | `L1` + submit `provider` availability for assigned `provider_accommodations` (`FR-AVL-07`)                                                              | Write `access_notices`, edit canonical destinations directly, read `withheld_review`                        |
| `L4`           | Admin-appointed authorised notice verifier (`FR-VER-07`)                | Author/supersede `access_notices`; review `notice_verification_queue`; review/redact `withheld_review` per policy                                       | Bypass audit logging or hard-delete historical notices/logs                                                 |
| `admin` (role) | Provisioned platform operator                                           | Moderate posts, review `geo_suggestions` & `route_proposals`, grant/revoke `L2`–`L4` with immutable audit log                                           | **Cannot** write `access_notices` unless the account also holds `L4` (`FR-ACC-02`, `G-01`)                  |

### 3.2 Trust Separation & Sensitive Data Flow

```text
User Input (L1+ Post / Photo)
   |
   +--> [1. Client Warning] Anti-security-tracking notice displayed before submit
   +--> [2. Media Handler] Node.js strips EXIF GPS/device tags -> public Storage (if image)
   +--> [3. Sensitivity Classifier (en + bn rules + sensitive checkbox)]
           |
           +-- Match / Sensitive Flagged --> status = 'withheld_review'
           |      * Excluded from public feeds, search, gallery, offline packs
           |      * RLS blocks L0..L3 reads; visible only to L4/moderators
           |      * Moderator may reject or publish sanitized 'redacted_summary'
           |
           +-- No Match --> status = 'published' (Instant Publish, FR-POST-03)
                  * Tagged with source, observed_at, author verification_tier
                  * Subject to L1+ flagging & post-publication moderation
```

### 3.3 Bilingual (`bn`/`en`) & Low-Bandwidth Design Targets

- **Bilingual Parity (`FR-LANG-01`..`08`):** Canonical entities (`destinations`, `routes`, `access_notices`, `accommodations`, `admin_areas`) carry explicit `*_en` and `*_bn` columns plus normalized `aliases[]` for Banglish transliteration search (e.g., `"keokradong"` / `"kewkradong"` / `"কেওক্রাডং"`). Community free text renders in its authored language with an explicit language tag (`বাংলা (Original)` / `English (Original)`) — never silently machine-translated (`FR-LANG-04`).
- **Low-Bandwidth Readiness (`NFR-01`):**
  - Server-rendered initial HTML for `/explore` and `/destinations/[slug]` with paginated feeds (`<= 20` items/page) and compressed JSON payloads (gzip/brotli).
  - Compact destination offline pack serializer (`FR-GEO-12`) exporting essential bilingual metadata, simplified GeoJSON routes within vertex caps, latest notice, and latest dual-source availability without bloated full-history dumps.
  - Optimistic local UI updates for offline drafts and votes queued in IndexedDB (`FR-OFF-06`).

---

## 4. NFR-01 through NFR-12 Architectural Mapping

| NFR      | Requirement Summary                                                            | Architectural Mechanism                                                                                                                                              | Primary Owners / Tasks                                |
| -------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `NFR-01` | Performance & 3G/4G readiness (`LCP <= 2.5s`, `<= 20` items/page, gzip/brotli) | Next.js RSC/SSR, cursor pagination (`limit <= 20`), compressed API responses, trimmed GeoJSON/offline packs, CDN edge caching                                        | A2, A4, A7, A16 (`T-101`, `T-504`)                    |
| `NFR-02` | Offline resilience without crashes                                             | Service Worker precached shell + `en`/`bn` dictionaries, IndexedDB versioned store, graceful uncached map tile fallback, offline `sync_queue` (`ADR-002`)            | A2, A13, A16 (`T-101`, `T-108`, `T-502`)              |
| `NFR-03` | Security & PostgreSQL RLS isolation                                            | Defense-in-depth `(role, verification_tier)` checks in API + RLS policies isolating `withheld_review`, locking `access_notices` writes to `L4`, append-only logs     | A3, A4, A5, A17 (`T-102`, `T-104`, `T-107`, `T-209`)  |
| `NFR-04` | Privacy & metadata hygiene                                                     | Server-side Node.js EXIF GPS/device stripping before public Storage upload; HMAC-hashed `anonymous_voting_id` with zero raw IP column on `votes`                     | A4, A9, A10, A17 (`T-107`, `T-109`, `T-209`, `T-504`) |
| `NFR-05` | Rate limiting & abuse resistance (`429`)                                       | Sliding-window rate limiter on OTP, voting, posts, geo suggestions, and uploads with `Retry-After` headers and hashed spike telemetry                                | A4, A10, A17 (`T-107`, `T-109`, `T-209`)              |
| `NFR-06` | Data integrity & auditability                                                  | DB triggers/RLS blocking `UPDATE`/`DELETE` on `availability_logs`, `verification_audit_logs`, and notice history; unique `(actor_scope, idempotency_key)` constraint | A2, A3, A16 (`T-101`, `T-102`, `T-209`, `T-502`)      |
| `NFR-07` | Accessibility (WCAG 2.1 AA in `en` & `bn`)                                     | Semantic HTML landmarks, keyboard-navigable map drawers/controls, high-contrast status tokens, `Noto Sans Bengali` line-height/glyph safety                          | A6, A7, A14, A16 (`T-106`, `T-110`, `T-502`, `T-504`) |
| `NFR-08` | Mobile-first cross-browser PWA (`360px+`, iOS/Android/Desktop)                 | Mobile-first Tailwind layout (`0px` horizontal overflow at `360px`), standard Web Manifest + Service Worker tested on Chromium & WebKit                              | A6, A13, A16 (`T-106`, `T-401`, `T-502`, `T-504`)     |
| `NFR-09` | Observability & safe structured logs                                           | `/api/health` checking DB/storage reachability; JSON logs with `request_id` stripping PII, credentials, and `withheld_review` payloads                               | A2, A4, A18 (`T-101`, `T-209`)                        |
| `NFR-10` | Contract-first governance & quality                                            | OpenAPI spec (`/contracts` via `T-103`), `tsc --noEmit` strict mode (`tsconfig.base.json`), idempotent SQL migrations & seeds in CI                                  | A2, A3, A18 (`T-101`, `T-103`, `T-209`)               |
| `NFR-11` | Map licence & legal compliance                                                 | Mandatory OSM/provider attribution control, tile caching restricted to allowlisted licence-permitting hosts (`FR-OFF-04`), auditable content moderation              | A2, A8, A13, A17 (`T-101`, `T-107`, `T-108`)          |
| `NFR-12` | End-to-end Gate G2 release verification                                        | Automated execution of all 6 Must-Pass Scenarios and 10 Guardrails in staging prior to Gate G2 production sign-off                                                   | A16, A17 (`T-502`, `T-504`, `T-507`)                  |

---

## 5. Downstream Contract Alignment (Wave 1 Handoff)

This architecture establishes the structural baseline for the remaining Wave 1 contracts:

- **`T-103` (OpenAPI Contract — A2):** Defines endpoint groups (`/health`, `/auth`, `/destinations`, `/routes`, `/posts`, `/votes`, `/accommodations`, `/availability`, `/notices`, `/geo-suggestions`, `/offline/packs`, `/admin`) with explicit `idempotency_key`, pagination (`limit <= 20`), bilingual `*_en`/`*_bn` fields, and `401`/`403`/`422`/`429` error envelopes.
- **`T-107` (Threat Model — A17):** Validates RLS boundaries, `withheld_review` isolation, `L0` voting Sybil/burst mitigations, EXIF stripping guarantees, GPX XSS sanitization, and tile-caching compliance.
- **`T-108` (Offline & Sync Contract — A13):** Specifies IndexedDB object stores, `OfflineDestinationPack` payload schema, `sync_queue` state machine, exponential backoff schedule, and `last_synced_at` UI binding rules per `ADR-002`.
- **`T-109` (Voting Integrity Design — A10):** Specifies `anonymous_voting_id` token lifecycle, HMAC hashing, per-identity/per-target rate limits, and anomaly telemetry without storing raw IPs.
