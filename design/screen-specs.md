# TrailLink Screen & Component Specifications (Release 1 MVP)

- **Owner:** A6 (UX & Design)
- **Version:** 1.0 (PRD v0.2 Baseline)
- **Last Updated:** 2026-11-27
- **Companion Docs:** [design-tokens.md](./design-tokens.md) · [user-flows.md](./user-flows.md)
- **Scope:** Component & layout specifications for every Release 1 MVP screen, enforcing Guardrails `G-01`–`G-10` and `NFR-01`/`NFR-07`/`NFR-08`.

---

## 0. Global App Shell & Persistent Chrome

### 0.1 Top Header (Desktop `>= 1024px`) & Mobile Header (`360px`–`1023px`)

- **Left:** TrailLink logo + wordmark (`ট্রেললিংক` / `TrailLink`), tapping navigates to `/explore` (or `/`).
- **Center / Primary Nav (Desktop):** `Explore` (`/explore`), `Map` (`/map`), `Offline Packs` (`/offline`, with badge count if items are queued in `sync_queue`), role-conditional link (`Provider Dashboard` `/provider` for `provider` role; `Admin` `/admin` for `admin`; `Verifier Console` `/verifier/notices` for `L4`).
  - _Scope Guard (`G-10`, `FR-VER-03`):_ `organiser` accounts share identical navigation to `trekker` — zero "Expeditions" or "Create Group" nav items.
- **Right Utility Cluster:**
  1. **Language Switcher (`FR-LANG-01`):** Segmented pill `বাংলা | EN` (`min-h-[44px]`). Switching updates locale immediately in cookie/localStorage + HTML `lang` attribute, preserves exact pathname and query params, and works offline (`FR-LANG-08`).
  2. **Network & Sync Pill (`FR-OFF-05`, `FR-OFF-06`):**
     - Online + 0 queued: hidden or subtle `"Synced"` tooltip on `/offline`.
     - Offline: persistent full-width top strip (`#FEF3C7` / `#78350F`): `"Offline Mode — Viewing Cached Data (Last synced: <timestamp>). Verify locally before travel."` (**never** uses the word "live").
     - Queued items `> 0`: clickable pill `"<N> Queued"` opening the **Offline Draft Queue Drawer**.
  3. **Account / Tier Pill:**
     - `L0 Public`: `"Sign In"` button (`min-h-[44px]`) — never blocks browsing.
     - `L1–L4`: Avatar/initials + Verification Tier chip (`L1`, `L2`, `L3`, `L4`).

### 0.2 Mobile Bottom Navigation (`< 1024px`, `360px+`)

- Fixed 4-item bar (`height: 56px` + `env(safe-area-inset-bottom)`), all items `>= 44x44px`:
  1. `Explore` (`/explore`)
  2. `Map` (`/map`)
  3. `Offline` (`/offline`, with queued/saved badge)
  4. `Account` (`/account` or Sign-In drawer; shows role/tier & links to `/provider` or `/verifier/notices` when applicable)

### 0.3 Reusable `L1` Auth Gate Prompt Modal (`FR-01.06`, `US-A04`)

- Triggered when an `L0` visitor taps `"Write Report"`, `"Log Visitor Availability"`, `"Suggest Geo Edit"`, `"Flag Outdated Notice"`, or `"Flag Post"`.
- **Behavior:** Non-destructive modal explaining why `L1` (email/phone OTP) is needed for posting/flagging, while noting that browsing, public voting, and offline saving work without an account.
- **Return Context:** Preserves exact URL + scroll/tab state (e.g., `/destinations/keokradong`) upon OTP completion.

---

## 1. Public Explorer Home & District/Upazila Directory (`/`, `/explore`)

**Linked FRs:** `FR-01.01`, `FR-01.02`, `FR-01.07`, `FR-01.08`, `FR-GEO-03`, `FR-GEO-04`, `FR-LANG-05`, `FR-OFF-02`.

### 1.1 Structural Layout (Mobile `360px` → Desktop `1200px`)

```text
+-------------------------------------------------------------------+
| [Header: TrailLink | বাংলা/EN | Offline Pill | Sign In / L* Chip]  |
+-------------------------------------------------------------------+
| Hero Search & Geographic Scope (Bandarban District)               |
| [ Search: "Keokradong", "কেওক্রাডং", "bogalake"...      ] [Clear]  |
| District: Bandarban > Upazilas: [All] [Ruma] [Thanchi] [Rowang...] |
+-------------------------------------------------------------------+
| Filter Bar (Horizontal scroll on mobile, inline on desktop)       |
| [Access Status v] [Difficulty v] [Permit v] [Para Stay] | [Map|List]|
+-------------------------------------------------------------------+
| Results Header: "18 Canonical Destinations" · Sort: [Relevance v] |
+-------------------------------------------------------------------+
| +-------------------------------+ +-----------------------------+ |
| | বগালেক · Boga Lake             | | কেওক্রাডং · Keokradong      | |
| | Ruma Upazila · 380m           | | Ruma Upazila · 986m         | |
| | [L4 OFFICIAL: Permit Req.]    | | [L4 OFFICIAL: Restricted]   | |
| | Verified: Nov 24 (Fresh)      | | Verified: Nov 10 (Aging!)   | |
| | Routes: 2 · Para Stays: Avail | | Routes: 3 · Para: Limited   | |
| | [View]  [Save Offline v]      | | [View]  [Saved ✓]           | |
| +-------------------------------+ +-----------------------------+ |
+-------------------------------------------------------------------+
```

### 1.2 Component Anatomy & Guardrails

- **Search Input (`FR-LANG-05`):**
  - Placeholder (`en`): `"Search Bandarban peaks, waterfalls, or paras (English, বাংলা, Banglish)..."`
  - Placeholder (`bn`): `"বান্দরবানের চূড়া, ঝর্ণা বা পাড়া খুঁজুন (বাংলা, English, Banglish)..."`
  - Instant debounced client/API query supporting transliteration aliases (`keokradong` / `kewkradong` / `কেওক্রাডং`).
- **District → Upazila → Union Navigation (`FR-GEO-04`):**
  - Top-level District context chip (`Bandarban` / `বান্দরবান`).
  - Scrollable Upazila chips (`All`, `Ruma`, `Thanchi`, `Rowangchhari`, `Alikadam`, `Lama`, `Bandarban Sadar`, `Naikhongchhari`) with destination counts; selecting an Upazila optionally reveals Union/Area sub-chips.
- **Filter Controls (`FR-01.02`):**
  - `Official Access Status`: multi-select (`open`, `permit_required`, `restricted`, `seasonal_closure`, `closed`, `unverified`).
  - `Difficulty`: `Easy`, `Moderate`, `Challenging`, `Expedition-grade`.
  - `Permit Requirement`: `All`, `Permit Required`, `No Permit Noted`.
  - `Para Accommodation`: toggle `"Has Para Stays"`.
  - `"Clear Filters"` button visible whenever `>= 1` filter is active.
- **Destination Card (`FR-01.03`, `FR-01.08`, `G-02`):**
  - **Bilingual Title:** Primary title in active locale + secondary script subtitle (e.g., in `en`: **Boga Lake** / `বগালেক`; in `bn`: **বগালেক** / `Boga Lake`) so trekkers recognize local signboards.
  - **Hierarchy & Elevation:** `[Upazila] · [Elevation m]`.
  - **Official Access Status Pill (`G-01`):** Styled strictly with `2.2` official tokens + icon + `Verified: <date>` + freshness pill (`Fresh` / `Aging` / `Needs Re-verification`). **Never** uses `"Live"`.
  - **Summary Strip:** Route count + Accommodation indicator (`Provider: <status>` / `Visitor: <status>` or `"Para stays listed"` — never blended into a single unattributed claim).
  - **Quick Offline Save Button:** `"Save Offline"` / `"Saved (1.4 MB)"` (`min-h-[44px]`).
- **Empty / Error / Offline States:**
  - _No filter matches:_ Clear message + active filter pills + `"Reset all filters"` CTA.
  - _Offline Mode:_ Banner at top (`last_synced_at`); filters run locally against cached canonical snapshot in IndexedDB; uncached destinations dimmed or filtered to `"Saved Offline Only"` toggle.

---

## 2. Interactive Map & Route Views (`/map`, `/routes/[id]`, `/routes/new`)

### 2.1 Interactive Map (`/map`)

**Linked FRs:** `FR-05.01`–`08`, `FR-ROUTE-06`, `G-03`.

- **Layout:**
  - Mobile (`< 1024px`): Full-height MapLibre GL JS canvas (`calc(100dvh - 56px - 56px)`), floating top safety strip, floating right-edge map controls, and a swipeable/tappable **Bottom Summary Sheet** when a pin/route is selected.
  - Desktop (`>= 1024px`): Left collapsible list rail (`360px` wide) synchronized with map bounds (`"Search this area"` button on pan/zoom, `FR-05.05`) + right MapLibre canvas + pin detail drawer.
- **Mandatory Overlays:**
  1. **Persistent Non-Permission Safety Banner (`FR-05.06`, `G-03`):** Compact, dismiss-proof top bar inside map frame (`#FFFBEB` bg, `#92400E` text, `AlertTriangle` icon):
     - `en`: `"Safety Notice: Mapped pins and routes do not imply legal entry permission or physical safety. Check Official Access Notices."`
     - `bn`: `"সতর্কতা: মানচিত্রের পিন বা রুট প্রবেশের আইনি অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না। সরকারি প্রবেশ বিজ্ঞপ্তি যাচাই করুন।"`
  2. **OSM & Tile Attribution (`FR-05.07`, `NFR-11`):** Unobstructed bottom-right attribution (`© OpenStreetMap contributors` + tile provider), positioned above mobile bottom sheet peek height.
  3. **Map Controls (`min-w-[44px] min-h-[44px]`):**
     - `Layers` popover: toggle `Destinations`, `Trail Routes`, `Para Stays`, `Official Restriction Overlays` (`FR-05.03`).
     - `Reset Bandarban Bounds` button (`FR-05.08`).
     - `List View` toggle button (`FR-05.05`).
- **Status-Coded Clustered Markers (`FR-05.02`):**
  - Distinct color + inner glyph per `official_access_status` (`open`, `permit_required`, `restricted`, `seasonal_closure`, `closed`, `unverified`) so colorblind users can differentiate without relying on color alone.
- **Pin/Route Summary Drawer (`FR-05.04`):**
  - Bilingual name (`name_bn` & `name_en`), Official Access Status banner pill + `verified_at` (or `Needs Re-verification`), Upazila & elevation, `"Open Destination Page →"` CTA (`/destinations/[slug]`), and `"Save Offline"` button.
- **Offline Map State (`FR-05.08`, `FR-OFF-04`):**
  - Cached tiles + GeoJSON vectors (saved destination pins & routes) render immediately.
  - Uncached zoom levels or outside-region tiles display a subtle dashed vector grid with caption `"Tile not cached offline — saved pins & routes remain visible"` (no crash, no blanking).

### 2.2 Route Detail Page (`/routes/[id]`)

**Linked FRs:** `FR-ROUTE-01`–`04`, `FR-ROUTE-06`–`10`, `G-03`, `G-10`.

- **Section Order (Top to Bottom):**
  1. **Mandatory "A route is not permission" Banner (`FR-ROUTE-06`):** Sticky/prominent warning at very top of page.
  2. **Governing Destination Official Access Card (`FR-ROUTE-07`):** Shows parent destination's current `L4` `official_access_status`, `verified_at`, summary, and link `"View full Official Notice on [Destination] →"`. (When offline: displays `last_synced_at` + `"Cached Offline"`).
  3. **Route Header:**
     - Bilingual Title (`title_en` / `title_bn`)
     - Source Badge (`FR-ROUTE-03`): **`Canonical Route`** (Admin-verified) vs **`Community Contributed`** (`L2 Contributor` + author badge)
     - 4-stat metric strip: `Difficulty`, `Distance (km)`, `Elevation Gain (m)`, `Est. Duration (hr)` + Season notes (`FR-ROUTE-01`).
  4. **Static Route Map & Waypoints (`FR-ROUTE-02`, `FR-ROUTE-04`, `FR-ROUTE-08`):**
     - Interactive MapLibre preview of `LineString` + numbered non-tactical waypoints (`trailhead`, `water_source`, `para_stop`, `ridge_landmark`) + static elevation/distance breakdown table.
     - **Explicit Exclusion Check (`G-10`):** Zero `"Start GPS Tracking"`, zero `"Record Route"`, zero `"Live Location Dot"`, zero `"Turn-by-Turn Navigation"` buttons.
  5. **Linked Offline Pack Status (`FR-ROUTE-10`):** Indicates whether route geometry & waypoints are included in the parent destination's offline pack.

### 2.3 Route Proposal Composer (`/routes/new` — `L2+` Only)

**Linked FRs:** `FR-ROUTE-05`, `FR-ROUTE-09`.

- **Access Gate:** `L0`/`L1` visitors see an informative gate card (`"Requires L2 Verified Contributor tier to propose trail routes"`) with a CTA to apply for `L2` verification (`/account/verification`), never a raw error page.
- **Form Fields:**
  - Linked Canonical Destination selector (`destination_id`)
  - GPX / GeoJSON upload dropzone (`<= max vertices`, Bandarban corridor bounds, XSS/unknown-XML tag stripping note shown inline `FR-ROUTE-09`) + instant static map preview of parsed `LineString`
  - Bilingual Title (`title_en`, `title_bn`), Summary (`summary_en`, `summary_bn`), Difficulty, Est. Duration, Season Notes
  - Waypoint builder (strictly non-tactical types: `trailhead`, `water_source`, `para_stop`, `ridge_landmark`)
  - Mandatory checkbox acknowledging `"Mapped routes do not imply access permission"`
  - Submit button: `"Submit Route Proposal for Review"` → enters `pending_review` state with confirmation link.

---

## 3. Flagship Screen: Destination Detail Page (`/destinations/[slug]`)

**Linked FRs:** `FR-01.03`–`08`, `FR-GEO-03`, `FR-POST-01`–`06`, `FR-VOT-01`–`09`, `FR-AVL-01`–`09`, `FR-ACC-01`–`10`, `FR-ROUTE-01`–`08`, `FR-LANG-01`–`08`, `FR-OFF-02`–`05`.
**Guardrails Enforced:** `G-01`, `G-02`, `G-03`, `G-04`, `G-05`, `G-06`, `G-07`, `G-08`, `G-09`, `G-10`.

### 3.1 Desktop & Mobile Wireframe Architecture

```text
+-----------------------------------------------------------------------+
| [Offline Context Bar if offline: Cached Offline · Synced: Nov 27 08:15] |
+-----------------------------------------------------------------------+
| Breadcrumb: Bandarban > Ruma Upazila > Keokradong                     |
| H1: কেওক্রাডং · Keokradong (986 m)                                     |
| [Canonical ID Badge]  [Suggest Geo Edit (L1+)]  [Share]  [Save Offline]|
+-----------------------------------------------------------------------+
|  ===================================================================  |
|  [SHIELD] OFFICIAL ACCESS NOTICE (L4 AUTHORISED VERIFIER)             |
|  Status: [PERMIT REQUIRED]   Verified: Nov 24, 2026 (2 days ago)      |
|  (If expired: [⚠ EXPIRED — NEEDS L4 RE-VERIFICATION])                  |
|  Summary (bn/en): Upazila administration clearance & registered guide |
|  required before entry from Ruma Bazaar.                              |
|  Source: Ruma Upazila Admin Bulletin · Effective: Oct 15 – Dec 31     |
|  (If offline: Synced Nov 27 08:15 · Verify locally before travel)     |
|  [View Notice History]              [Report Access Change / Flag (L1+)]|
|  ===================================================================  |
+-----------------------------------------------------------------------+
| OVERVIEW & MODERATED GALLERY (Published EXIF-stripped photos only)    |
| Canonical description (bn/en) · Peak/Trailhead coordinates · [Thumbnails]|
+-----------------------------------------------------------------------+
| DUAL-SOURCE PARA STAYS & AVAILABILITY (No Booking / No Payment)       |
| Para: Darjeeling Para (দার্জিলিং পাড়া) · 6 homestays · Water: Spring  |
| [⚠ Discrepancy Info: Provider and recent visitor reports differ]      |
| +---------------------------------+ +-------------------------------+ |
| | PROVIDER UPDATE (L3 Verified)   | | VISITOR REPORT (L1+ Community)| |
| | Status: [AVAILABLE]             | | Status: [LIMITED]             | |
| | Observed: Nov 26, 2026 (Fresh)  | | Observed: Nov 27, 2026 (Fresh)| |
| | "12 beds open, dinner/water ok" | | "Only 3 beds left at evening" | |
| | Source: Darjeeling Host (L3)    | | Source: @arif_trek (L1)       | |
| +---------------------------------+ +-------------------------------+ |
| [Log Visitor Availability (L1+)]      [View Append-Only History (14)] |
+-----------------------------------------------------------------------+
| TRAIL ROUTES (2 Routes)                                               |
| [⚠ Safety Reminder: A mapped route is NOT legal entry permission]     |
| * Boga Lake -> Keokradong Ridge [Canonical] · 7.2km · +610m · Moderate|
| * Passan Para Approach [Community L2] · 9.5km · +740m · Challenging   |
| [View on Interactive Map]                  [Propose Route (L2+)]      |
+-----------------------------------------------------------------------+
| COMMUNITY FIELD REPORTS (Unverified Official Status · Never Alters L4)|
| [+ Write Field Report (L1+)]                                          |
| Sort: (Most Recent) | Most Useful | Most Relevant                     |
| Filter: [All] [Trail Condition] [Water/Weather] [Transport] [General] |
| +-------------------------------------------------------------------+ |
| | @tasnim_h [L2 Contributor] · Community Report · [Trail Condition] | |
| | Observed: Nov 26, 2026  |  Posted: Nov 26, 2026  |  বাংলা (Orig)  | |
| | "বগালেক থেকে দার্জিলিং পাড়া পর্যন্ত পথ শুকনো, তবে ঝিরি পথে..."     | |
| | [EXIF-stripped photo thumbnail]                                   | |
| | ----------------------------------------------------------------- | |
| | Public Feedback (does not verify access):                         | |
| | [▲ Helpful / Confirm (18)]   [⚑ Outdated (1)]        [Flag (L1+)] | |
| +-------------------------------------------------------------------+ |
| [Load More (20 per page)]                                             |
+-----------------------------------------------------------------------+
```

### 3.2 Detailed Section-by-Section Rules

1. **Top Utility & Offline Pack Control (`FR-OFF-02`, `FR-OFF-03`, `G-08`):**
   - `"Save for Offline"` button states:
     - `Unsaved`: `"Save Offline (~1.8 MB)"`
     - `Downloading`: Progress bar + `"Caching routes, notice & tiles..."`
     - `Saved`: `"Saved Offline ✓"` with `last_synced_at` + dropdown/modal option `"Refresh Pack"` or `"Remove Offline Data"`.
   - When `navigator.onLine === false`: Top persistent amber bar shows `last_synced_at` and `"Cached Offline Notice — Verify Locally Before Travel"`.

2. **Hero & Canonical Identity (`FR-GEO-01`, `FR-GEO-03`, `FR-GEO-05`, `FR-01.05`):**
   - Displays `name_bn` + `name_en`, elevation, Upazila/Union breadcrumb, and `"Suggest Geo Edit"` (`L1+` gated — opens modal writing to `geo_suggestions`, never mutates canonical record `G-07`).
   - **Moderated Media Gallery (`FR-01.05`, `G-09`):** Queries ONLY images attached to `published` posts (`withheld_review` and `hidden` post images are strictly excluded). Displays subtle caption `"EXIF location data stripped"`. Empty state: collapses cleanly to a compact icon header without broken placeholder boxes.

3. **Official Access Notice Banner (`FR-ACC-01`–`10`, `G-01`):**
   - **Position:** Strictly above Overview/Routes/Community Reports (above the fold on `360px` mobile and `1280px` desktop).
   - **Visual Distinction:** High-contrast 2px border + tinted background from `2.2` + shield seal icon + bold header `"Official Access Notice · L4 Authorised Verifier"`.
   - **Required Elements (`FR-ACC-03`):**
     - Status badge (`open`, `permit_required`, `restricted`, `seasonal_closure`, `closed`, `unverified`)
     - Bilingual summary (`summary_bn` or `summary_en` matching UI locale)
     - Non-tactical administrative permit/clearance notes (`FR-ACC-09`)
     - Metadata row: `Verified: <verified_at>` · `Effective: <effective_from> – <effective_until>` · `Source: <source_reference>` · `Verifier Tier: L4`
   - **Special Banner States:**
     - _Expired / Stale (`FR-ACC-07`):_ Top sub-strip `"⚠ Expired / Needs L4 Re-verification"` in amber/red, keeping last verified notice visible for transparency.
     - _Unverified (`status = unverified`):_ Slate banner `"Official Status Unverified — Verify with local Upazila administration before travel."`
     - _Offline (`FR-ACC-10`):_ Displays BOTH `verified_at` AND `last_synced_at` + `"Cached Offline Notice — Verify Locally Before Travel"`.
   - **Actions:** `"Notice History"` drawer (`FR-ACC-08` append-only log) and `"Report Access Change"` (`L1+` gated → queues alert to `L4` without altering banner `FR-ACC-06`).

4. **Dual-Source Para Stays & Availability (`FR-AVL-01`–`09`, `G-05`, `G-10`):**
   - Each linked para homestay card shows bilingual name, capacity, basic facilities (drinking water, meals, electricity/solar, washroom), and non-booking guidance note. **Zero booking, checkout, price-cart, or payment UI (`G-10`).**
   - **Side-by-Side (Desktop `>= 768px`) / Stacked (Mobile) Dual Panels (`FR-AVL-03`):**
     - **Left/Top Panel (`Provider Update`):** Green left accent border, `L3 Verified Provider` badge, status enum (`available` / `limited` / `full` / `closed` / `unknown`), `observed_at`, Freshness badge (`Fresh` / `Aging` / `Stale — Needs Update`, **never "live"**), host note.
     - **Right/Bottom Panel (`Visitor Report`):** Sky-blue left accent border, `L1+ Community Visitor` badge, status enum, `observed_at`, Freshness badge, visitor note.
   - **Discrepancy Banner (`FR-AVL-08`):** Rendered automatically when Provider and recent Visitor status differ, explaining both remain visible and highlighting `observed_at` dates.
   - **Append-Only History Drawer:** Chronological read-only feed of all `availability_logs` for that para (`provider` and `visitor` interleaved with source tags).
   - **Empty States:** If a para has no provider report yet: `"No L3 provider update recorded yet"` (and similarly for visitor). If destination has no linked paras: `"No para accommodation listings for this destination"`.

5. **Routes Section (`FR-ROUTE-01`–`10`, `G-03`):**
   - Inline warning strip above list: `"A mapped route is not permission to enter."`
   - Route cards show bilingual title, `Canonical` vs `Community Contributed (L2)` badge, difficulty, distance, elevation gain, duration, and tap-through to `/routes/[id]`.

6. **Community Field Reports & Public Voting (`FR-POST-01`–`12`, `FR-VOT-01`–`09`, `G-01`, `G-02`, `G-04`, `G-06`):**
   - **Section Header:** `"Community Field Reports"` + subtitle `"Unverified ground observations — does not change Official Access Status."`
   - **Sorting Controls:** `Most Recent` (default by `observed_at` desc, then `published_at`), `Most Useful` (highest net `helpful` votes), `Most Relevant` (weighted recency + net helpfulness).
   - **Category Filters:** `All`, `Trail Condition`, `Water & Weather`, `Transport`, `General Note`. (_Zero security/checkpoint tracking filters `FR-POST-10`._)
   - **Post Card Anatomy (`FR-01.04`, `FR-POST-05`, `FR-LANG-04`, `POL-TRUST-001`):**
     - Row 1: Author display name + **Verification Tier Badge (`L1`–`L4`)** + **`Community Report`** source pill + Verification label (`recent_visitor_report`, `community_corroborated`, `unverified`, `outdated`, or `disputed`) + Category chip.
     - Row 2: **`Observed: <observed_at>`** (primary emphasis) · `Posted: <published_at>` · Freshness pill + Original Language badge (`বাংলা (Original)` / `English (Original)` when post language ≠ active locale).
     - Row 3: Body text + EXIF-stripped image thumbnails (lightbox on tap).
     - Row 4 — **Public Voting Bar (Visually Separated from Verification Badges):**
       - Subtle divider + caption `"Community feedback (does not verify official access)"`.
       - `Helpful / Confirm (<count>)` button & `Outdated (<count>)` button (`min-h-[44px]`), accessible to `L0` without login via `anonymous_voting_id` (`FR-VOT-01`, `FR-VOT-02`).
       - Optional info popover showing `Verified users: X · Anonymous visitors: Y` (`FR-VOT-04`).
       - `"Flag"` button (`L1+` gated) aligned right.
   - **Special Post States:**
     - _Disputed / Flagged (`FR-POST-06`, `FR-VOT-09`):_ Amber warning header `"Disputed — Conflicting Reports: <reason>"`; voting buttons disabled/frozen (`disabled` + `"Voting paused"`) when escalated/disputed.
     - _Restricted / Redacted (`FR-POST-09`):_ Shows moderator-approved `redacted_summary` + `"Moderator-Sanitized Summary"` badge; voting frozen.
     - _Hidden / `under_review` (`withheld_review`) / `removed`:_ **Never rendered** in public feed or gallery.
     - _Offline Voting:_ Tapping vote while offline saves to `sync_queue` and shows `"Queued"` state on the button.
     - _Rate Limit (`HTTP 429`):_ Inline non-blocking toast `"Too many votes — please wait <N> seconds"`.
   - **Pagination (`NFR-01`):** 20 posts per page (`"Load next 20 reports"`).

---

## 4. Contributor Composer, Access Alert, Geo Suggestion & Offline Draft Queue

### 4.1 Field Report Composer (`/destinations/[slug]/report` or Full-Screen Mobile Sheet)

**Linked FRs:** `FR-POST-01`–`12`, `FR-OFF-06`–`08`, `G-04`, `G-09`.

- **Mandatory Policy Warning Box (`FR-POST-10` — non-collapsible at top):**
  - `en`: `"Safety Policy: Do NOT post military/security troop movements, patrol timings, or checkpoint staffing/layouts. Reports matching security details are automatically withheld from public view."`
  - `bn`: `"নিরাপত্তা নীতি: নিরাপত্তা বাহিনীর চলাচল, টহলের সময় বা চেকপোস্টের জনবল/অবস্থান সম্পর্কিত তথ্য পোস্ট করবেন না। এমন তথ্য স্বয়ংক্রিয়ভাবে গোপন রাখা হবে।"`
- **Fields:**
  1. `Destination` (canonical pre-selected, searchable override) + optional `Route` / `Para` link
  2. `Category`: `Trail Condition`, `Water & Weather`, `Transport`, `General Note`, `Sensitive Safety / Access Concern`
  3. `Observation Date (observed_at)`: Native date picker (`max = today`, mandatory `FR-POST-02`), helper `"When did you observe this on the trail?"`
  4. `Language`: `বাংলা (bn)` | `English (en)`
  5. `Report Text`: `min-h-[140px]`, character counter, Bangla/English comfortable line-height (`1.7`)
  6. `Photos (optional)`: Up to 3 images, client size/MIME validation + badge `"GPS & device EXIF tags are automatically stripped before storage"` (`FR-POST-04`)
  7. `Sensitive Content Checkbox`: `"This report mentions sensitive security/safety details — hold privately for moderator review"` (`FR-POST-07`)
- **Post-Submit Feedback States:**
  - _Ordinary Published (`FR-POST-03`):_ Toast `"Field report published immediately"` → redirect to `/destinations/[slug]` highlighting new post.
  - _Withheld (`status = withheld_review`, `FR-POST-07`, `FR-POST-08`):_ Dedicated purple confirmation screen: `"Report Held for Safety Review (Section 7.4). To protect local communities and trekkers, reports containing sensitive/tactical details are never published publicly. Moderators may publish a sanitized non-tactical summary if appropriate."`
  - _Offline (`FR-OFF-06`):_ `"Saved to Offline Draft Queue — will sync automatically when signal returns."`

### 4.2 Access-Change Alert Modal (`FR-ACC-06`)

- Launched from `"Report Access Change"` on Official Access Notice Banner.
- Clear notice: `"This alerts L4 Authorised Verifiers to review the official status. It will NOT immediately change the public Official Notice."`
- Fields: Observed administrative change (`Opened`, `Closed`, `Permit Rule Changed`, `Other`), `observed_at`, non-tactical administrative note (e.g., `"Upazila notice board updated on Nov 25"`), optional source photo (EXIF-stripped).

### 4.3 Geo-Edit Suggestion Modal (`FR-GEO-05`, `FR-GEO-06`)

- Launched from `"Suggest Geo Edit"` on Destination Detail Page.
- Fields: Edit Type (`Coordinate Pin Adjustment`, `Bangla/English Name or Alias`, `Description`, `Propose New Para/Landmark`), interactive mini-map pin-dropper (constrained to Bandarban bounds `FR-GEO-11`), proposed bilingual text, rationale.
- Confirmation: `"Submitted to Admin Geo Queue — canonical destination stays unchanged until reviewed."`

### 4.4 Offline Draft Queue & Storage Manager (`/offline` & Slide-Over Drawer)

**Linked FRs:** `FR-OFF-02`–`08`, `G-08`.

- **Section 1: Pending Sync Queue (`sync_queue`):**
  - Lists queued `Post Drafts`, `Availability Updates`, `Geo Suggestions`, and `Queued Votes`.
  - Per-item card: Type icon, Target Destination, created timestamp, `idempotency_key` short ref, Status badge:
    - `queued` (Blue: `"Waiting for signal"`)
    - `syncing` (Spinner: `"Syncing..."`)
    - `synced` (Green: `"Synced"` — auto-clears or dismissible)
    - `withheld_review` (Purple: `"Synced — Held for Safety Review"`)
    - `failed_auth` (Red: `"Session expired — Sign in to retry (draft safe)"` + `"Sign In & Retry"` button)
    - `failed_retryable` (Amber: `"Retry scheduled"` + `"Retry Now"` button)
  - Top `"Sync All Now"` button (`min-h-[44px]`).
- **Section 2: Saved Destination Packs (`FR-OFF-02`, `FR-OFF-03`, `FR-OFF-04`):**
  - Storage meter bar: `"Used: 14.2 MB / 50 MB tile & pack budget"`.
  - Per-destination row: Bilingual name, `last_synced_at`, pack contents summary (`Summary, Notice, 2 Routes, 3 Paras, 20 Posts, Cached Tiles`), `"Refresh"` button, `"Remove Offline Data"` button (with confirm dialog).

---

## 5. Local Provider Availability Dashboard (`/provider`)

**Linked FRs:** `FR-VER-06`, `FR-AVL-01`–`09`, `G-05`, `G-08`, `G-10`.

- **Access & Tier States:**
  - `L0`/`L1`/`L2` non-provider or unverified `provider`: Renders **L3 Provider Verification Card** showing current status (`Not Applied` / `Pending Admin Review` / `Rejected with reason`) and form to submit Para Affiliation evidence (`FR-VER-06`).
  - `L3 Verified Provider`: Displays assigned accommodations (`provider_accommodations`, `FR-AVL-07`). Empty state if none linked yet.
- **Dashboard Layout (Per Assigned Para/Homestay):**
  1. **Current Dual-Source Comparison Card:**
     - Left: `"Your Last Provider Update (L3)"` + status + `observed_at` + freshness badge.
     - Right: `"Latest Visitor Report (L1+)"` + status + `observed_at`.
     - If conflicting: Discrepancy notice `"Recent visitor observation differs from your last update — log a fresh update below if conditions changed."` (`FR-AVL-08`).
  2. **Log New Availability Update Form (Append-Only `FR-AVL-05`):**
     - Status radio tiles (`min-h-[44px]`): `Available`, `Limited`, `Full`, `Closed`, `Unknown`.
     - `observed_at` date/time picker (defaults to now, `max = now`).
     - Optional numeric `Available Beds/Spots` + `Food & Water Readiness Note` (`en` or `bn`).
     - Explicit helper: `"Updates are append-only to preserve an honest timeline."`
     - Submit button works online & queues offline (`idempotency_key`).
  3. **Append-Only Availability History Ledger:**
     - Read-only chronological list of all past `provider` and `visitor` entries (zero Edit/Delete icons `G-05`).

---

## 6. Admin Moderation, Geo Review & `L4` Notice Verifier Console

**Linked FRs:** `FR-VER-05`–`09`, `FR-POST-06`, `FR-POST-09`, `FR-GEO-07`–`08`, `FR-ROUTE-05`, `FR-ACC-01`–`09`, `FR-VOT-08`, `G-01`, `G-04`, `G-07`.

### 6.1 Admin Workspace (`/admin`) — Requires `role = admin`

Tabbed console optimized for tablet/desktop (`>= 768px`, usable at `360px` with responsive stacked cards):

1. **Moderation & Section `7.4` Sensitive Queue (`/admin/moderation`):**
   - **Sub-tab A — Sensitive `withheld_review` Queue:**
     - Left: Raw private report (`raw_body`, `observed_at`, author tier, matched trigger rules) — restricted strictly to authorized moderators/L4.
     - Right: Two actions:
       - `Publish Sanitized Summary`: Bilingual fields (`redacted_summary_en`, `redacted_summary_bn`) + confirmation `"Zero tactical/security details included"` → publishes summary ONLY while raw text stays permanently private (`FR-POST-09`).
       - `Reject Permanently`: Mandatory audit reason → keeps report permanently hidden.
   - **Sub-tab B — Flagged Posts & Vote Spike Alerts (`FR-POST-06`, `FR-VOT-08`):**
     - Shows flagged `published` post + flag count/reason + vote burst anomaly indicator (without raw IPs).
     - Actions: `Mark Disputed`, `Hide`, `Redact`, `Restore` + mandatory audit reason.
2. **Geo Suggestion Review Queue (`/admin/geo`):**
   - Side-by-side **Diff View**: Current Canonical (`name_bn`, `name_en`, `aliases`, pin on mini-map) vs Proposed Suggestion.
   - Actions: `Edit & Approve Merge` (atomically updates canonical fields, preserves `destination_id`, writes `geo_revision_history` `FR-GEO-08`) or `Reject` (with rationale).
3. **Route Proposal Queue (`/admin/routes`):**
   - Interactive MapLibre preview of sanitized `LineString` & waypoints + distance/elevation metrics + GPX sanitization check status → `Approve` or `Reject`.
4. **Verification & `L4` Appointment (`/admin/users`):**
   - Sub-tab `L2/L3 Applications`: Review contributor history / provider para affiliation → `Approve` / `Reject` (writes `verification_audit_logs` `FR-VER-09`).
   - Sub-tab `L4 Authorised Verifiers`: Strictly `admin`-only interface to grant or revoke `L4` tier with mandatory justification (`FR-VER-07`).

### 6.2 `L4` Authorised Notice Verifier Console (`/verifier/notices`) — Requires `verification_tier = L4`

- **Strict Separation (`G-01`, `FR-ACC-02`):** Non-L4 `admin` accounts CANNOT access publish controls here (403 guard + read-only indicator if viewing as non-L4 admin).
- **Layout:**
  - **Left Queue (`notice_verification_queue`):** Community access-change alerts (`FR-ACC-06`) + Expired/Stale notices (`FR-ACC-07`).
  - **Right Publisher Form (`FR-ACC-03`, `FR-ACC-09`):**
    - Target Destination selector
    - `Status` enum: `open`, `permit_required`, `restricted`, `seasonal_closure`, `closed`, `unverified`
    - `Summary (English)` & `Summary (Bangla)` (both mandatory)
    - `Administrative Clearance / Permit Notes (en & bn)` (non-tactical policy checklist blocking military/security operational wording `FR-ACC-09`)
    - `effective_from` (mandatory), `effective_until` (optional), `source_reference` (mandatory, e.g., `"Bandarban DC Circular #..."`)
    - `"Publish Official Notice (Supersedes Current)"` → creates immutable version linked via `supersedes_id` (`FR-ACC-08`), updates Explore/Map/Destination/Routes immediately.

---

## 7. Cross-Cutting Responsive, Low-Bandwidth & Bilingual Rules

### 7.1 Mobile-First Responsive Checklist (`NFR-08`)

- Zero horizontal overflow at `360px` width across all screens (`overflow-x-hidden` guard only after fixing flex/grid children with `min-w-0`).
- All interactive elements `>= 44x44px`; form inputs `>= 16px` font size to prevent iOS Safari auto-zoom.
- On `/destinations/[slug]`, Official Access Notice Banner is guaranteed above the fold on a `360×640` viewport.

### 7.2 Low-Bandwidth Patterns (`NFR-01`, 3G/4G Bandarban Conditions)

1. **SSR First Paint + Streaming Skeletons:** `/` and `/destinations/[slug]` deliver core text (destination header + Official Access Notice + Para statuses) in initial HTML payload (`LCP <= 2.5s` on Fast 3G).
2. **MapLibre Lazy & Lightweight Geometry:** `/destinations/[slug]` loads a lightweight static preview or defers full MapLibre GL JS bundle until user expands the map or navigates to `/map`.
3. **Image Discipline:** Thumbnails served at `<= 60KB` WebP/AVIF with `loading="lazy"` and explicit `width`/`height` (zero CLS); optional `"Text-Only / Data Saver"` toggle suppresses automatic photo thumbnails on mobile 2G/3G.
4. **Pagination Cap:** Community feed strictly paginated at `<= 20` items per request.
5. **Tile Budget Cap:** Offline destination packs enforce a configurable tile cache cap (`FR-OFF-04`) with a text+vector-only fallback option for ultra-low storage/bandwidth.

### 7.3 Bilingual Bangla (`bn`) & English (`en`) Layout Rules (`FR-LANG-01`–`08`)

1. **15–35% Text Expansion Buffer:** Bangla words and compound safety notices require more horizontal and vertical room. Never use fixed pixel widths on chips/buttons or `truncate` on safety banners (`Route is not permission`, `Official Access Notice`, `Cached Offline`).
2. **Script-Safe Typography:** `line-height: 1.65`–`1.75` and `py-1.5` minimum padding inside badges/pills prevent clipping of Bangla _matra_, _kar_, and _juktakkhor_.
3. **Dual-Script Canonical Headers:** Destinations, Upazilas, and Paras display both scripts in headers (`কেওক্রাডং · Keokradong`) so trekkers can match English maps with Bangla road signs.
4. **Honest Single-Language Community Text (`FR-LANG-04`):** Community posts and provider notes are never silently machine-translated; cross-locale viewing renders original script + explicit `বাংলা (Original)` or `English (Original)` badge.
5. **100% Parity of Critical Safety Copy (`FR-LANG-07`):** Every status enum, freshness label, `last_synced_at` label, and guardrail disclaimer has a verified `bn` and `en` translation key in `T-110`.
