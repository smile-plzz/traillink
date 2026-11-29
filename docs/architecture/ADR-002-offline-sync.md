# ADR-002: Offline-First PWA Caching, Sync & Safety Architecture

- **Status:** Ratified (Gate G1 Approved — Wave 2–5 Baseline)
- **Owner:** A2 (Architect)
- **Date:** 2026-11-27
- **Linked Task:** `T-101`
- **Linked Requirements:** `FR-OFF-01`..`08`, `FR-ACC-10`, `FR-ROUTE-10`, `FR-AVL-09`, `FR-GEO-12`, `FR-POST-11`, `FR-VOT-07`, `FR-LANG-08`, `NFR-02`, `NFR-06`, `NFR-11`
- **Enforces Guardrails:** `G-01`, `G-04`, `G-08`, `G-09`, `G-10`

---

## 1. Context

Trekkers in Bandarban frequently lose cellular connectivity along trails and in remote paras. TrailLink must remain useful offline for reading saved destination intelligence, viewing routes and permitted map regions, switching between Bangla (`bn`) and English (`en`), and drafting posts, geo suggestions, access alerts, or votes for later sync.

At the same time, offline caching introduces severe safety and integrity risks if handled naively:

- Stale official access notices could be mistaken for current/live conditions if not clearly timestamped and disclaimed (`FR-ACC-10`, `G-08`).
- Retried sync requests on flaky 3G/4G connections could create duplicate posts or inflate votes (`NFR-06`).
- Offline-drafted sensitive posts containing tactical/security details must still pass through server-side withholding (`withheld_review`) upon sync (`FR-OFF-08`, `G-04`).
- Caching third-party map tiles without explicit licence permission violates tile provider terms (`FR-OFF-04`, `NFR-11`).

---

## 2. Decision

TrailLink implements a **layered, honesty-first offline architecture** combining a **Service Worker**, a **versioned IndexedDB store**, **explicit destination packs**, and an **idempotent client-server sync queue**.

### 2.1 Storage Partitioning: Service Worker vs IndexedDB

| Layer                              | Mechanism                                    | What It Stores                                                                                                                                                                                                                                              | Eviction & Lifecycle                                                                                                        |
| ---------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **App Shell & Locale Cache**       | Service Worker + CacheStorage                | Next.js app shell routes (`/explore`, `/map`, `/offline`), static JS/CSS, icons, `Noto Sans Bengali` font subsets, and complete `en.json` + `bn.json` i18n bundles (`FR-LANG-08`)                                                                           | Versioned cache names per build; prompts user to reload on SW update without dropping IndexedDB data (`FR-OFF-01`)          |
| **Permitted Map Tile Cache**       | Service Worker / Dedicated Tile CacheStorage | Self-hosted Bandarban **PMTiles / Protomaps** (OSM-derived vector tiles hosted by TrailLink, legally permitting offline region caching per `FR-OFF-04`), bounded at `<= 600` tiles / `<= 12 MB` per pack within the `50 MB` Android soft budget             | Explicit user-managed via Offline Manager; never caches non-allowlisted tile hosts                                          |
| **Structured Offline Packs**       | IndexedDB (`traillink_offline_v1`)           | `destination_packs` store: canonical destination snapshot, bilingual fields/aliases, routes (`LineString` GeoJSON), non-tactical waypoints, latest official notice, latest dual-source availability summary, bounded recent `published` posts (`FR-OFF-02`) | Explicit "Save for Offline" & "Remove Offline Data" controls with MB usage estimate (`FR-OFF-03`)                           |
| **Offline Write Queue & Voter ID** | IndexedDB (`traillink_offline_v1`)           | `sync_queue` store (queued votes, post drafts, geo suggestions, access alerts) and persistent `anonymous_voting_id` (`FR-VOT-02`, `FR-OFF-06`)                                                                                                              | Retained across SW updates and `401` auth expiry; cleared per-item only after confirmed server sync or explicit user cancel |

### 2.2 Downloadable Destination Pack Contract (`OfflineDestinationPack`)

When a user triggers **"Save for Offline"** on a destination (`FR-OFF-02`), the client fetches a deterministic snapshot from the canonical OpenAPI route `GET /api/v1/sync/packs/{destinationId}` (reconciled with `T-108` `L-01`, superseding `/offline/packs/{destinationId}`; paired with self-hosted Bandarban PMTiles region ranges from `GET /api/v1/sync/tile-manifest`) and writes a versioned record to IndexedDB:

- `schema_version`: integer (`1` for MVP)
- `destination_id`: immutable canonical UUID (`FR-GEO-01`)
- `snapshot_generated_at`: ISO-8601 server timestamp (`FR-GEO-12`)
- `last_synced_at`: ISO-8601 client timestamp recorded only after all required pack sections (destination, routes, notice, availability, posts) commit locally
- `destination`: canonical bilingual metadata, hierarchy, coordinates, aliases
- `routes[]`: bilingual route metadata, `LineString` GeoJSON, non-tactical waypoints (`FR-ROUTE-10`)
- `official_notice`: latest `access_notices` snapshot including `status`, `summary_en`, `summary_bn`, `verified_at`, `effective_until`, `source_reference`
- `availability_summary`: latest `provider` (`L3`) and `visitor` (`L1+`) entries kept strictly separate (`FR-AVL-09`, `G-05`)
- `recent_posts[]`: bounded slice (e.g., latest 20 `published` posts only — **never** `withheld_review` or `hidden`)
- `tile_bundle_meta`: `{ provider_id, allowlisted: boolean, tile_count, estimated_bytes, bbox, zoom_range }`

### 2.3 Mandatory Timestamps & "Never Live" Honesty Rule (`G-08`)

Every cached view distinguishes up to three independent timestamps and **never** uses the word `"live"` in English or `"লাইভ"` / equivalent "live" framing in Bangla (`FR-01.08`, `FR-ACC-10`, `FR-OFF-05`):

1. **`verified_at`**: When an `L4` verifier last verified the official access notice.
2. **`observed_at`**: When a trekker or `L3` provider observed trail conditions or accommodation availability.
3. **`last_synced_at`**: When the local device last successfully downloaded/refreshed the offline pack.

When `navigator.onLine === false` OR data is served from IndexedDB cache:

- Official notices **must** display both `verified_at` and `last_synced_at` alongside the mandatory bilingual banner: _"Cached Offline Notice — Verify Locally Before Travel"_ (`FR-ACC-10`).
- Dual-source availability panels **must** display `observed_at` per source and `last_synced_at` for the cached pack (`FR-AVL-06`, `FR-AVL-09`).

### 2.4 Idempotent Sync Queue & Replay Engine (`FR-OFF-06`, `FR-OFF-07`)

All offline-capable mutations (`POST /api/v1/votes`, `POST /api/v1/posts`, `POST /api/v1/suggestions`, `POST /api/v1/notices/alerts`, `POST /api/v1/availability`, and batch `POST /api/v1/sync` capped at **max `20` items per batch** per Gate G1 / `T-108` `L-01`) conform to the following idempotency contract:

- **Client `idempotency_key`:** Generated at draft/action creation time as a UUIDv4 and persisted inside the `sync_queue` item before any network attempt.
- **Queue Item State Machine:**
  - `queued` -> `syncing` -> `synced` (terminal success; optional `synced_withheld` metadata for `withheld_review` posts)
  - `syncing` -> `queued` (transient network/5xx/429 failure backed by **PostgreSQL atomic rate-limit buckets** — zero Redis infra for MVP; increments `attempt_count`, computes `next_retry_at` via exponential backoff + jitter honoring `Retry-After`)
  - `syncing` -> `challenge_required` (`HTTP 428 CHALLENGE_REQUIRED` triggered by voting velocity/burst anomalies; pauses vote item until the user completes the **Cloudflare Turnstile** challenge and replays with `X-Turnstile-Token` / `challenge_token`)
  - `syncing` -> `failed_auth` (`HTTP 401`; **preserves local draft**, pauses item until user re-authenticates, then resets to `queued`)
  - `syncing` -> `failed_conflict` / `failed_validation` (`HTTP 409` or `HTTP 422`; surfaces reason to user in Offline Queue drawer for manual edit/discard with a new `idempotency_key`)
- **Server Deduplication & Dual-Mode Persistence:**
  - Database enforces unique `(actor_scope, idempotency_key)` in `idempotency_records` (where `actor_scope` is `user_id` for authenticated writes or HMAC-hashed `anonymous_voting_id` for `L0` votes).
  - Runs behind the **dual-mode persistence adapter** (`ADR-001` §2.3): Supabase PostgreSQL+PostGIS in production/staging and the local JSON/in-memory store adapter when Supabase env vars are absent, enabling full Wave 2–5 offline/sync & E2E verification locally without live cloud credentials.
  - Replaying a request with an already-completed `idempotency_key` and matching payload hash returns the original stored HTTP status/entity without creating duplicate database rows (`FR-POST-11`, `FR-VOT-07`, `NFR-06`).
  - Reusing an `idempotency_key` with a different payload hash returns `HTTP 409 Conflict`.
- **Foreground & Reconnect Triggers:** Sync runs automatically on `window` `online` event, app foreground/focus, and manual **"Sync Now"** action. Background Push/WebPush notifications are explicitly excluded (`G-10`).

### 2.5 Conflict Surfacing Without Silent Overwrites (`FR-OFF-08`)

TrailLink avoids silent last-write-wins overwrites on shared or safety-critical entities:

- **Official Access Notices:** Cannot be queued offline by `L0`–`L3` users; `L4` notice publishing requires live online session + `supersedes_id` optimistic version check (`HTTP 409` if another `L4` verifier superseded the notice in the meantime).
- **Community Posts & Availability Logs:** New offline posts and availability entries are append-only creations, so they do not overwrite existing records.
- **Author Post Edits (`FR-POST-12`):** Include `expected_updated_at` / `version`; if the post was moderated (`hidden`/`withheld_review`) or edited remotely while offline, the server returns `HTTP 409` and the Offline Queue drawer surfaces the conflict without overwriting.
- **Sensitivity Routing on Replay (`FR-OFF-08`):** On sync replay, queued posts still pass through the server sensitivity classifier (`FR-POST-08`). If matched, the server stores `status: "withheld_review"` and returns `{ status: "withheld_review" }` (omitting sensitive content from public caches). The client marks the local queue item `synced` with an informational notice explaining the post is held for safety review, and removes any sensitive draft text from public local cache views.

### 2.6 Offline Map Tile Compliance Boundary (`FR-OFF-04`, `NFR-11`)

- **Locked Gate G1 Tile Source:** TrailLink hosts **self-hosted Bandarban PMTiles / Protomaps** (OSM-derived vector tiles hosted by TrailLink under ODbL + TrailLink offline caching grant), legally permitting bounded offline region caching (`FR-OFF-04`, `NFR-11`).
- Tile caching is gated by the runtime manifest (`GET /api/v1/sync/tile-manifest`, `offlineCacheAllowed === true` + strict origin allowlist).
- If an environment disables offline tile caching (`offlineCacheAllowed === false`) or an origin is not allowlisted, "Save for Offline" skips base tile download while still saving canonical destination data, GeoJSON routes, waypoints, official notice, and availability.
- Downloads enforce hard caps (**`<= 600` tiles / `<= 12 MB` per destination pack**, **`50 MB` Android soft total offline budget**) and gracefully render an offline vector/coordinate grid with saved GeoJSON routes and pins for any uncached zoom level or out-of-bounds pan (`FR-05.08`).

---

## 3. Consequences

### Positive

- **Zero duplicate writes on unstable 3G/4G networks:** Client UUID `idempotency_key` + DB uniqueness constraint makes retries safe across browser reloads and network drops.
- **Safety invariants survive offline mode:** Cached notices always reveal staleness (`verified_at` + `last_synced_at` + offline banner), and queued sensitive posts cannot bypass `withheld_review`.
- **Predictable cross-browser behavior:** Explicit IndexedDB + foreground sync works identically across Android Chrome, Desktop Firefox/Chrome, and iOS Safari without relying on Background Sync APIs unavailable on WebKit.

### Negative / Trade-Offs

- **Offline photo attachments increase queue complexity:** Binary blobs stored in IndexedDB can consume significant quota on low-end phones. Offline drafts with photos enforce a hard cap of **max `3` photos per post** and **`<= 1.5 MB` upload per image** (`<= 60 KB` offline pack thumbnails), downscaled client-side before storing in IndexedDB and uploaded via the Node.js `sharp` EXIF-stripping endpoint (`POST /api/v1/media/uploads`) during sync (reconciled across `T-103` and `T-108` `L-01`).
- **Manual conflict resolution UX required:** Refusing silent overwrites means `T-108` and `A13`/`A6` must provide clear bilingual queue-item states (`failed_auth`, `failed_conflict`, `failed_validation`) in the Offline Queue drawer.

---

## 4. Alternatives Considered

1. **Silent Last-Write-Wins (CRDT/Timestamp Merge) for Edits & Notices:** Rejected because silent overwrites on access notices or moderated posts violate `G-01` (L4 authority) and `G-04` (moderation/withholding safety).
2. **Workbox Background Sync Only:** Rejected because iOS Safari lacks reliable `SyncManager` support (`NFR-08`) and offers no unified UI state machine for `401` re-auth or `withheld_review` feedback.
3. **Unrestricted Third-Party OSM Tile Scraping into CacheStorage:** Rejected as a direct licence/legal violation (`NFR-11`, `FR-OFF-04`).
4. **Automatic Machine Translation of Offline Posts:** Rejected because silent translation of trail/safety claims introduces distortion risk (`FR-LANG-04`).
