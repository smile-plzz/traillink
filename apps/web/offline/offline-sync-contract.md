# TrailLink Offline & Sync Contract (`T-108`)

- **Owner:** `A13 (Offline & PWA)`
- **Task:** `T-108`
- **Status:** `Wave 1 Contract — Ready for Gate G1 Review`
- **Last Updated:** `2026-11-27`
- **Target Region & Devices:** Bandarban, Bangladesh — mobile-first (`360px+`), low-end Android Chrome & iOS Safari PWA, unstable 2G/3G/4G and zero-signal trail environments
- **Linked Architecture & Policies:**
  - `docs/architecture/overview.md` (`T-101`)
  - `docs/architecture/ADR-002-offline-sync.md` (`T-101`)
  - `docs/policy/trust-policy.md` (`POL-TRUST-001`, `T-105`)
  - `apps/web/i18n/localisation-spec.md` & `apps/web/i18n/glossary-core.json` (`T-110`)
  - `apps/web/auth/permission-matrix.md` (`T-104`)
  - `db/schema-logical.sql` (`T-102`)
- **Linked Requirements & Guardrails:** `FR-OFF-01`–`08`, `FR-ACC-10`, `FR-AVL-09`, `FR-GEO-12`, `FR-ROUTE-10`, `FR-POST-04`, `FR-POST-07`, `FR-POST-08`, `FR-POST-11`, `FR-VOT-02`, `FR-VOT-07`, `FR-VOT-09`, `FR-LANG-08`, `NFR-01`, `NFR-02`, `NFR-04`, `NFR-06`, `NFR-08`, `NFR-11`; Guardrails `G-01`–`G-10`.

---

## 1. Contract Purpose & Non-Negotiable Invariants

This document defines the exact client-server and local storage contract for TrailLink's offline-capable Progressive Web App (PWA). Every Wave 2–5 implementation in `/apps/web/offline`, `/apps/web/server`, `/contracts/openapi.yaml` (`T-103`), and UI surfaces (`explore`, `map`, `routes`, `posts`, `voting`, `providers`, `notices`) **MUST** obey these invariants:

1. **Offline Honesty (`G-08`, `FR-OFF-05`, `FR-ACC-10`):** Cached data is never described as `"live"` (`"লাইভ"`). Every cached notice displays both `verified_at` and `last_synced_at` plus the explicit `"Cached Offline Notice — Not Live"` warning banner.
2. **Official Authority Never Mutated Offline (`G-01`, `FR-ACC-02`):** `access_notices` cannot be authored or queued offline by any tier (`L0`–`L4`). Offline `L1+` users may queue `access_notice_alerts` (`notice_verification_queue`), which never alter cached or server official statuses automatically.
3. **Safety Withholding Survives Offline Replay (`G-04`, `FR-OFF-08`, `FR-POST-07`, `FR-POST-08`):** Offline-drafted community posts are evaluated by the Section 7.4 bilingual sensitivity classifier upon sync replay. Matched or self-flagged drafts enter `withheld_review` (`under_review`) on the server and are immediately purged from public local caches.
4. **Zero Duplicate Writes (`FR-OFF-07`, `NFR-06`):** Every offline-creatable mutation generates a client-side UUIDv4 `idempotency_key` at draft creation time. Retries never duplicate rows.
5. **No Silent Overwrites (`FR-OFF-08`, `ADR-002`):** Conflicting edits (`HTTP 409`) and validation/permission rejections (`HTTP 422`/`403`) pause in the queue and surface bilingual explanations to the user.
6. **Unsynced User Drafts Are Sacred:** Quota pressure and LRU eviction **never** delete `queued`, `syncing`, or `failed_*` user drafts or their staged media.
7. **Tile Licence Compliance (`FR-OFF-04`, `NFR-11`):** Base map tiles are cached **only** when the configured provider passes the explicit licence allowlist (`offlineCacheAllowed === true`).
8. **Scope Exclusions (`G-10`):** No background Push/WebPush (`PushManager`), no live GPS track recording, no turn-by-turn navigation, and no `organiser` expedition sync objects exist in Release 1 MVP.

---

## 2. Cache Scope & Storage Architecture

TrailLink partitions local persistence across **Service Worker `CacheStorage`** (static shell, bilingual dictionaries, EXIF-stripped thumbnails, and permitted map tiles) and **IndexedDB `traillink_offline_v1`** (structured destination packs, preferences, anonymous voter ID, sync queue, and staged upload blobs).

### 2.1 Service Worker & `CacheStorage` Partitioning (`FR-OFF-01`, `FR-OFF-04`, `FR-LANG-08`)

| Cache Name                 | Contents                                                                                                                                                                                                                                                                           | Cache Strategy                                                                                                                                                                           | Lifecycle & Update Rules                                                                                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tl-app-shell-v<build_id>` | App shell routes (`/`, `/explore`, `/map`, `/offline`, offline fallback page), Next.js static JS/CSS chunks, `manifest.webmanifest`, PWA icons, `Noto Sans Bengali` font subsets (`400`–`700`), Latin UI font, and **complete `en.json` + `bn.json` i18n bundles** (`FR-LANG-08`). | Precache on SW `install`; `CacheFirst` for hashed `/_next/static/*` & fonts; `StaleWhileRevalidate` / `NetworkFirst` with `4s` timeout falling back to cached shell for navigation HTML. | Versioned per build ID. New SW enters `waiting` state and prompts user (`"Update ready — Reload"`); **never** calls `skipWaiting()` destructively mid-form and **never** touches `IndexedDB`. |
| `tl-media-thumbs-v1`       | Compressed, EXIF-stripped WebP/AVIF thumbnails (`<= 60 KB` each) from `published` posts inside saved destination packs (`<= 20` thumbs/pack).                                                                                                                                      | Explicit write during `"Save for Offline"` pack fetch (skipped if `data_saver_mode = true`); `CacheFirst` when offline.                                                                  | Subject to LRU eviction (Tier 3) when storage budget is tight; deleted immediately when parent pack is removed or parent post becomes `hidden`/`withheld_review`.                             |
| `tl-map-tiles-v1`          | Raster or vector map tiles strictly from **licence-allowlisted tile origins** within a saved destination's bounding box and zoom range (`FR-OFF-04`).                                                                                                                              | Explicit write during `"Save for Offline"` **only if** `tileProviderConfig.offlineCacheAllowed === true`; `CacheFirst` offline, `NetworkFirst` / `CacheFirst` with max-age online.       | Bounded per-pack (`<= 600` tiles / `<= 12 MB`) and globally (`<= 35 MB`). Subject to LRU eviction (Tier 2). **Zero** passive caching of non-allowlisted hosts.                                |

#### Tile Provider Allowlist & Graceful Fallback (`FR-OFF-04`, `FR-05.08`, `NFR-11`)

```ts
export interface TileProviderOfflineConfig {
  provider_id: string; // e.g., 'osm-custom-protomaps' | 'maptiler-free-no-cache'
  allowlisted_origins: string[]; // Exact HTTPS origins permitted for CacheStorage
  offlineCacheAllowed: boolean; // Must be explicitly true; defaults to false
  licence_id: string; // e.g., 'ODbL-1.0+provider-offline-grant'
  attribution_text: string; // Mandatory OSM + provider credit
  min_zoom: number; // e.g., 10
  max_zoom: number; // e.g., 15 (caps exponential tile explosion)
  max_tiles_per_pack: number; // Default: 600
  max_bytes_per_pack: number; // Default: 12 * 1024 * 1024 (12 MB)
}
```

- **When `offlineCacheAllowed === false` (or origin is not in `allowlisted_origins`):**
  - `"Save for Offline"` completes **without** writing any tiles to `tl-map-tiles-v1`.
  - Pack records `tile_bundle_meta.allowlisted = false`, `tile_count = 0`, and UI informs the user: `"Destination data, routes & notices saved offline. Base map tiles cannot be cached under current map provider licence."`
- **Graceful Offline Map Degradation (`FR-05.08`):**
  - For any uncached zoom level or panned region outside cached bounds, the MapLibre style source intercepts tile errors cleanly without uncaught promise rejections and renders a subtle vector coordinate grid (`#E2E8F0`) beneath saved GeoJSON destination pins, `LineString` routes, and non-tactical waypoints.

---

### 2.2 IndexedDB Schema: `traillink_offline_v1` (`version = 1`)

Database name: **`traillink_offline_v1`** | Schema version: **`1`**

#### Object Store Overview

| Store Name          | `keyPath`         | `autoIncrement` | Indexes                                                                                              | Purpose & Retention                                                                                                                                                                                                                                                   |
| ------------------- | ----------------- | --------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_preferences`   | `key`             | `false`         | —                                                                                                    | Persistent `locale` (`'en' \| 'bn'`), `anonymous_voting_id` (UUIDv4, `FR-VOT-02`), `data_saver_mode`, `last_catalog_sync_at`, `storage_persist_granted`. **Never LRU-evicted.**                                                                                       |
| `catalog_index`     | `destination_id`  | `false`         | `by_slug` (unique), `by_upazila_slug`                                                                | Lightweight bilingual summary + aliases for all seeded canonical Bandarban destinations (`<= 200 KB` total) so `/explore` search, Banglish transliteration (`FR-LANG-05`), and map pins work offline even for non-packed destinations (marked `"Not saved offline"`). |
| `destination_packs` | `destination_id`  | `false`         | `by_slug` (unique), `by_last_synced_at`, `by_last_accessed_at`                                       | Full `OfflineDestinationPack` snapshots saved via `"Save for Offline"` (`FR-OFF-02`).                                                                                                                                                                                 |
| `sync_queue`        | `queue_id`        | `false`         | `by_status`, `by_next_retry_at`, `by_created_at`, `by_idempotency_key` (unique), `by_destination_id` | Persistent outbound mutation queue (`post_create`, `post_edit`, `vote_cast`, `availability_update`, `destination_suggestion`, `access_notice_alert`). **Never LRU-evicted.**                                                                                          |
| `staged_media`      | `staged_media_id` | `false`         | `by_queue_id`, `by_created_at`                                                                       | Client-compressed image `Blob`s attached to queued `post_create` drafts pending upload. Protected while linked queue item is unsynced.                                                                                                                                |

---

### 2.3 `OfflineDestinationPack` Payload Schema (`FR-OFF-02`, `FR-GEO-12`, `FR-ROUTE-10`, `FR-AVL-09`)

Fetched deterministically from `GET /api/v1/offline/packs/{destinationId}` (gzip/brotli compressed JSON) and committed atomically to `destination_packs` after all sections validate:

```ts
export interface OfflineDestinationPack {
  schema_version: 1;
  destination_id: string; // Immutable canonical UUID (FR-GEO-01)
  slug: string; // Immutable ASCII kebab-case URL slug
  current_revision: number;

  // Timestamps (UTC ISO-8601)
  snapshot_generated_at: string; // Server generation timestamp
  last_synced_at: string; // Client timestamp written ONLY after full pack commit
  last_accessed_at: string; // Client timestamp updated on offline read (LRU metric)
  estimated_bytes: number; // Sum of serialized pack JSON + cached thumbs + cached tiles

  // 1. Canonical Bilingual Destination Metadata (FR-GEO-01..04, FR-LANG-03, FR-LANG-05)
  destination: {
    destination_type:
      | 'peak'
      | 'waterfall'
      | 'lake'
      | 'para'
      | 'valley'
      | 'trailhead'
      | 'viewpoint'
      | 'ridge'
      | 'river_crossing'
      | 'hub'
      | 'other';
    name_en: string;
    name_bn: string;
    summary_en: string;
    summary_bn: string;
    season_notes_en: string | null;
    season_notes_bn: string | null;
    difficulty: 'easy' | 'moderate' | 'hard' | 'challenging' | 'expert' | null;
    elevation_m: number | null;
    centroid: { lat: number; lng: number }; // SRID 4326 WGS84
    bbox: [number, number, number, number]; // [minLng, minLat, maxLng, maxLat]
    admin_hierarchy: {
      district_en: string;
      district_bn: string;
      upazila_slug: string;
      upazila_en: string;
      upazila_bn: string;
      union_en: string | null;
      union_bn: string | null;
    };
    aliases: Array<{
      value: string;
      kind:
        | 'canonical'
        | 'short'
        | 'transliteration'
        | 'phonetic_alias'
        | 'local_indigenous'
        | 'historical';
      language_code: 'en' | 'bn' | 'und';
      normalized_text: string;
    }>;
  };

  // 2. Routes & Non-Tactical Waypoints (FR-ROUTE-01, FR-ROUTE-04, FR-ROUTE-10)
  routes: Array<{
    route_id: string;
    slug: string;
    version_number: number;
    title_en: string;
    title_bn: string;
    summary_en: string;
    summary_bn: string;
    route_source_type: 'canonical' | 'community_contributed';
    difficulty: 'easy' | 'moderate' | 'hard' | 'challenging' | 'expert';
    distance_km: number;
    elevation_gain_m: number | null;
    elevation_loss_m: number | null;
    estimated_duration_hr: number | null;
    season_notes_en: string | null;
    season_notes_bn: string | null;
    // Simplified GeoJSON LineString capped <= 10,000 vertices (FR-ROUTE-09)
    geometry: {
      type: 'LineString';
      coordinates: Array<[number, number]>; // [lng, lat]
    };
    waypoints: Array<{
      stop_id: string;
      stop_order: number;
      stop_type:
        | 'trailhead'
        | 'water_source'
        | 'para_stop'
        | 'ridge'
        | 'landmark'
        | 'viewpoint'
        | 'junction'
        | 'camp_spot'
        | 'end_point';
      name_en: string;
      name_bn: string;
      notes_en: string | null;
      notes_bn: string | null;
      lat: number;
      lng: number;
      elevation_m: number | null;
      distance_from_start_km: number | null;
    }>;
  }>;

  // 3. Latest Official Access Notice Snapshot (FR-ACC-01..10, G-01, G-08)
  official_notice: {
    notice_id: string | null; // null only if destination has no notice row yet
    restriction_type:
      'open' | 'restricted' | 'permit_required' | 'closed' | 'seasonal_closure' | 'unverified';
    verification_status: 'officially_verified' | 'unverified' | 'outdated' | 'disputed';
    summary_en: string;
    summary_bn: string;
    permit_guidance_en: string | null;
    permit_guidance_bn: string | null;
    source_type: string | null;
    source_reference: string | null;
    verified_at: string | null; // ISO-8601; required whenever notice_id != null
    effective_at: string | null;
    expires_at: string | null; // Maps to effective_until
    verifier_tier_snapshot: 'L4' | null;
    has_pending_alert: boolean; // Surfaces disputed / re-verification indicator without mutating status
  };

  // 4. Dual-Source Availability Snapshots (FR-AVL-03, FR-AVL-09, G-05)
  availability_snapshots: Array<{
    listing_id: string;
    slug: string;
    name_en: string;
    name_bn: string;
    listing_type: 'para_homestay' | 'community_lodge' | 'eco_cottage' | 'camp_shelter' | 'other';
    max_capacity: number | null;
    facilities: Record<string, boolean | string>;
    contact_guidance_en: string | null;
    contact_guidance_bn: string | null;
    // Strictly separate provider (L3) and visitor (L1+) latest claims — NEVER blended
    latest_provider: OfflineAvailabilityClaim | null;
    latest_visitor: OfflineAvailabilityClaim | null;
  }>;

  // 5. Bounded Published Community Posts (max 20, NEVER withheld_review/hidden/removed)
  recent_posts: Array<{
    post_id: string;
    route_id: string | null;
    author_id: string;
    author_display_name: string;
    author_tier_snapshot: 'L1' | 'L2' | 'L3' | 'L4';
    category:
      'trail_condition' | 'water_weather' | 'transport' | 'general_note' | 'sensitive_safety';
    language: 'en' | 'bn';
    title: string | null;
    body: string; // Only published body OR moderator-sanitized summary
    is_sanitized_summary: boolean;
    moderation_status: 'published' | 'flagged' | 'restricted';
    verification_status:
      | 'unverified'
      | 'recent_visitor_report'
      | 'community_corroborated'
      | 'locally_confirmed'
      | 'disputed'
      | 'outdated';
    observed_at: string;
    published_at: string;
    edited_at: string | null;
    vote_counts: {
      helpful: number;
      outdated: number;
      authenticated_votes: number;
      anonymous_votes: number;
      viewer_vote: 'useful' | 'outdated' | null; // Optional if fetched with voter identity
    };
    media_thumbnails: Array<{
      media_id: string;
      cache_key: string; // Key inside CacheStorage 'tl-media-thumbs-v1'
      mime_type: 'image/webp' | 'image/jpeg' | 'image/png';
      bytes: number;
      width_px: number;
      height_px: number;
      caption_en: string | null;
      caption_bn: string | null;
      exif_gps_verified_absent: true; // Always true for cached thumbnails (G-09)
    }>;
  }>;

  // 6. Tile Bundle Metadata (FR-OFF-04)
  tile_bundle_meta: {
    provider_id: string;
    allowlisted: boolean;
    licence_id: string | null;
    tile_count: number;
    estimated_bytes: number;
    bbox: [number, number, number, number];
    zoom_range: [number, number] | null; // e.g., [11, 14] or null if tiles not cached
    cache_keys: string[];
  };
}

export interface OfflineAvailabilityClaim {
  update_id: string;
  source_type: 'provider' | 'visitor';
  submitter_tier_snapshot: 'L1' | 'L2' | 'L3' | 'L4';
  availability_status: 'available' | 'limited' | 'full' | 'closed' | 'unknown';
  capacity: number | null;
  food_available: boolean | null;
  water_available: boolean | null;
  note_en: string | null;
  note_bn: string | null;
  note_language: 'en' | 'bn' | null;
  observed_at: string;
  submitted_at: string;
}
```

#### Security Filter on Pack Generation (`G-04`, `G-09`)

- Server endpoint `GET /api/v1/offline/packs/{destinationId}` **MUST** query `v_public_posts` / `published` + `restricted` (`is_sanitized_summary = true`) posts **only**, and `media` rows with `moderation_status = 'published'` AND `exif_gps_verified_absent = TRUE`.
- `withheld_review` (`under_review`), `hidden`, and `removed` posts or raw `post_revisions` (`is_quarantined = TRUE`) are **never** serialized into offline packs.

---

## 3. Cached Access Notice Display Contract (`G-08`, `FR-ACC-10`, `FR-OFF-05`)

Whenever `navigator.onLine === false` OR a destination/route/notice/availability view is hydrated from IndexedDB `destination_packs`:

### 3.1 Mandatory Metadata & Warning Banner

1. **Dual Mandatory Timestamps (`FR-ACC-10`):**
   - **Official Access Notices** MUST simultaneously display:
     - `verified_at` (when the `L4` verifier confirmed the notice; or `"Unverified"` if `notice_id === null`)
     - `last_synced_at` (when the local device last committed the offline pack)
   - **Dual-Source Availability Panels** (`Provider Update` & `Visitor Report`) and **Community Posts** MUST display:
     - `observed_at` (independent per record/source)
     - `last_synced_at` (pack sync timestamp)
   - All timestamps MUST be formatted in `Asia/Dhaka` (`UTC+06:00`) using the Gregorian calendar (`en-GB` / `bn-BD-u-ca-gregory` per `T-110`).

2. **Explicit `"Cached Offline Notice — Not Live"` Warning Banner (`FR-OFF-05`, `G-08`):**
   - Rendered prominently at the top of the cached Official Access Notice Banner and persisted in the page top strip (never truncated or collapsible):
   - **English (`en`):** `"Cached Offline Notice — Not Live. Verify locally before travel."` _(maps to `common.trust.cached_not_live` / `notices.offline.cached_warning_banner`)_
   - **Bangla (`bn`):** `"অফলাইনে সংরক্ষিত নোটিশ — এটি লাইভ তথ্য নয়। ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন।"`
   - **Strict Anti-"Live" Rule:** The word `"live"` (or Bangla `"লাইভ"`) may **only** appear in the negative disclaimer `"Not Live"` / `"লাইভ তথ্য নয়"`, and **never** in any positive badge, indicator, or availability/notice status label (`FR-01.08`, `FR-AVL-06`, `POL-TRUST-001` §1.4).

### 3.2 Offline Staleness & Expiry Evaluation (`POL-TRUST-001` §3, `FR-ACC-07`)

The offline client MUST evaluate **two independent staleness axes** against the device's current clock (`now = Date.now()`):

1. **Content Verification Freshness (from `verified_at` / `expires_at` or `observed_at`):**
   - Uses `POL-TRUST-001` Section 3 thresholds:
     - Time-bounded notice (`expires_at != null`): `stale` immediately when `now >= Date.parse(expires_at)` -> displays `"Expired / Needs L4 Re-verification"` (`"মেয়াদোত্তীর্ণ / L4 পুনরায় যাচাই প্রয়োজন"`).
     - Open-ended notice (`expires_at == null`): `fresh` (`<= 7d`), `aging` (`> 7d – 14d`), `stale` (`> 14d`).
     - Availability (`provider` / `visitor`): `fresh` (`<= 48h`), `aging` (`> 48h – 96h`), `stale` (`> 96h`).
     - Community posts: `water_weather` (`48h / 96h`), `trail_condition` (`7d / 14d`), `transport` (`7d / 21d`), `general_note` (`30d / 90d`).
   - **No Auto-Flip Rule (`G-01`):** Passing `expires_at` or `stale` thresholds **never** changes `restriction_type` (e.g., `closed` or `permit_required` remains displayed alongside the stale warning).

2. **Sync Age Threshold (from `last_synced_at`):**

| Sync Age (`now - last_synced_at`) | State Key     | UI Indicator (`en`)                                                               | UI Indicator (`bn`)                                                             |
| --------------------------------- | ------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `0 – 24 hours`                    | `sync_recent` | `Synced <relative_age> ago (Offline Copy)`                                        | `<relative_age> আগে সিঙ্ক করা (অফলাইন কপি)`                                      |
| `> 24 – 72 hours`                 | `sync_aging`  | `Sync Aging (<hours>h old) — Refresh when signal returns`                         | `সিঙ্ক পুরোনো হচ্ছে (<hours> ঘণ্টা আগে) — নেটওয়ার্ক পেলে হালনাগাদ করুন`               |
| `> 72 hours`                      | `sync_stale`  | `Stale Offline Sync (> 3 days old) — Conditions may have changed; refresh online` | `পুরোনো অফলাইন সিঙ্ক (৩ দিনের বেশি) — পরিস্থিতি বদলাতে পারে; অনলাইনে হালনাগাদ করুন` |

> **Device Clock Skew Guard:** If `Date.now() < Date.parse(last_synced_at) - 300_000` (device clock reset backwards by > 5 min), display `"Device clock mismatch — verify date & access locally"` (`"ডিভাইসের ঘড়িতে অসামঞ্জস্য — স্থানীয়ভাবে তারিখ ও প্রবেশাধিকার যাচাই করুন"`).

---

## 4. Draft Queue & Idempotency Rules (`FR-OFF-04`–`07`)

### 4.1 Supported Offline Operations vs Online-Only Operations

| Operation (`queue_item.operation`) | Target Endpoint                                 | Minimum Tier                                   | Actor Identity Scope                                     | Supported Offline?                                   |
| ---------------------------------- | ----------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| `vote_cast`                        | `POST /api/v1/votes`                            | `L0+`                                          | `user_id` (if signed in) or `anonymous_voting_id` (`L0`) | **Yes**                                              |
| `post_create`                      | `POST /api/v1/posts` (+ `/api/v1/media/upload`) | `L1+`                                          | `user_id`                                                | **Yes**                                              |
| `post_edit`                        | `PATCH /api/v1/posts/{postId}`                  | `L1+` (own ordinary post)                      | `user_id`                                                | **Yes** (with `expected_updated_at`)                 |
| `availability_update`              | `POST /api/v1/availability`                     | `L1+` (`visitor`) / `L3 provider` (`provider`) | `user_id`                                                | **Yes**                                              |
| `destination_suggestion`           | `POST /api/v1/geo-suggestions`                  | `L1+`                                          | `user_id`                                                | **Yes**                                              |
| `access_notice_alert`              | `POST /api/v1/notices/alerts`                   | `L1+`                                          | `user_id`                                                | **Yes**                                              |
| `access_notice_publish`            | `POST /api/v1/notices`                          | `L4`                                           | `user_id`                                                | **No** (`L4` live-only per `ADR-002` §2.5)           |
| `route_proposal_create`            | `POST /api/v1/routes/proposals`                 | `L2+`                                          | `user_id`                                                | **No** (GPX/GeoJSON sanitization online-only in MVP) |
| `admin_moderation` / `geo_merge`   | `/api/v1/admin/*`                               | `admin` / `L4`                                 | `user_id`                                                | **No** (live review required)                        |

### 4.2 Client-Generated `idempotency_key` & `sync_queue` Record Schema

- Every queued item generates a fresh **UUIDv4** `idempotency_key` (`crypto.randomUUID()`) at the moment the user taps **Submit / Vote / Save Draft** offline.
- The `idempotency_key` is persisted inside `sync_queue` **before** any network request is attempted and remains **immutable** across automatic retries, browser reloads, SW restarts, and `401` re-authentication cycles.
- If the user **edits** a `failed_validation` or `failed_conflict` item to change its payload, the client **MUST** assign a brand-new UUIDv4 `idempotency_key` before re-queuing (preventing `409 IDEMPOTENCY_PAYLOAD_MISMATCH`).

```ts
export type SyncOperationType =
  | 'vote_cast'
  | 'post_create'
  | 'post_edit'
  | 'availability_update'
  | 'destination_suggestion'
  | 'access_notice_alert';

export type SyncQueueStatus =
  | 'queued' // Waiting for connectivity or retry window
  | 'syncing' // Network request in flight (lock held by active tab)
  | 'synced' // Confirmed by server (terminal)
  | 'failed_auth' // HTTP 401 — paused until user signs in; draft preserved
  | 'failed_conflict' // HTTP 409 — requires user resolution (stale revision / target frozen)
  | 'failed_validation' // HTTP 422 — requires user edit (bounds / future date / missing field)
  | 'failed_forbidden' // HTTP 403 — suspended account / revoked L3 assignment / tier denied
  | 'failed_retry_exhausted'; // Exceeded max automatic retries; awaits manual "Retry Now"

export interface SyncQueueItem<TPayload = unknown> {
  queue_id: string; // Local UUIDv4 primary key
  idempotency_key: string; // Client UUIDv4 sent to server
  operation: SyncOperationType;
  destination_id: string | null; // For UI grouping & pack linkage
  destination_name_en: string | null;
  destination_name_bn: string | null;
  target_id: string | null; // e.g., post_id for vote_cast/post_edit, listing_id for availability_update
  actor_hint: {
    user_id: string | null; // Null for L0 anonymous vote
    anonymous_voting_id: string | null; // Set for L0 vote_cast
  };
  payload: TPayload; // Canonical request DTO (excluding binary Blobs)
  payload_sha256: string; // Client-computed SHA-256 of canonicalized payload
  staged_media_ids: string[]; // References staged_media.staged_media_id
  uploaded_media_ids: string[]; // Populated incrementally as staged media uploads succeed
  status: SyncQueueStatus;
  attempt_count: number;
  max_attempts: number; // Default: 8
  created_at: string; // UTC ISO-8601
  updated_at: string; // UTC ISO-8601
  next_retry_at: string | null; // UTC ISO-8601
  last_http_status: number | null;
  last_error_code: string | null;
  last_error_message_en: string | null;
  last_error_message_bn: string | null;
  server_result: {
    entity_id: string;
    moderation_status?: 'published' | 'withheld_review' | 'under_review';
    synced_at: string;
  } | null;
}
```

#### Per-Operation Payload Requirements

- **`post_create`:** `{ destination_id, route_id?, category, language: 'en' | 'bn', title?, body, observed_at, sensitivity_flagged_by_user: boolean, media_ids: string[], idempotency_key }`
- **`post_edit`:** `{ post_id, expected_updated_at, category?, language?, title?, body?, observed_at?, sensitivity_flagged_by_user?, idempotency_key }`
- **`vote_cast`:** `{ post_id, vote_category: 'useful' | 'not_useful' | 'corroborate' | 'outdated', is_active: boolean, anonymous_voting_id?: string, idempotency_key }`
- **`availability_update`:** `{ listing_id, source_type: 'provider' | 'visitor', availability_status: 'available' | 'limited' | 'full' | 'closed' | 'unknown', capacity?, food_available?, water_available?, note_en?, note_bn?, note_language?, observed_at, idempotency_key }`
- **`destination_suggestion`:** `{ target_destination_id?, suggestion_type, proposed_name_en?, proposed_name_bn?, proposed_aliases?, proposed_centroid?, proposed_payload?, rationale, idempotency_key }`
- **`access_notice_alert`:** `{ access_notice_id?, target_type: 'destination' | 'route' | 'administrative_area', destination_id?, route_id?, administrative_area_id?, alert_type, reason, source_clue?, idempotency_key }`

### 4.3 Retry Backoff & Foreground Sync Scheduler

- **Sync Triggers (No Background Push — `G-10`):**
  1. `window.addEventListener('online', ...)`
  2. `document.addEventListener('visibilitychange', ...)` when `visibilityState === 'visible'` and `navigator.onLine === true`
  3. App startup / hydration check when `navigator.onLine === true`
  4. Successful re-authentication callback (promotes all `failed_auth` items back to `queued` with `next_retry_at = now` and preserves original `idempotency_key`)
  5. Explicit **"Sync Now"** / **"Sync All Now"** user action in `/offline` or Offline Queue Drawer (resets `failed_retry_exhausted` and `queued` items to immediate execution)
- **Single-Runner Concurrency Lock:** Acquire Web Locks API (`navigator.locks.request('traillink_sync_runner', { ifAvailable: true }, ...)`) with fallback `localStorage` lease lock (`30s` TTL) so multiple open browser tabs never race on the same `sync_queue` item.
- **Execution Order:** FIFO by `created_at`, prioritizing `vote_cast` and `access_notice_alert` ahead of heavy media uploads on slow 3G, **except** if a `post_edit` references a `post_id` created in an earlier `post_create` item that has not yet synced (must wait or resolve server `entity_id`).
- **Exponential Backoff with Full Jitter:**
  - `baseDelayMs = 5_000` (5 seconds)
  - `maxDelayMs = 900_000` (15 minutes)
  - `expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt_count))`
  - `jitteredDelay = Math.floor(Math.random() * expDelay * 0.5 + expDelay * 0.5)` (50%–100% bounded jitter to prevent thundering herds when trailhead signal returns)
  - If server returns `HTTP 429` with `Retry-After` header (seconds or HTTP-date), `next_retry_at = now + Math.max(jitteredDelay, retryAfterMs)`.
  - After `attempt_count >= max_attempts` (`8`), transition to `failed_retry_exhausted` so the battery is not drained; user can tap `"Retry Now"` anytime.

### 4.4 Server-Side Deduplication Contract (for `A2` OpenAPI & `A4` Backend / `/sync`)

Whether the client invokes individual endpoints (`POST /api/v1/posts`, `POST /api/v1/votes`, etc.) or a unified batch endpoint `POST /api/v1/sync`, the backend (`A4`) MUST enforce identical deduplication semantics:

1. **Actor Scope Derivation:**
   - Authenticated writes (`posts`, `availability_updates`, `destination_suggestions`, `access_notice_alerts`, authenticated `votes`): `actor_scope = 'user:' + auth.user_id`.
   - Unauthenticated `L0` votes: `actor_scope = 'anon:' + hmac_sha256(ANONYMOUS_VOTING_HMAC_SECRET, anonymous_voting_id)`.
2. **Database Uniqueness Enforcement (`db/schema-logical.sql` + `idempotency_records`):**
   - Domain tables enforce unique keys:
     - `posts(author_id, idempotency_key)`
     - `votes(vote_identity_id, idempotency_key)`
     - `availability_updates(submitted_by, idempotency_key)`
     - `destination_suggestions(submitted_by, idempotency_key)`
     - `access_notice_alerts(reported_by, idempotency_key)`
   - Dedicated `idempotency_records(actor_scope, endpoint, idempotency_key)` table stores `request_sha256` (canonical JSON hash excluding transient transport headers), `response_status`, `response_body` (sanitized), and `created_at` (minimum retention: **30 days**).
3. **Replay Rules:**
   - **New key:** Execute validation, RBAC `(role, verification_tier)`, sensitivity classifier, and domain insert atomically; persist `idempotency_records` inside the same DB transaction; return `201 Created` (or `200 OK` for vote toggle).
   - **Existing key + identical `request_sha256`:** Short-circuit before mutation and return the exact stored `response_status` and `response_body` (with header `X-Idempotency-Replayed: true`). **Zero duplicate rows created.**
     - _Sensitivity Replay Guard:_ If the original post landed in `withheld_review`, the cached `response_body` MUST contain only `{ post_id, moderation_status: "withheld_review", message_key: "posts.withheld.author_confirmation_body" }` — never echoing raw sensitive text or rule hits.
   - **Existing key + different `request_sha256`:** Return `HTTP 409 Conflict` (`code: "IDEMPOTENCY_PAYLOAD_MISMATCH"`).
   - **Existing key currently in-flight:** Return `HTTP 409 Conflict` (`code: "IDEMPOTENCY_IN_PROGRESS"`, retryable by client without changing `idempotency_key`).
4. **Optional Batch Sync Endpoint (`POST /api/v1/sync`):**
   - Accepts `{ items: Array<{ queue_id: string, operation: SyncOperationType, idempotency_key: string, payload: object }> }` (max `20` items per batch).
   - Executes each item independently through the exact same validation, RBAC, sensitivity classifier, and idempotency guard (never rolling back item A because item B failed `422`/`409`).
   - Returns `HTTP 200` with `{ results: Array<{ queue_id, idempotency_key, status: number, replayed: boolean, body?: object, error?: { code, message_key, retry_after_sec? } }> }`.

### 4.5 Offline Media Attachment Staging & Upload Flow (`FR-POST-04`, `G-09`)

1. **Client Pre-Queue Optimization (before writing to `staged_media`):**
   - Maximum **3 photos** per post draft.
   - Client downscales images exceeding `1600px` on the longest edge and re-encodes to WebP or JPEG (`quality: 0.80`) via offscreen `<canvas>` / `createImageBitmap`, enforcing a strict per-image ceiling of **`<= 1.5 MB`** (`<= 4.5 MB` per post).
   - Note: Canvas re-encoding reduces size for 3G/4G and incidentally drops most client EXIF, **but the server Node.js EXIF stripper remains mandatory and authoritative (`G-09`, `NFR-04`)**.
2. **Staged Blob Schema (`staged_media`):**
   - `{ staged_media_id, queue_id, index, mime_type, file_size_bytes, width_px, height_px, sha256_checksum, blob, uploaded_media_id: string | null, created_at }`
3. **Two-Phase Upload on Sync:**
   - **Step A (Media Upload):** For each `staged_media` item where `uploaded_media_id === null`, upload binary to `POST /api/v1/media/upload` with `Idempotency-Key: "${post_item.idempotency_key}:media:${index}"`. Server strips all EXIF GPS/device tags in Node.js, verifies `exif_gps_verified_absent = TRUE`, writes sanitized object to Storage (`moderation_status = 'pending_processing'`), and returns `{ media_id }`. Client records `uploaded_media_id` in `sync_queue` + `staged_media` immediately so partial multi-photo syncs resume cleanly if connectivity drops between photo 1 and photo 2.
   - **Step B (Post Submission):** Once all `staged_media` items have `uploaded_media_id`, submit `POST /api/v1/posts` with `media_ids` and the post's `idempotency_key`.
   - **Step C (Cleanup):** On `synced` (`published` or `withheld_review`) or user `discard`, immediately delete all associated `staged_media` rows and `Blob` references from IndexedDB.

---

## 5. Conflict Resolution, Rejection & Safety Withholding Rules (`FR-OFF-07`, `FR-OFF-08`)

TrailLink **never** performs silent last-write-wins overwrites on user drafts or server state. Every non-2xx outcome or safety withholding transition is surfaced transparently in both English (`en`) and Bangla (`bn`).

### 5.1 Complete Conflict & Rejection Matrix

| Outcome / HTTP Status               | Error Code (`error.code`)                                                 | Trigger Condition                                                                                                                                   | Queue State                                            | Client Behavior & Resolution Action                                                                                                                                                                                                            | User-Facing Copy (`en` / `bn`)                                                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`200`/`201` (`withheld_review`)** | `MODERATION_WITHHELD_7_4` (info outcome)                                  | Queued `post_create` or `post_edit` triggers Section 7.4 sensitivity classifier or user sensitive checkbox (`FR-OFF-08`, `G-04`).                   | `synced` (`server_outcome: 'withheld_review'`)         | **Purge** raw sensitive body and `staged_media` from local public cache/draft store immediately. Do **not** expose matched classifier rules.                                                                                                   | **en:** `"Synced — Held for Safety Review (Section 7.4). To protect safety, sensitive details are not published publicly."`<br>**bn:** `"সিঙ্ক সম্পন্ন — নিরাপত্তা পর্যালোচনার জন্য সংরক্ষিত (ধারা ৭.৪)। নিরাপত্তার স্বার্থে সংবেদনশীল তথ্য প্রকাশ্যে দেখানো হবে না।"`                       |
| **`401 Unauthorized`**              | `SESSION_EXPIRED` / `AUTH_REQUIRED`                                       | Access/refresh token expired while offline (`FR-OFF-08`).                                                                                           | `failed_auth`                                          | **Preserve draft & staged media intact.** Pause item; show `"Sign In & Retry"` button. Upon OTP/login completion, reset to `queued` with **same** `idempotency_key`.                                                                           | **en:** `"Session expired — Sign in to sync. Your offline draft is safely saved on this device."`<br>**bn:** `"সেশনের মেয়াদ শেষ — সিঙ্ক করতে পুনরায় সাইন ইন করুন। আপনার অফলাইন খসড়া এই ডিভাইসে নিরাপদে সংরক্ষিত আছে।"`                                                              |
| **`403 Forbidden`**                 | `ACCOUNT_SUSPENDED` / `TIER_INSUFFICIENT` / `PROVIDER_ASSIGNMENT_REVOKED` | Account suspended (`T-104` §3.4), `L3` provider link revoked, or non-`L1` attempt.                                                                  | `failed_forbidden`                                     | **Preserve draft locally** (never delete silently). Disable auto-retry; allow user to inspect error or `"Discard Draft"`.                                                                                                                      | **en:** `"Sync blocked — Your account lacks permission for this action (e.g., suspended or provider link updated)."`<br>**bn:** `"সিঙ্ক অনুমোদিত নয় — এই কাজের জন্য আপনার অ্যাকাউন্টের অনুমতি নেই (যেমন: স্থগিত বা প্রোভাইডার লিংক পরিবর্তিত)।" `                                        |
| **`409 Conflict`**                  | `STALE_REVISION` / `POST_MODERATED`                                       | `post_edit` sent `expected_updated_at` older than server version, or post became `withheld_review`/`hidden`/`removed` while offline (`FR-POST-12`). | `failed_conflict`                                      | **Never overwrite server or local draft.** Show side-by-side comparison (`"Your offline edit"` vs `"Current server state"`) if readable, or moderation lock notice; offer `"Save as New Report"` (new `idempotency_key`) or `"Discard Draft"`. | **en:** `"Conflict detected — This post was updated or moderated while you were offline. Review before saving or discard your draft."`<br>**bn:** `"তথ্যের অসামঞ্জস্য — আপনি অফলাইনে থাকাকালীন এই পোস্টটি আপডেট বা মডারেশন করা হয়েছে। সংরক্ষণের আগে যাচাই করুন অথবা খসড়া বাতিল করুন।"` |
| **`409 Conflict`**                  | `VOTING_FROZEN_ON_MODERATED_ITEM`                                         | `vote_cast` targets a post that entered `withheld_review`, `restricted`, `hidden`, or `removed` while offline (`FR-VOT-09`).                        | `failed_conflict`                                      | Remove optimistic local vote pill from UI, record non-retryable notice in Queue Drawer, allow dismiss.                                                                                                                                         | **en:** `"Vote could not be applied — Voting is paused on this report while under moderation review."`<br>**bn:** `"ভোট যুক্ত করা যায়নি — পর্যালোচনাধীন থাকায় এই প্রতিবেদনে ভোট প্রদান সাময়িকভাবে বন্ধ রয়েছে।"`                                                                       |
| **`409 Conflict`**                  | `IDEMPOTENCY_PAYLOAD_MISMATCH`                                            | Same `idempotency_key` sent with modified payload hash.                                                                                             | `failed_conflict`                                      | Require explicit user action: `"Review & Resubmit as New"` (generates new UUIDv4 `idempotency_key`) or `"Discard"`.                                                                                                                            | **en:** `"Sync conflict — Draft changed after key creation. Review and resubmit."`<br>**bn:** `"সিঙ্ক অসামঞ্জস্য — খসড়াটি পরিবর্তিত হয়েছে। অনুগ্রহ করে যাচাই করে পুনরায় জমা দিন।"`                                                                                                     |
| **`422 Unprocessable`**             | `FUTURE_OBSERVED_AT` / `OUT_OF_BANDARBAN_BOUNDS` / `VALIDATION_FAILED`    | `observed_at` > server time + 5m, `geo_suggestions` outside Bandarban bounds (`FR-GEO-11`), or missing field (`FR-POST-02`).                        | `failed_validation`                                    | Open item in edit modal highlighting invalid field. Saving edit generates a **new** `idempotency_key` and re-queues as `queued`.                                                                                                               | **en:** `"Needs correction — Check observation date, Bandarban coordinates, or required fields, then retry."`<br>**bn:** `"সংশোধন প্রয়োজন — পর্যবেক্ষণের তারিখ, বান্দরবানের অবস্থান বা আবশ্যক তথ্য যাচাই করে আবার চেষ্টা করুন।"`                                                         |
| **`429 Too Many Requests`**         | `RATE_LIMITED`                                                            | Exceeded endpoint velocity cap (`NFR-05`, `FR-VOT-05`).                                                                                             | `queued` (deferred)                                    | Honor `Retry-After` header; display countdown in Queue Drawer without losing draft.                                                                                                                                                            | **en:** `"Too many requests — Waiting {seconds}s before automatic retry."`<br>**bn:** `"অতিরিক্ত অনুরোধ — স্বয়ংক্রিয়ভাবে পুনরায় চেষ্টার আগে {seconds} সেকেন্ড অপেক্ষা করা হচ্ছে।"`                                                                                                       |
| **Network / `5xx`**                 | `NETWORK_UNAVAILABLE` / `SERVER_ERROR`                                    | Offline, DNS failure, timeout, or HTTP `500`–`504`.                                                                                                 | `queued` (or `failed_retry_exhausted` at `8` attempts) | Increment `attempt_count`, schedule exponential backoff + jitter (`5s`..`15m`).                                                                                                                                                                | **en:** `"Waiting for signal — Retry scheduled automatically."`<br>**bn:** `"নেটওয়ার্কের অপেক্ষায় — সংযোগ পেলে স্বয়ংক্রিয়ভাবে আবার চেষ্টা করা হবে।"`                                                                                                                                 |

### 5.2 Append-Only Entities Never Conflict-Overwrite (`G-05`, `G-07`)

- **`availability_updates` (`availability_logs`):** Every provider (`L3`) or visitor (`L1+`) submission inserts a new immutable row. Two offline availability updates for the same para never conflict; both appear chronologically in append-only history, and discrepancies between `provider` and `visitor` render side-by-side (`FR-AVL-08`).
- **`destination_suggestions` & `access_notice_alerts`:** Both write to append-only review queues (`destination_suggestions`, `access_notice_alerts`) without mutating canonical `destinations` or `access_notices`, so concurrent offline submissions never collide.

---

## 6. Storage Quota, Low-End Android Budgets & Eviction Rules (`FR-OFF-03`, `FR-OFF-04`)

### 6.1 Target Storage Budgets (Low-End Android Profile)

Designed for entry-level Android devices (`2–4 GB RAM`, constrained `/data` partition) common among trekkers in Bangladesh:

| Storage Bucket                                          | Soft Budget / Cap                                             | Hard Behavior / Enforcement                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Total TrailLink Offline Budget (User-Visible Meter)** | **`50 MB`** (`screen-specs.md` §4.4)                          | Meter turns amber at **`40 MB` (`80%`)**; blocks _new_ tile downloads above `50 MB` unless user frees a pack or selects `"Data-Only Pack (No Tiles)"`.                              |
| **App Shell + `en`/`bn` Dictionaries + Fonts**          | **`~3–5 MB`**                                                 | Pinned in `tl-app-shell-v<build_id>`; excluded from user pack budget deletion.                                                                                                      |
| **Core `catalog_index` (All Seeded Destinations)**      | **`<= 250 KB`**                                               | Refreshed opportunistically online; allows offline search/transliteration across all Bandarban destinations.                                                                        |
| **Single `OfflineDestinationPack` JSON**                | **`150 KB – 600 KB`** (hard cap `2 MB`)                       | Enforced by server serializer (`FR-GEO-12`): simplified routes (`<= 10,000` vertices, target `<= 500` simplified vertices/route), `<= 20` published posts, zero full-history dumps. |
| **Cached Thumbnails (`tl-media-thumbs-v1`)**            | **`<= 1.2 MB` / pack** (`<= 20` x `<= 60 KB`)                 | Suppressed automatically when `data_saver_mode = true` or available quota `< 15 MB`.                                                                                                |
| **Permitted Map Tiles (`tl-map-tiles-v1`)**             | **`<= 12 MB` / pack** (`<= 600` tiles), **`<= 35 MB` global** | Pre-download check aborts tile fetch if pack exceeds `600` tiles or device headroom `< 25 MB` (falls back to data-only pack).                                                       |
| **Unsynced Drafts & `staged_media`**                    | **`<= 15 MB` total** (`<= 4.5 MB` / post draft)               | Dedicated protected reserve; **never** included in LRU eviction targets.                                                                                                            |

### 6.2 Pre-Download Quota Guard & Persistence API

Before starting `"Save for Offline"` on a destination:

1. Call `navigator.storage?.estimate()` (if supported).
2. Compute `availableBytes = (quota ?? Infinity) - (usage ?? 0)`.
3. Require `availableBytes >= Math.max(25 * 1024 * 1024, estimatedPackBytes * 2)`.
   - If insufficient, abort before partial download and show bilingual prompt (`errors.client.storage_quota_exceeded`): suggest `"Save Data Only (Skip Map Tiles, ~300 KB)"` or removing an older offline pack in `/offline`.
4. Request `navigator.storage?.persist?.()` opportunistically when the user saves their first destination pack (gracefully ignored if browser denies or lacks API, e.g., iOS Safari).

### 6.3 Strict Eviction Priority (Protecting Drafts Above All Else)

When storage pressure occurs (exceeding `50 MB` soft budget during a new pack save, or catching a browser `QuotaExceededError` / `DOMException`):

- **Protected (NEVER Automatically Evicted):**
  1. All `sync_queue` items with status `queued`, `syncing`, `failed_auth`, `failed_conflict`, `failed_validation`, `failed_forbidden`, or `failed_retry_exhausted`.
  2. All `staged_media` blobs referenced by any non-discarded `sync_queue` item.
  3. `app_preferences` (`anonymous_voting_id`, `locale`, `data_saver_mode`).
  4. Active `tl-app-shell-v<build_id>` (app shell + `en.json` + `bn.json` + `Noto Sans Bengali`).

- **Automatic LRU Eviction Order (Executed Only for Non-Protected Caches):**
  1. **Tier 1 — Stale Sync Receipts & Orphaned Media:** Delete `sync_queue` items in `synced` status older than `24 hours`, plus any orphaned `staged_media` rows lacking a `sync_queue` reference.
  2. **Tier 2 — Oldest Cached Map Tiles (`tl-map-tiles-v1`):** Evict cached tiles belonging to the `destination_packs` entry with the oldest `last_accessed_at` (excluding the pack currently open or being downloaded). Update that pack's `tile_bundle_meta` (`tile_count = 0`, `cache_keys = []`) while keeping its structured routes, notice, and availability intact, and show a non-blocking notice (`"Older map tiles cleared to free space; route lines & notices remain saved"`).
  3. **Tier 3 — Oldest Cached Post Thumbnails (`tl-media-thumbs-v1`):** Evict thumbnails for the pack with the oldest `last_accessed_at` and mark `media_thumbnails` as not locally cached.
  4. **Tier 4 — Explicit User Removal of Whole Packs:** Structured `destination_packs` JSON records are **only** removed when the user explicitly clicks `"Remove Offline Data"` in `/offline` (with confirmation dialog) — or, if a browser `QuotaExceededError` still persists on an emergency draft write after Tiers 1–3, prompt the user immediately to choose a saved pack to remove rather than dropping the draft.

---

## 7. Downstream Integration Checklist (Wave 2–4 Consumers)

| Consumer Agent / Task                         | Exact Dependency on This Contract (`T-108`)                                                                                                                                                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`A2` (`T-103` OpenAPI)**                    | Define `GET /api/v1/offline/packs/{destinationId}` (`OfflineDestinationPack` v1), optional `POST /api/v1/sync`, `idempotency_key` fields on all 6 offline-capable mutations, `POST /api/v1/media/upload` idempotency, and `401`/`403`/`409`/`422`/`429` error envelopes.     |
| **`A4` (Backend `/apps/web/server`)**         | Implement `idempotency_records` deduplication (`actor_scope`, `request_sha256`), `withheld_review` non-leaking sync response, `expected_updated_at` `409` check on `PATCH /posts/{id}`, and `409` vote-freeze check on non-`published` posts.                                |
| **`A8` (`map` & `routes`)**                   | Integrate `TileProviderOfflineConfig` allowlist check, graceful uncached tile fallback grid, and route geometry serialization from `destination_packs.routes[]`.                                                                                                             |
| **`A13` (`T-401`–`T-404` Implementation)**    | Implement Service Worker (`T-401`), `traillink_offline_v1` IndexedDB + Pack Manager (`T-402`), Offline Queue Drawer + `last_synced_at` banners (`T-403`), and Sync Engine + `401`/`409`/`422`/`withheld_review` handling (`T-404`).                                          |
| **`A14` (`T-110` / `T-207` i18n)**            | Ensure `offline.*`, `common.trust.cached_not_live`, `notices.offline.*`, and `errors.*` keys cover every status, sync-age state, conflict message, and quota warning in Section 3 and Section 5.                                                                             |
| **`A16` / `A17` (`T-502` / `T-504` Gate G2)** | Verify Scenario 6 (`docs/prd/mvp-guardrails-checklist.md`): offline pack read, `last_synced_at` + `"Cached Offline Notice — Not Live"`, zero `"live"` copy, double replay idempotency (`1` vote + `1` post), `401` draft preservation, and `withheld_review` replay routing. |
