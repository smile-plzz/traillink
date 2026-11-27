# TrailLink Localisation & Bilingual Search Specification (Release 1 MVP)

- **Owner:** `A14 (Localisation)`
- **Task:** `T-110`
- **Status:** `Wave 1 Contract — Ready for Gate G1 Review`
- **Last Updated:** `2026-11-27`
- **PRD Traceability:** `FR-LANG-01`–`FR-LANG-08`, `FR-GEO-03`, `FR-GEO-09`, `FR-GEO-10`, `FR-01.03`–`08`, `FR-05.04`, `FR-05.06`, `FR-POST-02`, `FR-POST-05`, `FR-POST-10`, `FR-AVL-03`, `FR-AVL-06`, `FR-ACC-01`–`10`, `FR-ROUTE-06`, `FR-OFF-05`, Guardrails `G-01`–`G-10`.

---

## 1. Locale Codes, Switching, Persistence & Fallbacks

### 1.1 Supported Locale Codes

| Property                | Value                                                       | Notes                                                                            |
| ----------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Supported locales       | `'en'`, `'bn'`                                              | BCP 47 primary subtags (`en` = English, `bn` = Bangla / Bengali).                |
| Default fallback locale | `'en'`                                                      | Used only on first uncookied visit if `Accept-Language` does not indicate `bn*`. |
| Regional Intl tag       | `'en-GB'` (or `'en-US'` for numeric) / `'bn-BD'`            | `bn-BD` ensures Bangladesh Bengali date/number formatting rather than `bn-IN`.   |
| HTML `lang` & `dir`     | `<html lang="en" dir="ltr">` / `<html lang="bn" dir="ltr">` | Both locales are left-to-right (`ltr`).                                          |

### 1.2 Language Switching Without Login (`FR-LANG-01`, `FR-LANG-08`)

Language selection MUST work for all tiers (`L0`–`L4`), including unauthenticated public visitors and completely offline PWA sessions (`navigator.onLine === false`).

- **Locale-Neutral Canonical Routes:** Application paths stay locale-neutral (`/explore`, `/destinations/[slug]`, `/map`, `/routes/[id]`, `/offline`) so shared links (`FR-01.07`) and cached offline packs (`FR-OFF-02`) work cleanly across both languages without duplicating route caches.
- **Explicit Shareable Locale Hint:** Optional `?lang=bn` or `?lang=en` query parameter is supported on SSR/direct navigation so a user can share a language-specific link (`FR-01.07`) without breaking canonical URLs.
- **Resolution Precedence (SSR & Client Hydration):**
  1. Explicit URL query `?lang=bn|en` (if valid).
  2. Cookie `tl_locale` (`Path=/; Max-Age=31536000; SameSite=Lax`) — readable by Next.js Server Components for flicker-free SSR and `<title>`/`og:title` generation.
  3. Client storage (`localStorage.getItem('traillink.locale')`, mirrored in IndexedDB `app_preferences.locale` for Service Worker / offline reads).
  4. HTTP `Accept-Language` header / `navigator.languages` prefix match (`bn` -> `'bn'`).
  5. Default `'en'`.
- **Switch Action Behavior:**
  1. Updates active React i18n context immediately without full-page reload, preserving pathname, active destination/route slug, search query, explore filters, and map viewport bounds.
  2. Updates `document.documentElement.lang = nextLocale`.
  3. Writes `tl_locale` cookie, `localStorage['traillink.locale']`, and IndexedDB `app_preferences.locale`.
  4. If `?lang=` was already present in `window.location.search`, updates it in place via `history.replaceState` while preserving all other query params; otherwise keeps the clean URL.
  5. Operates 100% locally offline: both `en.json` and `bn.json` UI dictionaries and bilingual destination snapshots (`*_en`, `*_bn`) are precached (`FR-LANG-08`).

### 1.3 Three-Tier Fallback Rules

1. **UI Chrome & System Strings (`FR-LANG-02`):**
   - `en.json` and `bn.json` MUST maintain **100% key parity**, enforced by CI static check (`T-207` / `T-406`).
   - Runtime resolver `t(key, params)`: returns active locale string -> if missing at runtime, falls back to sibling locale (`en` <-> `bn`) and logs a non-PII warning -> never renders an empty string or raw template crash.
2. **Canonical & Administrative Bilingual Data (`FR-LANG-03`, `FR-ACC-03`):**
   - Canonical entities (`destinations`, `localities`, `routes`, `waypoints`, `accommodations`, `access_notices`) store explicit `*_en` and `*_bn` columns.
   - `L4` official notices require both `summary_en` and `summary_bn` at write time (`FR-ACC-03`).
   - Helper `pickLocalizedField(record, baseField, locale)` returns `record[\`${baseField}_${locale}\`]` if non-empty; if a legacy/draft record lacks one translation, it falls back to the sibling field accompanied by an explicit inline script tag (`[EN]`or`[বাংলা]`).
3. **User-Submitted Free Text & Future Machine Translation Policy (`FR-LANG-04`, `FR-LANG-07`, `FR-LANG-08`):**
   - **Original Language Preservation:** Every `community_posts` row, `availability_logs.note`, and `geo_suggestions` note stores a mandatory `language: 'en' | 'bn'` column (`FR-POST-02`).
   - **No Silent Auto-Translation in MVP:** Viewing a `'bn'` post while the UI is set to `'en'` (or vice versa) MUST render the author's original text verbatim with an explicit language pill:
     - Bangla post in `en` mode: `বাংলা (Original)` (`posts.language_badge.original_bn`)
     - English post in `bn` mode: `English (মূল)` (`posts.language_badge.original_en`)
   - **Post-MVP Machine Translation Guardrail (Not in Release 1):** Machine translation is **excluded from Release 1 MVP**. If machine translation is ever added in a future release:
     1. It MUST be opt-in per item or user preference and NEVER replace or hide the original text.
     2. Every translated block MUST display a prominent label (`posts.language_badge.machine_translated`): `"Machine-translated from Bangla — read original for safety decisions"` / `"বাংলা থেকে যান্ত্রিক অনুবাদ — নিরাপত্তার সিদ্ধান্তের জন্য মূল লেখা দেখুন"`.
     3. Official `access_notices` MUST NEVER be machine-translated (`L4` human bilingual authoring required).

---

## 2. Typography, Date, Time & Number Formatting (`FR-LANG-06`)

### 2.1 Typography & Diacritic Safety

- **Fonts:** Load `Noto Sans Bengali` (weights 400, 500, 600, 700, subset `bengali`) bundled/precached for offline PWA usage alongside Latin sans-serif UI font (`Inter` / system UI).
- **Line Height & Clipping Rules:**
  - Bangla body text: minimum `line-height: 1.65` (with `font-size >= 15px` on mobile) so vertical conjuncts (`যুক্তাক্ষর`), upper vowel signs (`ি`, `ী`, `ৈ`, `ৌ`, `ঁ`), and lower vowel/consonant marks (`ু`, `ূ`, `ৃ`, `্র`, `্য`) never clip.
  - Bangla headings, buttons, and trust badges: minimum `line-height: 1.4` and vertical padding `>= 4px`; never apply `overflow: hidden` with tight fixed heights on Bangla badges.

### 2.2 Storage vs Display Rules for Dates & Numbers

- **Canonical Storage & API Format:** All timestamps in PostgreSQL, JSON APIs, and IndexedDB snapshots MUST use **UTC ISO-8601** (`YYYY-MM-DDTHH:mm:ssZ`) or ISO date (`YYYY-MM-DD`). Never store localized Bangla numerals or localized month names in database columns or JSON payloads.
- **Operational Timezone:** Always format ground observations (`observed_at`), official verifications (`verified_at`, `effective_from`, `effective_until`), and offline sync timestamps (`last_synced_at`) in **Bangladesh Standard Time (`Asia/Dhaka`, UTC+06:00)**.
- **Calendar System:** Strictly **Gregorian (`calendar: 'gregory'`)** in both `en` and `bn` locales (`bn-BD-u-ca-gregory`). Bengali solar calendar (`Bangabda`) is NOT used in MVP to avoid ambiguity on official permit validity dates.

### 2.3 Bangla Digits vs Technical ASCII Digits

| Content Type              | `en` Formatting (`en-GB`)      | `bn` Formatting (`bn-BD`)          | Rationale                                                       |
| ------------------------- | ------------------------------ | ---------------------------------- | --------------------------------------------------------------- |
| Dates (short)             | `27 Nov 2026`                  | `২৭ নভে ২০২৬`                      | Natural readability in Bangla prose                             |
| Date + Time (BST)         | `27 Nov 2026, 09:22 BST`       | `২৭ নভে ২০২৬, সকাল ৯:২২ (BST)`     | Explicit local operational time                                 |
| Relative age              | `3 hours ago`, `2 days ago`    | `৩ ঘণ্টা আগে`, `২ দিন আগে`          | Uses `Intl.RelativeTimeFormat`                                  |
| Counts & metrics          | `14.5 km`, `986 m`, `12 posts` | `১৪.৫ কিমি`, `৯৮৬ মি`, `১২টি পোস্ট` | `Intl.NumberFormat('bn-BD')`                                    |
| Coordinates (`lat, lng`)  | `21.9497° N, 92.5142° E`       | `21.9497° N, 92.5142° E`           | **ASCII digits preserved** for GPS/map/emergency cross-checking |
| Slugs, IDs, ISO raw debug | `baklai-para`, `HTTP 429`      | `baklai-para`, `HTTP 429`          | **ASCII digits preserved** for technical precision              |

### 2.4 Banned Terminology Rule (`FR-01.08`, `FR-ACC-10`, Guardrail `G-08`)

- **NEVER** use the English word **`live`** or Bangla equivalents **`লাইভ`** / **`সরাসরি (চলমান)`** to describe cached data, official access notices, accommodation availability, or sync status.
- Always pair cached/offline states with `last_synced_at` and `common.trust.cached_not_live`.

---

## 3. Structured i18n String Key Namespace Taxonomy (`FR-LANG-02`, `FR-LANG-07`)

All UI strings reside in `apps/web/i18n/messages/en.json` and `apps/web/i18n/messages/bn.json` (nested JSON objects, 2-4 levels max, `snake_case` leaf keys).

### 3.1 Exact Critical Trust & Safety Label Keys (Mandatory Parity)

Every safety, trust, and staleness badge maps to these canonical keys under `common.trust.*` (mirrored in `glossary-core.json`):

| Canonical Key (`common.trust.<key>`) | English (`en`)                                                            | Bangla (`bn`)                                                           | Linked Guardrail / FR                |
| ------------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| `officially_verified`                | `Officially Verified (L4)`                                                | `আনুষ্ঠানিকভাবে যাচাইকৃত (L4)`                                             | `G-01`, `FR-ACC-02`, `FR-ACC-04`     |
| `locally_confirmed`                  | `Locally Confirmed`                                                       | `স্থানীয়ভাবে নিশ্চিতকৃত`                                                   | `G-02`, `FR-01.04`                   |
| `recent_visitor_report`              | `Recent Visitor Report`                                                   | `সাম্প্রতিক ভ্রমণকারীর প্রতিবেদন`                                           | `G-02`, `FR-POST-05`                 |
| `community_corroborated`             | `Community Corroborated`                                                  | `কমিউনিটি দ্বারা সমর্থিত`                                                 | `G-01`, `G-02`, `FR-VOT-06`          |
| `unverified`                         | `Unverified`                                                              | `অযাচাইকৃত`                                                              | `FR-ACC-01`, `G-02`                  |
| `outdated`                           | `Outdated — Needs Update`                                                 | `পুরোনো তথ্য — হালনাগাদ প্রয়োজন`                                           | `FR-01.08`, `FR-AVL-06`, `FR-ACC-07` |
| `disputed`                           | `Disputed Report`                                                         | `বিতর্কিত প্রতিবেদন`                                                      | `FR-POST-06`, `FR-AVL-08`            |
| `cached_not_live`                    | `Cached Offline Notice — Verify Locally Before Travel`                    | `অফলাইনে সংরক্ষিত নোটিশ — ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন`               | `G-08`, `FR-OFF-05`, `FR-ACC-10`     |
| `route_not_permission`               | `A mapped route or pin is not entry permission or a guarantee of safety.` | `মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।` | `G-03`, `FR-05.06`, `FR-ROUTE-06`    |

### 3.2 Complete 14-Module Namespace Taxonomy

1. **`common.*`**
   - `app.name`, `app.tagline`
   - `actions`: `save`, `cancel`, `submit`, `edit`, `delete`, `remove`, `retry`, `close`, `back`, `share`, `copied_link`, `load_more`, `clear_all`, `view_all`
   - `language`: `switch_label`, `en_name` (`"English"`), `bn_name` (`"বাংলা"`), `current_locale_aria`
   - `timestamps`: `observed_at`, `verified_at`, `last_synced_at`, `effective_from`, `effective_until`, `updated_at`, `never_synced`
   - `roles`: `public`, `trekker`, `organiser`, `provider`, `admin`
   - `tiers`: `L0`, `L1`, `L2`, `L3`, `L4`
   - `trust`: exact 9 keys in Section 3.1 + `source_label`, `author_tier_label`, `stale_badge`
   - `units`: `km`, `m`, `hours`, `mb`, `posts_count`

2. **`nav.*`**
   - `explore`, `map`, `offline_saved`, `contribute`, `account`, `admin_moderation`, `sign_in`, `sign_out`, `skip_to_content`, `offline_indicator_pill`, `queue_badge_count`

3. **`explore.*`**
   - `title`, `subtitle`
   - `search`: `placeholder` (e.g. `"Search Bandarban places (e.g. Keokradong, বগালেক, Baklai Para)..."`), `clear`, `no_results`, `matched_via_alias` (`"Matched alias: {alias}"` / `"বিকল্প নামে পাওয়া গেছে: {alias}"`), `result_count`
   - `filters`: `upazila`, `all_upazilas`, `difficulty`, `access_status`, `permit_required`, `has_accommodation`, `apply`, `reset`, `search_this_area`
   - `view_toggle`: `list`, `map`
   - `card`: `view_details`, `elevation`, `routes_count`, `saved_offline_badge`

4. **`destination.*`**
   - `sections`: `official_notice`, `overview`, `routes`, `availability`, `community_posts`, `media_gallery`
   - `hierarchy`: `district_label`, `upazila_label`, `union_label`, `coordinates_label`, `elevation_label`
   - `actions`: `write_post`, `suggest_geo_edit`, `save_offline`, `saved_offline`, `share_destination`
   - `gates`: `l0_can_browse_vote_save`, `l1_required_for_post`, `l1_required_for_geo_edit`, `sign_in_return_hint`
   - `gallery`: `empty`, `exif_stripped_note`, `photo_alt_template`

5. **`map.*`**
   - `title`, `disclaimer_banner` (references `common.trust.route_not_permission`)
   - `controls`: `reset_bandarban_bounds`, `zoom_in`, `zoom_out`, `layers_button`, `search_this_area`
   - `layers`: `destinations`, `trail_routes`, `accommodations`, `official_restrictions`
   - `drawer`: `open_destination`, `official_status_label`, `elevation`, `close_drawer`
   - `attribution`: `osm_credit` (`"Map data © OpenStreetMap contributors"`)
   - `offline`: `cached_tiles_only`, `uncached_area_fallback`, `tile_budget_warning`

6. **`routes.*`**
   - `title`, `disclaimer_banner` (references `common.trust.route_not_permission`)
   - `source`: `canonical_verified`, `community_contributed`
   - `metrics`: `distance_km`, `elevation_gain_m`, `estimated_duration_hr`, `difficulty`, `season_notes`, `static_summary_note` (explicitly noting static summary / no live GPS tracking)
   - `difficulty_levels`: `easy`, `moderate`, `hard`, `challenging`
   - `governing_notice`: `title`, `view_full_notice`
   - `waypoints`: `title`, `trailhead`, `water_source`, `para_stop`, `ridge`, `landmark`, `viewpoint`
   - `proposal`: `cta_l2_only`, `title`, `upload_gpx_geojson`, `submit_for_review`, `pending_review_notice`, `l2_required_hint`

7. **`posts.*`**
   - `title`, `compose_cta`, `empty`
   - `categories`: `trail_condition`, `water_weather`, `transport`, `general_note`, `sensitive_safety`
   - `form`: `category_label`, `observed_at_label`, `observed_at_help`, `language_label`, `body_label`, `body_placeholder`, `photo_label`, `photo_exif_privacy_note`, `sensitive_checkbox_label`, `security_prohibition_banner` (`FR-POST-10`: explicitly prohibits troop/patrol/checkpoint staffing reports), `submit`, `save_offline_draft`
   - `card`: `community_report_badge`, `observed_label`, `posted_label`, `edited_label`, `flag_button`, `edit_button`, `retract_button`
   - `language_badge`: `original_bn` (`"বাংলা (Original)"`), `original_en` (`"English (মূল)"`), `machine_translated_reserved` (post-MVP only, unused in Release 1)
   - `states`: canonical `POL-TRUST-001` moderation states (`published`, `under_review`, `flagged`, `restricted`, `hidden`, `removed`, `archived`) plus PRD workflow aliases (`withheld_review`, `redacted`, `restored`, `deleted_by_author`)
   - `withheld`: `author_confirmation_title`, `author_confirmation_body` (explains sensitive report is withheld privately for L4/moderator review and never published raw), `sanitized_summary_badge`
   - `flag_modal`: `title`, `reason_inaccurate`, `reason_outdated`, `reason_sensitive_security`, `reason_spam_abuse`, `notes_label`, `submit_flag`

8. **`voting.*`**
   - `helpful_confirm`, `outdated_flag`, `count_aria`, `already_voted`, `anonymous_allowed_hint`, `integrity_breakdown` (`"{auth} verified · {anon} public"` / `"{auth} যাচাইকৃত · {anon} সাধারণ"`), `notice_isolation_note` ("Votes highlight helpful reports and never alter official access notices."), `queued_offline`, `frozen_moderated_item`, `rate_limited_notice`

9. **`notices.*`**
   - `banner_title` (`"Official Access Notice"` / `"আনুষ্ঠানিক প্রবেশাধিকার নোটিশ"`), `authority_badge` (references `common.trust.officially_verified`)
   - `statuses`: `open`, `restricted`, `permit_required`, `closed`, `seasonal_closure`, `unverified`
   - `fields`: `summary`, `clearance_notes`, `source_reference`, `verified_by`, `verified_at`, `effective_from`, `effective_until`
   - `lifecycle`: `needs_reverification_banner`, `superseded_history_title`, `previous_version_label`
   - `offline`: `cached_warning_banner` (references `common.trust.cached_not_live` + `last_synced_at`)
   - `alert`: `flag_outdated_cta`, `modal_title`, `reason_label`, `submit_alert`, `queued_for_l4_note`
   - `l4_author`: `form_title`, `both_languages_required`, `non_tactical_policy_note` (`FR-ACC-09`), `publish_notice`

10. **`availability.*`**
    - `section_title`, `no_booking_notice` (`"Information only — TrailLink does not support bookings or payments."` / `"শুধুমাত্র তথ্য — ট্রেইললিংকে কোনো বুকিং বা পেমেন্ট ব্যবস্থা নেই।"`)
    - `panels`: `provider_title` (`"Provider Update"`), `provider_subtitle` (`"Verified Host (L3)"`), `visitor_title` (`"Visitor Report"`), `visitor_subtitle` (`"Trekker Observation (L1+)"`)
    - `statuses`: `available`, `limited`, `full`, `closed`, `unknown`
    - `fields`: `capacity`, `facilities`, `contact_guidance`, `observed_at`, `note`
    - `freshness`: `fresh`, `aging`, `stale_needs_update` (references `common.trust.outdated`)
    - `discrepancy`: `conflict_banner` ("Provider update and recent visitor report differ — compare observed dates below.")
    - `history`: `view_history`, `append_only_note`
    - `submit`: `provider_update_cta`, `visitor_report_cta`, `l3_ownership_required`

11. **`auth.*`**
    - `sign_in_title`, `sign_up_title`, `email_or_phone_label`, `send_otp`, `verify_otp`, `otp_sent_note`
    - `role_selection`: `title`, `trekker_desc`, `organiser_desc` (`FR-VER-03`: explicitly states organiser accounts have standard trekker intelligence capabilities in Release 1 MVP; expedition tools are not included), `provider_desc`
    - `verification`: `current_tier`, `apply_l2`, `apply_l3`, `l4_admin_only_note`, `evidence_label`, `pending_review`, `approved`, `rejected`
    - `session`: `expired_title`, `expired_sync_preserved` (`FR-OFF-08`: queued drafts remain safe locally until re-authenticated)

12. **`offline.*`**
    - `banner`: `you_are_offline`, `viewing_cached_snapshot`, `warning_text` (references `common.trust.cached_not_live` — never uses the word "live")
    - `pack`: `save_for_offline`, `downloading_progress`, `saved_ready`, `update_saved_pack`, `remove_offline_data`, `remove_confirm`, `storage_used`, `tile_budget_exceeded`
    - `queue`: `drawer_title`, `empty`, `sync_now`, `status_queued`, `status_syncing`, `status_synced`, `status_failed`, `status_failed_auth`, `idempotent_retry_note`, `post_withheld_after_sync`
    - `language_offline_ready`: `"Both English and Bangla packs cached"` / `"ইংরেজি ও বাংলা উভয় প্যাক অফলাইনে সংরক্ষিত"`

13. **`admin.*`**
    - `nav_title`, `tabs`: `moderation`, `withheld_sensitive`, `geo_suggestions`, `route_proposals`, `notice_alerts`, `verifications`, `audit_log`
    - `moderation`: `hide_post`, `mark_disputed`, `restore_post`, `reject_sensitive`, `publish_sanitized_summary`, `raw_body_restricted_warning`
    - `geo`: `current_canonical`, `proposed_change`, `approve_merge`, `reject_suggestion`, `decision_rationale_required`
    - `routes`: `approve_route`, `reject_route`
    - `verifications`: `grant_l2`, `grant_l3`, `grant_l4`, `revoke_tier`, `reason_required`

14. **`errors.*`**
    - `http`: `401_unauthorized`, `403_forbidden_tier`, `403_l4_only_notice`, `404_not_found`, `409_frozen_item`, `422_validation_failed`, `422_future_observed_at`, `422_out_of_bandarban_bounds`, `422_invalid_gpx_or_xss`, `429_rate_limited_retry`, `500_unexpected`
    - `client`: `network_offline`, `storage_quota_exceeded`, `image_too_large`, `unsupported_mime_type`, `required_field`

---

## 4. Bilingual Destination Naming Model (`FR-GEO-03`, `FR-GEO-09`)

Every canonical geographic record (`destinations`, `localities`, `accommodations`, `routes`, `waypoints`) follows a strict bilingual naming structure that separates display labels from search aliases.

### 4.1 Canonical Entity Naming Schema

```ts
export type Locale = 'en' | 'bn';

export type AliasKind =
  | 'alternate_spelling' // Common English/Bangla spelling variants (e.g., "Tazingdong", "Boklai Para")
  | 'transliteration' // Romanized Bangla / Banglish forms (e.g., "bogalake", "Boardinghpara")
  | 'local_exonym' // Indigenous / local community names (Marma, Bawm, Mro, Tripura, Chakma)
  | 'historic_name' // Older or alternative survey names (e.g., "Bijoy Peak", "Mowdok Taung")
  | 'abbreviated'; // Short forms commonly typed (e.g., "Baklai", "Nafakhum")

export interface DestinationAlias {
  value: string; // Raw displayable/searchable variant (UTF-8 NFC)
  kind: AliasKind;
  script: 'latin' | 'bengali';
  weight: number; // Ranking boost: 1.0 canonical, 0.95 alternate_spelling, 0.85 transliteration, 0.75 exonym/typo
  normalized_tokens?: string; // Precomputed ASCII/Bangla normalized token form
  phonetic_key?: string; // Precomputed script-independent phonetic skeleton
}

export interface BilingualNamedEntity {
  destination_id: string; // Immutable UUID (FR-GEO-01)
  slug: string; // Immutable ASCII kebab-case URL slug
  name_en: string; // Required canonical English display name
  name_bn: string; // Required canonical Bangla display name (Unicode NFC)
  aliases: DestinationAlias[];
}
```

### 4.2 Governance Rules for Bilingual Names (`FR-GEO-05`–`09`)

1. **Both `name_en` and `name_bn` are mandatory** on every admin-seeded canonical destination and parent hierarchy node (`District` -> `Upazila` -> `Union` -> `Destination`).
2. **Immutable IDs:** Merging an approved `geo_suggestions` entry (`FR-GEO-08`) may add `aliases[]` or refine `name_en` / `name_bn`, but NEVER mutates `destination_id` or breaks existing `slug` redirects.
3. **No Tactical / Security Names:** Neither `name_en`, `name_bn`, nor `aliases[]` may index military/BGB camp or checkpoint names (`FR-GEO-09`, Guardrail `G-04`).

---

## 5. Transliteration & Bilingual Search Normalization Algorithm (`FR-LANG-05`, `FR-GEO-10`)

Search MUST resolve queries in **Bangla script**, **standard English**, **Romanized Bangla (Banglish)**, **space-collapsed spellings**, and **1-2 character phonetic typos** — identically across both:

- **Online API / PostgreSQL (`T-202`, `T-301`):** Indexed columns + `pg_trgm` GIN index.
- **Offline PWA (`T-402`, `T-406`):** Client-side deterministic TypeScript matcher running over the cached IndexedDB destination snapshot (`FR-GEO-12`).

### 5.1 Deterministic Normalization Pipeline (`normalizeSearchText`)

Given an input string `raw`:

1. **Unicode & Invisible Character Cleanup:**
   - Apply `raw.normalize('NFC')`.
   - Remove zero-width characters (`\u200B`, `\u200C`, `\u200D`, `\uFEFF`).
   - Normalize Bengali variant glyphs:
     - `য়` (`\u09AF\u09BC`) -> `\u09DF`; `ড়` (`\u09A1\u09BC`) -> `\u09DC`; `ঢ়` (`\u09A2\u09BC`) -> `\u09DD`.
     - Map `ৎ` (`\u09CE`) -> `ত` (`\u09A4`) for search comparison.
     - Normalize `ঃ` (`\u0983`) -> `h` / drop at word boundary; `ং` (`\u0982`) & `ঙ` (`\u0999`) -> `ng`; `ঁ` (`\u0981`) -> drop in search key (so `ঝর্ণা` / `ঝর্না`, `পাড়া` / `পারা`, `বাঁদরবান` / `বান্দরবান` converge).
2. **Punctuation & Case Normalization:**
   - Convert Latin letters to lowercase.
   - Replace hyphens, underscores, slashes, apostrophes, and punctuation (`[-_/'"().,]+`) with a single space, collapse multiple spaces, and `.trim()`.
   - Also compute `compact = norm.replace(/\s+/g, '')` so `"Boga Lake"` and `"bogalake"` or `"বগা লেক"` and `"বগালেক"` match cleanly.

### 5.2 Script-Independent Phonetic Skeleton (`toPhoneticSkeleton`)

Converts **both** Bangla script and Latin/Banglish text into a unified ASCII consonant-first phonetic skeleton so cross-script and alternate-spelling queries converge:

1. **Stage A — Bangla Script -> Preliminary Latin Transliteration:**
   - Vowels & Matras:
     - `অ`, `া`/`আ`, `ো`/`ও` -> `o`/`a` (merged in Stage B vowel fold)
     - `ি`/`ই`, `ী`/`ঈ`, `ে`/`এ`, `ৈ`/`ঐ` -> `i`/`e`
     - `ু`/`উ`, `ূ`/`ঊ`, `ৃ`/`ঋ`, `ৌ`/`ঔ` -> `u`
     - Inherent vowel inside consonant clusters is handled naturally by collapsing vowels in Stage B.
   - Consonants:
     - `ক`, `খ` -> `k` | `গ`, `ঘ` -> `g` | `ঙ`, `ং` -> `ng`
     - `চ`, `ছ` -> `c` | `জ`, `ঝ`, `য` -> `j` | `ঞ` -> `n`
     - `ট`, `ঠ`, `ত`, `থ`, `ৎ` -> `t` | `ড`, `ঢ`, `দ`, `ধ` -> `d`
     - `ণ`, `ন` -> `n` | `প` -> `p` | `ফ` -> `f` | `ব`, `ভ` -> `b` | `ম` -> `m`
     - `র`, `ড়`, `ঢ়` -> `r` | `ল` -> `l` | `শ`, `ষ`, `স` -> `s` | `হ` -> `h` | `য়` -> `y`
     - Virama / Hasanta (`্`, `\u09CD`) -> `''` (joins conjuncts cleanly, e.g. `ক্র` -> `kr`, `ন্দ` -> `nd`).
2. **Stage B — Latin / Banglish Phonetic Canonicalization (applied to both Stage A output and Latin queries):**
   - Replace multi-character clusters first (longest match):
     - `ph` -> `f` (`Naphakhum` -> `Nafakhum`)
     - `chh` / `ch` -> `c` (`Rowangchhari` / `Rowangchari`)
     - `sh` -> `s` (`Shaka` -> `Saka`)
     - `kh` -> `k`, `gh` -> `g`, `jh` -> `j`, `th` -> `t`, `dh` -> `d`, `bh` -> `b`, `rh` -> `r`
     - `ngh` -> `ng` (`Boardinghpara` -> `Boaringpara` / `Bordingpara`)
     - `oo` -> `u`, `ee` -> `i`, `aa` -> `a`, `ou` / `ow` / `ew` / `eo` -> `o` (`Keokradong` / `Kewkradong`)
     - `oa` -> `o` (`Boarding` -> `Bording`)
   - Single-character equivalence folds:
     - `z` -> `j` (`Tazingdong` -> `Tajingdong`)
     - `v` / `w` -> `b` (or `w` after vowel already folded by `ew`/`ow`; remaining `w` -> `b`/`u`)
     - `q` -> `k`
     - `c` (when not `c` from `ch`, e.g., `c` before `a/o/u/consonant`) -> `k`
   - Collapse adjacent duplicate consonants (`kk` -> `k`, `ll` -> `l`, `pp` -> `p`, `tt` -> `t`, `dd` -> `d`).
   - Produce **two** phonetic keys:
     - `phonetic_full`: preserves simplified vowel anchors (`a`, `e`/`i` -> `i`, `o`/`u` -> `u`) — great for short names.
     - `phonetic_consonant`: strips interior vowels (retaining leading vowel if word starts with a vowel, e.g. `amiakhum` -> `amkm`), eliminating `a/o` and `e/i` Banglish vowel drift (`Baklai` = `Boklai` -> `bkl`).

### 5.3 Worked Resolution Examples (Verified Against Required Test Cases)

| User Query                               | Normalized / Latinized       | `phonetic_consonant` (Compact) | Match Mechanism                                                              | Canonical Destination Resolved                    |
| ---------------------------------------- | ---------------------------- | ------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------- |
| `Baklai Para`                            | `baklai para`                | `bklpr`                        | Exact `name_en` + `phonetic_consonant`                                       | `baklai-para` (**Baklai Para / বাকলাই পাড়া**)     |
| `Boklai Para`                            | `boklai para`                | `bklpr`                        | Alias + identical `phonetic_consonant` (`bklpr`)                             | `baklai-para` (**Baklai Para / বাকলাই পাড়া**)     |
| `বাকলাই পাড়া`                            | `baklai para`                | `bklpr`                        | Exact `name_bn` + identical `phonetic_consonant`                             | `baklai-para` (**Baklai Para / বাকলাই পাড়া**)     |
| `Tajingdong`                             | `tajingdong`                 | `tjngdng`                      | Exact `name_en` + `phonetic_consonant`                                       | `tajingdong` (**Tajingdong / তাজিংডং**)           |
| `Tazingdong`                             | `tajingdong` (`z`->`j`)      | `tjngdng`                      | Alias + identical `phonetic_consonant` (`tjngdng`)                           | `tajingdong` (**Tajingdong / তাজিংডং**)           |
| `Boardinghpara`                          | `boardingpara` (`ngh`->`ng`) | `brdngpr`                      | Alias + identical `phonetic_consonant` (`brdngpr`)                           | `boarding-para` (**Boarding Para / বোর্ডিং পাড়া**) |
| `Boparding`                              | `boparding`                  | `bprdng`                       | Alias + suffix-stripped Damerau-Levenshtein dist `1` vs `brdng` (`Boarding`) | `boarding-para` (**Boarding Para / বোর্ডিং পাড়া**) |
| `keokradong` / `kewkradong` / `কেওক্রাডং` | `keokradong` / `kewkradong`  | `kkrdng`                       | Exact / `eo`~`ew` fold + `phonetic_consonant`                                | `keokradong` (**Keokradong / কেওক্রাডং**)          |
| `bogalake` / `বগালেক`                    | `bogalake`                   | `bglk`                         | `compact` + `phonetic_consonant`                                             | `boga-lake` (**Boga Lake / বগা লেক**)             |

### 5.4 Multi-Tier Scoring & Ranking Order

When querying canonical destinations (`q`), candidates are scored cleanly using the highest matching tier (plus `alias.weight`):

1. **Tier 1 (Score `100`):** Exact match on `slug`, normalized `name_en`, or normalized `name_bn` (or `compact` match).
2. **Tier 2 (Score `90`):** Prefix match on canonical `name_en` / `name_bn` or exact match on a registered `aliases[]` entry (`weight * 95`).
3. **Tier 3 (Score `80`):** Exact match on `phonetic_consonant` (full string or primary token after stripping generic geographic suffixes: `para`, `pahar`, `peak`, `lake`, `waterfall`, `jhorna`, `khum`, `bazar`, `hill`).
4. **Tier 4 (Score `60–75`):** Fuzzy similarity fallback for typos not already in `aliases[]`:
   - PostgreSQL `pg_trgm` similarity `>= 0.35` on `search_text` / `aliases`, OR
   - Bounded Damerau-Levenshtein distance `<= 1` (for tokens length `5–7`) or `<= 2` (for tokens length `>= 8`) on `phonetic_consonant` / normalized tokens.
5. **Tie-breakers:** Higher alias `weight` -> parent `upazila` match if filter active -> alphabetical `name_en`.

---

## 6. Offline Packaging & CI Parity Contracts

- **Bundle Structure (`apps/web/i18n/messages/`):**
  - `en.json` and `bn.json` are static JSON bundles imported cleanly by Next.js and precached by the Service Worker (`FR-LANG-08`, `FR-OFF-01`).
- **Offline Snapshot Alignment (`FR-GEO-12`):**
  - `GET /api/offline/destinations/[slug]` (and `/api/destinations/snapshot`) MUST include `name_en`, `name_bn`, `aliases[]` (with precomputed `normalized_tokens` and `phonetic_key`), `routes[].title_en/bn`, `accommodations[].name_en/bn`, `official_notice.summary_en/bn`, and `snapshot_generated_at`.
- **Automated Verification Gates (`T-207`, `T-406`, `T-502`):**
  1. Key-parity test verifying `Object.keys(flatten(en.json))` === `Object.keys(flatten(bn.json))` with zero empty values.
  2. Placeholder/interpolation parity test verifying identical `{var}` tokens between `en` and `bn` strings.
  3. Banned-word lint test asserting `"live"` / `"লাইভ"` never appear in any UI message value across `notices.*`, `availability.*`, `offline.*`, or `common.trust.*` (including avoiding negated forms like `"Not Live"` so automated DOM assertions for absence of `"live"` never false-positive).
  4. Transliteration unit test suite verifying all 9 cases in Section 5.3 resolve to their expected canonical `slug` both online and offline.
