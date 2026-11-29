# TrailLink Trust, Verification & Safety Policy (Release 1 MVP)

- **Document ID:** `POL-TRUST-001` (`T-105`)
- **Owner:** `A12` (Access Notices & Trust)
- **Status:** `Gate G1 Approved (2026-11-27)`
- **Last Updated:** `2026-11-27`
- **Scope:** Bandarban, Bangladesh (Release 1 MVP — web-first bilingual `bn` / `en` offline-capable PWA)
- **Linked Requirements:** `FR-ACC-01`–`FR-ACC-10`, `FR-POST-05`–`FR-POST-12`, `FR-VOT-05`, `FR-VOT-06`, `FR-VOT-09`, `FR-AVL-02`–`FR-AVL-09`, `FR-01.04`, `FR-01.08`, `FR-OFF-05`, `FR-LANG-02`, `FR-LANG-04`, `FR-LANG-07`, `NFR-03`, `NFR-06`
- **Linked Guardrails:** `G-01`, `G-02`, `G-03`, `G-04`, `G-05`, `G-06`, `G-08`, `G-09`

> [!IMPORTANT]
> **Gate G1 Approved & Non-Legal-Advice Notice:** Operational trust parameters in this policy (Section 3 freshness windows, `>= 2` independent `L1+` corroboration, `L1+` contributor access including route proposals, strict admin approval for `L3`/`L4`, `admin` + `L4` withheld-queue review, and 30-day auto-purge of permanently rejected tactical text) are **Gate G1 Approved (2026-11-27)** for Release 1 MVP. This policy defines TrailLink's product, operational trust, safety-withholding, and moderation rules and does **not** constitute legal advice or final statutory wording; legal disclaimers and counsel review items remain tracked in [Section 9](#9-gate-g1-approved-decisions--remaining-legalpolicy-items) prior to public launch.

---

## 1. Core Trust Invariants

Every UI screen, API contract, database Row-Level Security (RLS) rule, and offline snapshot in TrailLink Release 1 MVP **MUST** uphold these non-negotiable invariants:

1. **Official Beats Popular (`G-01`, `FR-ACC-02`, `FR-ACC-05`, `FR-VOT-06`):** Public votes (`L0` or authenticated), community posts (`L1+`), community access-change alerts, and provider availability statements (`L3`) **NEVER** set, promote, override, or auto-expire any official access notice (`access_notices`). Only `L4` authorised notice verifiers may publish, update, or supersede official access statuses.
2. **Every Claim Is Labelled (`G-02`, `FR-01.04`, `FR-POST-05`):** No unlabelled claim may render in UI or API DTOs. Every notice, community post, and availability record displays: (a) source type, (b) observation or verification timestamp (`observed_at` or `verified_at`), (c) author/verifier tier (`L1`–`L4`), and (d) verification label & freshness state.
3. **A Route Is Not Permission (`G-03`, `FR-05.06`, `FR-ROUTE-06`):** Mapped destinations, trail polylines, waypoints, and community reports never imply legal entry permission, administrative clearance, or physical safety.
4. **Never Label Anything "Live" (`G-08`, `FR-01.08`, `FR-AVL-06`, `FR-ACC-10`, `FR-OFF-05`):** TrailLink relies on periodic human observations and cached offline snapshots. No UI copy, badge, or API label may describe notices, availability, or community feeds as `"live"`.
5. **Instant Publishing with Section 7.4 Safety Exception (`G-04`, `FR-POST-03`, `FR-POST-07`):** Ordinary non-sensitive community posts publish immediately (`published`) with post-publication moderation. Any post containing or flagged for tactical/security operational details or restriction-circumvention instructions enters `under_review` (`withheld_review`) immediately and **never** publishes publicly.
6. **Honest Single-Language Fallback (`FR-LANG-04`):** Community-authored free text is displayed in its original language with an explicit language badge (`বাংলা (Original)` / `English (Original)`) rather than silent machine translation of safety claims.

---

## 2. Verification Labels, Bilingual Display & Visual Separation

### 2.1 Canonical Verification Label Set (7 Labels)

TrailLink uses the following **exact 7 verification labels** across notices, community posts, and availability claims. Machine identifiers (`enum` keys) are invariant across backend, OpenAPI, IndexedDB, and UI.

> **Note on Bangla (`bn`) Placeholders:** Bangla strings below are **semantic placeholders** for `A14` (`T-110`) localisation review and human sign-off at Gate G1; they preserve exact trust semantics without softening safety caveats.

| Verification Label (`enum`) | Applicable Entities                                                                   | Who / What Assigns & Eligibility Rules                                                                                                                                                                                                                                                                                                                                                                                 | English Display Label & Semantic Meaning (`en`)                                                                                                  | Bangla Display Placeholder & Semantics (`bn` — for A14/G1 review)                                                        |
| --------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `officially_verified`       | `access_notices` only                                                                 | Assigned **exclusively** to active `access_notices` authored by an `L4` authorised notice verifier with valid source reference, bilingual summaries, and `verified_at` within the official freshness window (`effective_until` not passed). Never assignable to community posts or provider updates.                                                                                                                   | **Officially Verified (L4)** — Confirmed by an L4 authorised notice verifier against an administrative/official reference at `verified_at`.      | **আনুষ্ঠানিকভাবে যাচাইকৃত (L4)** — নির্ধারিত প্রশাসনিক সূত্রের ভিত্তিতে L4 অনুমোদিত যাচাইকারী কর্তৃক `verified_at` সময়ে নিশ্চিতকৃত।   |
| `locally_confirmed`         | `availability_logs` (`provider`), optional non-tactical local host notes              | Assigned when an `L3` verified provider submits an availability update for their linked `provider_accommodations` asset (`FR-AVL-07`), or when a verified `L3` local partner confirms local facility status within freshness window. Does **not** set official route/area access.                                                                                                                                      | **Locally Confirmed (Provider / L3)** — Direct update from a verified local accommodation/service provider (`L3`) as of `observed_at`.           | **স্থানীয়ভাবে নিশ্চিত (প্রোভাইডার / L3)** — যাচাইকৃত স্থানীয় সেবাদাতা (`L3`) কর্তৃক `observed_at` সময়ে প্রদত্ত সরাসরি তথ্য।        |
| `recent_visitor_report`     | `community_posts`, `availability_logs` (`visitor`)                                    | Default label for a `published` community post or `visitor` availability log submitted by an `L1+` trekker whose `observed_at` is within the category's `fresh` (or `aging`) window and not flagged `disputed` or `outdated`.                                                                                                                                                                                          | **Recent Visitor Report** — First-hand observation reported by a trekker (`L1+`) on `observed_at`; not an official notice.                       | **সাম্প্রতিক ভ্রমণকারীর তথ্য** — `observed_at` তারিখে একজন ভ্রমণকারীর (`L1+`) প্রত্যক্ষ অভিজ্ঞতা; এটি আনুষ্ঠানিক বিজ্ঞপ্তি নয়।        |
| `community_corroborated`    | `community_posts`, `availability_logs` (`visitor`)                                    | **Gate G1 Approved:** Derived or moderator-confirmed label when **>= 2 independent `L1+` trekker accounts** report consistent observations for the same destination/subject within the active freshness window (`L0` anonymous `confirm` votes alone never upgrade a claim without `L1+` corroboration). **Never** upgrades a claim to `officially_verified` and **never** overrides an official notice (`FR-VOT-06`). | **Community Corroborated** — Consistent with multiple independent trekker observations within the freshness window; still unofficial.            | **কমিউনিটি দ্বারা সমর্থিত** — একাধিক স্বতন্ত্র ভ্রমণকারীর সাম্প্রতিক তথ্যের সাথে সামঞ্জস্যপূর্ণ; তবে আনুষ্ঠানিক অনুমোদন নয়।              |
| `unverified`                | `access_notices` (when status = `unverified`), `community_posts`, `availability_logs` | Default fallback when: (a) a canonical destination has an `access_notices` record in `unverified` status (or no recent L4 verification yet), or (b) a community/availability record lacks independent corroboration or verified L3/L4 provenance (e.g., older uncorroborated single-user note or baseline unconfirmed record).                                                                                         | **Unverified** — Information has not been independently verified or confirmed by an L4 verifier.                                                 | **অযাচাইকৃত** — এই তথ্যটি এখনো স্বতন্ত্রভাবে বা L4 যাচাইকারীর মাধ্যমে নিশ্চিত করা হয়নি।                                         |
| `outdated`                  | `access_notices`, `community_posts`, `availability_logs`                              | Automatically surfaced when `effective_until` has passed (`FR-ACC-07`) OR when `now() - observed_at` / `now() - verified_at` exceeds the category's approved stale threshold ([Section 3](#3-freshness-windows-gate-g1-approved-for-release-1-mvp)). Retains last verified/observed context with a warning rather than deleting or flipping status.                                                                    | **Outdated / Needs Re-verification** — Past its freshness window or expiry date; verify locally before relying on this.                          | **পুরানো / পুনরায় যাচাই প্রয়োজন** — তথ্যের সময়সীমা বা সতেজতা অতিক্রান্ত হয়েছে; ভ্রমণের আগে স্থানীয়ভাবে নিশ্চিত হন।                |
| `disputed`                  | `access_notices`, `community_posts`, `availability_logs`                              | Applied when: (a) a moderator/admin marks a post `disputed` (`FR-POST-06`), (b) an active `L1+` access-change alert challenges an aging official notice in `notice_verification_queue` (`FR-ACC-06`), or (c) dual-source `provider` vs `visitor` availability reports actively conflict within overlapping freshness windows (`FR-AVL-08`).                                                                            | **Disputed — Conflicting Reports** — Conflicting observations or an active verification challenge exists; compare timestamps and verify locally. | **বিতর্কিত — পরস্পরবিরোধী তথ্য** — এই বিষয়ে ভিন্ন ভিন্ন তথ্য বা যাচাইয়ের আবেদন রয়েছে; তারিখ তুলনা করুন এবং স্থানীয়ভাবে যাচাই করুন। |

### 2.2 Distinction Between Official Access Status (`FR-ACC-01`) and Verification Labels

Official access notices carry **two distinct attributes** that must never be conflated:

1. **`official_access_status` (`FR-ACC-01`):** Describes the **administrative access condition** of the destination/region:
   - `open` | `restricted` | `permit_required` | `closed` | `seasonal_closure` | `unverified`
2. **`verification_label` (Section 2.1):** Describes the **trust & freshness state** of that notice record:
   - An active L4 notice is `officially_verified` (pairing e.g. `permit_required` + `officially_verified`).
   - Once past `effective_until` or the freshness window, it retains its last `official_access_status` (e.g. `closed` or `permit_required`) while its `verification_label` / freshness state updates to `outdated` (`Needs L4 Re-verification`).
   - If an `L1+` access-change alert is pending review on an active notice, the notice keeps its `official_access_status` and surfaces a `disputed` / `"Under L4 Re-verification"` indicator (`FR-ACC-06`).
   - A destination without an L4-verified notice displays `official_access_status = unverified` with `verification_label = unverified`.

### 2.3 Visual Separation & Mandatory Labelling Rules (`G-02`, `FR-01.03`, `FR-01.04`, `FR-ACC-04`)

1. **Hierarchy & Placement:**
   - The **Official Access Notice Banner** MUST render **above the fold** at the top of every `/destinations/[slug]` page and appear distinctly in Explore cards, Map summary drawers, and Route detail headers (`FR-ACC-04`, `FR-ROUTE-07`).
   - **Community Posts** and **Dual-Source Availability Panels** MUST render in clearly separated sections **below** the Official Access Notice Banner.
2. **Visual Grammar Separation:**
   - **Official Notices (`L4`)** use a dedicated authoritative notice banner container (distinct border/badge treatment, shield/seal icon, source reference citation, `verified_at`, and `L4` badge).
   - **Provider Availability (`L3`)** and **Visitor Availability (`L1+`)** use separate side-by-side cards (`FR-AVL-03`) — never merged into a single status pill and never styled like an Official Notice Banner.
   - **Community Posts (`L1+`)** use community report cards with explicit `"Community Report / কমিউনিটি রিপোর্ট"` header, author `verification_tier` snapshot (`L1`–`L4`), `observed_at`, `created_at`, original language badge (`FR-LANG-04`), and non-official visual styling.
3. **Zero Unlabelled Claims:** Every rendered item across Explore, Destination Detail, Routes, Availability, and Offline Packs MUST show source type + timestamp (`verified_at` or `observed_at`) + verification tier + verification/freshness badge.

---

## 3. Freshness Windows (**Gate G1 Approved for Release 1 MVP**)

> [!NOTE]
> **Gate G1 Approved (Open Decision #5 — 2026-11-27):** The provisional freshness windows below (`48h` water/weather and availability fresh, `7d` trail condition and open-ended official notice fresh, `>14d` open-ended notice and trail condition stale) together with **`>= 2` independent `L1+` trekkers** for `community_corroborated` are **Approved for Release 1 MVP**.

### 3.1 Freshness Lifecycle States

Every timestamped record evaluates into three freshness states computed **strictly from `observed_at`** (posts & availability) or **`verified_at` / `effective_until`** (official notices), relative to current time (and when offline, relative to the device clock alongside `last_synced_at`):

| Freshness State      | Display Behavior                                                                                                              | Interaction with Verification Label                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fresh`              | Normal neutral/positive age indicator (e.g., `"Verified 2d ago"` / `"Observed 18h ago"`). Never `"live"`.                     | Preserves primary label (`officially_verified`, `locally_confirmed`, `recent_visitor_report`, `community_corroborated`).                                        |
| `aging`              | Amber `"Aging — Verify soon"` / `"পুরানো হচ্ছে — যাচাই করুন"` indicator showing age since `observed_at`/`verified_at`.           | Preserves primary label with aging warning; prompts `L1+` users to submit fresh observation or access alert if changed.                                         |
| `stale` (`outdated`) | Prominent `"Outdated / Needs update"` (`"Expired / Needs L4 Re-verification"` for notices) banner (`FR-ACC-07`, `FR-AVL-06`). | Surfaces `outdated` verification label while **retaining** the last verified/observed status for context. **Never** auto-flips `closed`/`restricted` to `open`. |

### 3.2 Approved Freshness Windows by Category (Release 1 MVP)

| Record / Notice Category                  | Source Table & Field                                                          | Anchor Timestamp                  | `fresh` Window                                         | `aging` Window                                                                  | `stale` / `outdated` Threshold         | Special Override / Expiry Rules                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Official Access Notice (Time-Bounded)** | `access_notices` (when `effective_until IS NOT NULL`)                         | `effective_until` & `verified_at` | `verified_at` ≤ 7d AND `now() < effective_until - 24h` | Within `24h` before `effective_until` (or >7d since `verified_at` if long-term) | `now() >= effective_until` (immediate) | Immediately displays `"Expired / Needs L4 Re-verification"` (`FR-ACC-07`); retains last `official_access_status`. |
| **Official Access Notice (Open-Ended)**   | `access_notices` (when `effective_until IS NULL`)                             | `verified_at`                     | `0 – 7 days`                                           | `> 7 – 14 days`                                                                 | `> 14 days`                            | Approved Release 1 MVP baseline (`7d` fresh, `>14d` stale); optional monsoon tightening deferred post-MVP.        |
| **Water & Weather Report**                | `community_posts` (`category = water_weather`)                                | `observed_at`                     | `0 – 48 hours`                                         | `> 48 – 96 hours` (2–4 days)                                                    | `> 96 hours` (> 4 days)                | Flash-flood, spring flow, and fog/rain conditions change rapidly in Bandarban hills (`48h` fresh approved).       |
| **Trail Condition Report**                | `community_posts` (`category = trail_condition`)                              | `observed_at`                     | `0 – 7 days`                                           | `> 7 – 14 days`                                                                 | `> 14 days`                            | Mud, landslide, bridge damage (`7d` fresh / `>14d` stale approved for Release 1 MVP).                             |
| **Transport Report**                      | `community_posts` (`category = transport`)                                    | `observed_at`                     | `0 – 7 days`                                           | `> 7 – 21 days`                                                                 | `> 21 days`                            | Chander Gari, boat/trawler schedules, fares, and road access.                                                     |
| **General Note**                          | `community_posts` (`category = general_note`)                                 | `observed_at`                     | `0 – 30 days`                                          | `> 30 – 90 days`                                                                | `> 90 days`                            | General trail advice, packing, local etiquette.                                                                   |
| **Sanitized Safety Summary**              | `community_posts` (`category = sensitive_safety`, sanitized via `FR-POST-09`) | `observed_at` / `moderated_at`    | `0 – 48 hours`                                         | `> 48 hours – 7 days`                                                           | `> 7 days`                             | Superseded immediately if an `L4` official notice updates the destination.                                        |
| **Provider Availability**                 | `availability_logs` (`source_type = provider`, `L3`)                          | `observed_at`                     | `0 – 48 hours`                                         | `> 48 – 96 hours` (2–4 days)                                                    | `> 96 hours` (> 4 days)                | Displays `"Stale / Needs update"` (`FR-AVL-06`); never labelled `"live"` (`48h` fresh approved).                  |
| **Visitor Availability**                  | `availability_logs` (`source_type = visitor`, `L1+`)                          | `observed_at`                     | `0 – 48 hours`                                         | `> 48 – 96 hours` (2–4 days)                                                    | `> 96 hours` (> 4 days)                | Compared side-by-side against Provider Availability (`FR-AVL-03`, `FR-AVL-08`; `48h` fresh approved).             |

---

## 4. Moderation States & Independence from Verification Status

### 4.1 Canonical Moderation States (7 States)

TrailLink defines **7 canonical moderation states** governing visibility, public interaction, and voting eligibility:

| Moderation State (`enum`) | Public Visibility (`L0`–`L3`)                                                                                                                                                                                                                        | Voting Eligibility (`FR-VOT-09`)                                                                                                                                                         | Entry Triggers                                                                                                                                                | Allowed Exit Transitions                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `published`               | **Visible** in feeds, search, gallery, and direct GET                                                                                                                                                                                                | **Enabled** (`L0` anonymous & authenticated voting allowed)                                                                                                                              | Instant publish for ordinary non-sensitive posts (`FR-POST-03`); `L4` notice publication; `L1+`/`L3` availability insert; moderator restore (`restored`).     | `flagged`, `under_review`, `restricted`, `hidden`, `removed`, `archived`                                                                         |
| `under_review`            | **Strictly Hidden** from `L0`–`L3` across feeds, search, gallery, and direct endpoints (`404`/`403` + RLS isolation). Visible only to authorised moderators: **both `admin` and `L4` authorised notice verifiers** may review the withheld queue.    | **Disabled / Frozen** (`HTTP 403/409` on vote attempt; controls removed)                                                                                                                 | **Safety Exception `7.4` (`withheld_review`):** auto-classifier trigger, user sensitive checkbox, or `L1+` tactical/safety flag (`FR-POST-07`, `FR-POST-08`). | `published` (if false positive & non-sensitive), `restricted` (if sanitized non-tactical summary approved per `FR-POST-09`), `hidden`, `removed` |
| `flagged`                 | **Visible** with optional caution/disputed indicator (unless flagged for tactical/security risk, which **must** enter `under_review` immediately)                                                                                                    | **Disabled / Frozen** (`FR-VOT-09` — voting is frozen whenever `moderation_status !== 'published'`, including `flagged` while under moderation review; `HTTP 403/409`, controls removed) | `L1+` post-publication flag for inaccuracy, spam, abuse, or outdated claim (`FR-POST-06`); automated vote-burst anomaly alert (`FR-VOT-08`).                  | `published` (dismissed/cleared), `under_review`, `restricted`, `hidden`, `removed`                                                               |
| `restricted`              | **Limited / Redacted Display:** Public sees only moderator-approved `redacted_summary` (with `"Moderator-Sanitized Summary"` badge) or text without removed media; raw sensitive text/attachments remain permanently private via RLS (`FR-POST-09`). | **Disabled / Frozen** (`FR-VOT-09` — prevents brigading on redacted safety notes)                                                                                                        | Moderator/L4 redacts sensitive post into safe non-tactical guidance (`FR-POST-09`) or strips policy-violating media while keeping non-sensitive text.         | `hidden`, `removed`, `archived`                                                                                                                  |
| `hidden`                  | **Hidden** from public feeds, search, gallery, and `L0`–`L3` direct reads (`FR-01.05`, `FR-POST-06`). Retained in DB for audit/appeal.                                                                                                               | **Disabled / Frozen** (`HTTP 403/409`)                                                                                                                                                   | Moderator hides post for policy violation, severe inaccuracy, spam, or abuse (`FR-POST-06`).                                                                  | `published` (`restored` after appeal/review), `removed`, `archived`                                                                              |
| `removed`                 | **Permanently Unavailable** to all public/non-admin users; raw tactical text remains RLS-isolated and is auto-purged after `30 days` for permanently rejected Section 7.4 `withheld_review` items (keeping only the sanitized audit log record).     | **Disabled / Frozen** (`HTTP 403/409`)                                                                                                                                                   | Author retraction (`deleted_by_author`, `FR-POST-12`) or permanent moderator rejection of `under_review`/`hidden` item (`FR-POST-09`).                        | Terminal state (tactical text purged at 30 days; sanitized audit log retained)                                                                   |
| `archived`                | **Historical / Audit View Only** (for superseded `access_notices` linked via `supersedes_id` / `superseded_by` per `FR-ACC-08`, or retired seasonal records). Never shown as the active current banner.                                              | **Disabled / Frozen** (`HTTP 403/409`)                                                                                                                                                   | New `L4` official notice supersedes prior version (`FR-ACC-08`), or historical seasonal record retired.                                                       | Terminal historical state                                                                                                                        |

### 4.2 Mapping PRD Workflow Terms to Canonical Moderation States

To keep `A2` (OpenAPI), `A3` (DB Schema), `A9` (Posts), and `A10` (Voting) aligned with `docs/prd/fr-register.md`:

- `withheld_review` (`FR-POST-07`, `FR-POST-08`, `FR-VOT-09`) maps to moderation state `under_review` with `withhold_reason = safety_7_4` (enforcing strict `L0`–`L3` RLS isolation).
- `redacted` (`FR-POST-06`, `FR-POST-09`) maps to moderation state `restricted` (storing sanitized `redacted_summary` separately from raw `body` which stays RLS-private).
- `restored` (`FR-POST-06`) is a moderation **transition** back to `published` recorded in the moderation audit log.
- `deleted_by_author` (`FR-POST-12`) maps to moderation state `removed` with `removal_reason = author_retracted` (preventing author self-unwithholding of `under_review` items).
- `disputed` (`FR-POST-06`) is represented by the **`disputed` verification label** (Section 2.1) and may co-exist with `published` or `flagged` moderation state.

### 4.3 Strict Independence of Moderation State, Verification Label & Account Tier

1. **Orthogonal Axes:**
   - **Moderation State** (`published`, `under_review`, `flagged`, `restricted`, `hidden`, `removed`, `archived`) controls **visibility, lifecycle, and voting eligibility**.
   - **Verification Label** (`officially_verified`, `locally_confirmed`, `recent_visitor_report`, `community_corroborated`, `unverified`, `outdated`, `disputed`) controls **source trust, corroboration, and freshness**.
   - **Account Verification Tier** (`L0`–`L4`) controls **who is permitted to perform actions**.
2. **Invariants Across Axes:**
   - Higher author tier (`L2`, `L3`, or even `L4`) does **not** exempt any post or availability record from `flagged`, `under_review`, `hidden`, or `removed`.
   - Clearing a `flagged` post back to `published` does **not** promote its verification label to `officially_verified` or `locally_confirmed`.
   - Archiving an `officially_verified` notice (`archived` when superseded) preserves its historical `officially_verified` audit metadata (`verified_at`, `verifier_id`, `source_ref`).
   - Author edits to a `published` post (`FR-POST-12`) record `edited_at` and re-run the Section 5 sensitivity check; an author **cannot** edit or retract an `under_review` (`withheld_review`) item back into `published`.
   - Every moderation state transition writes an immutable audit log entry (`actor_id`, `target_type`, `target_id`, `previous_state`, `new_state`, `reason`, `timestamp`).

---

## 5. Sensitive Operational Details Withholding Policy (Section 7.4 Safety Exception)

Per `FR-POST-07`, `FR-POST-08`, `FR-POST-09`, `FR-POST-10`, `FR-ACC-09`, and Guardrail `G-04`, TrailLink strictly prohibits crowdsourced tracking of security/military activity or restriction circumvention.

### 5.1 Prohibited Content Categories (Mandatory Withholding)

Any post, photo caption, route waypoint, availability note, or official notice draft containing the following **MUST NOT** publish publicly:

1. **Troop or Security-Force Movements:** Real-time or historical sightings of patrols, convoys, unit deployments, vehicle counts, troop numbers, staging areas, or direction of travel.
2. **Patrol Schedules & Operational Timings:** Patrol frequencies, shift-change times, sweep schedules, or predictable unguarded windows.
3. **Checkpoint Staffing, Layout & Tactical Details:** Personnel counts, weaponry/equipment descriptions, physical fortifications, sightlines, blind spots, or checkpoint internal procedures.
4. **Restriction-Circumvention Instructions:** Bypass footpaths around checkpoints or closed zones, instructions on avoiding administrative registration/permits, forged/borrowed permit advice, or bribery/evasion tactics.
5. **Active Tactical Security Incidents:** Unverified or tactical descriptions of security operations, cordons, or engagements (beyond high-level non-tactical administrative closure notices authored by `L4`).

### 5.2 Permitted Non-Tactical Administrative Guidance

Allowed in `L4` official notices (`FR-ACC-09`) and factual community logistics notes (`FR-POST-02`):

- Official access status (`open`, `restricted`, `permit_required`, `closed`, `seasonal_closure`, `unverified`).
- Publicly documented administrative permit offices, civilian registration desk locations/hours, required identity documents (e.g., NID/passport copies), and official fee guidance.
- Non-tactical physical hazards (landslide, flash flood, broken footbridge, trail erosion, wildlife).

### 5.3 Multi-Layered Detection Triggers (Bilingual `en` & `bn`)

Every post creation (`POST`), post edit (`FR-POST-12`), and offline sync replay (`FR-OFF-08`) passes synchronously through these triggers **before** entering `published`:

1. **UI Composer Guardrail (`FR-POST-10`):**
   - Post composer displays a mandatory bilingual warning prohibiting security/military movement reports and circumvention tips, and omits any `"checkpoint activity"` category.
2. **Explicit Sensitive Self-Flag (`FR-POST-08`):**
   - Composer includes a clear checkbox: _"Does this report mention security checkpoints, patrols, troop activity, or sensitive safety restrictions?"_ Checking it routes the submission directly to `under_review` (`withheld_review`).
3. **Automated Bilingual Pre-Publish Sensitivity Classifier (`FR-POST-08`):**
   - Runs synchronously on server ingestion across `title`/`body`/photo captions (in English, Bangla Unicode, and common Banglish transliterations).
   - **Trigger Taxonomy (exact regex/dictionary maintained privately by `A9`/`A17` to prevent evasion):**
     - _Tier A (Immediate Withhold Keywords & Phrases):_ Explicit terms for military/paramilitary/security forces paired with operational/movement/count/weaponry context (e.g., `troop movement`, `patrol schedule`, `convoy`, `checkpoint staffing`, `bypass checkpoint`, `avoid army camp`, `সেনা টহল`, `বিজিবি টহল`, `ক্যাম্পের সংখ্যা`, `চেকপোস্ট এড়িয়ে`, `বাইপাস রাস্তা`, etc.).
     - _Tier B (Contextual Pattern Rules):_ Proximity of time-of-day/frequency + security/checkpoint terms; numeric headcounts + uniformed personnel; circumvention verbs (`bypass`, `sneak`, `evade`, `bribe`, `লুকিয়ে`, `ফাঁকি`) + permit/checkpoint/restriction nouns.
   - Any Tier A or Tier B match sets `moderation_state = under_review` (`withheld_review`) **before** DB commit visibility.
4. **Post-Publication Fail-Closed Escalation (`FR-POST-06`):**
   - Any `L1+` flag selecting reason `"Tactical / Security Detail"` or `"Restriction Circumvention"` immediately transitions the post from `published` to `under_review` (`withheld_review`), removing it from public APIs/UI until reviewed.

### 5.4 Withholding, Redaction & Safe-Summary Workflow (`FR-POST-07`, `FR-POST-09`)

1. **Immediate Isolation:** When routed to `under_review` (`withheld_review`), PostgreSQL RLS and API serializers exclude the record from all `L0`–`L3` queries (feeds, search, media gallery, destination detail, offline packs) and return `404`/`403` on direct ID lookup. Voting is frozen (`FR-VOT-09`).
2. **Author Feedback (Non-Leaking):** The submitting author (and offline sync response per `FR-OFF-08`) receives a neutral status: `"Submitted for safety review — withheld from public view"` (`moderation_state: "under_review"`). Specific classifier rule matches are **not** exposed to the client to avoid keyword probing.
3. **Moderator & `L4` Review Outcomes (Dual Review Queue Access):**
   - **Eligible Reviewers:** **Both `admin` and `L4` authorised notice verifiers** may inspect and act on the private `under_review` (`withheld_review`) moderation queue (`FR-POST-07`, `FR-POST-09`).
   - **False Positive (Non-Sensitive):** Transition to `published` with audit log entry.
   - **Confirmed Sensitive — Publish Safe Summary (`FR-POST-09`):** Transition to `restricted`. Raw `body` and original attachments remain permanently private (`RLS` isolated to `admin`/`L4` audit only). Reviewer writes a new non-tactical `redacted_summary` in `en`/`bn` (e.g., _"Temporary administrative entry restriction reported; confirm permit rules at local office before travel"_), labelled `"Moderator-Sanitized Safety Note"`, and optionally escalates an access alert to `L4` (`notice_verification_queue`).
   - **Confirmed Sensitive / Violation — Reject Permanently (30-Day Tactical Text Purge):** Transition to `removed`. Raw tactical text (and quarantined attachments) stays strictly inaccessible (`L0`–`L3`) and is **auto-purged after 30 days**, keeping only the sanitized immutable audit log record (`actor_id`, `target_type`, `target_id`, `previous_state`, `new_state`, `reason`, `timestamp`).

---

## 6. Separation of Public Votes & Provider Statements from Official Access Status

1. **Zero Auto-Mutation Invariant (`FR-ACC-05`, `FR-VOT-06`, `G-01`):**
   - Neither `votes` (regardless of upvote/confirm count), nor `community_posts`, nor `availability_logs` (`provider` or `visitor`), nor `notice_verification_queue` alerts can ever mutate `access_notices.official_access_status` or `access_notices.verification_label = officially_verified`.
   - No database trigger, cron job, or API handler may auto-promote a community claim into an official access notice or auto-clear a `closed` / `restricted` / `permit_required` notice.
2. **`L4`-Only Official Write Authority (`FR-ACC-02`, `FR-VER-07`, `FR-VER-08`):**
   - Only accounts with `verification_tier = L4` may insert or supersede rows in `access_notices`. `L0`–`L3` and non-`L4` `admin` accounts are denied at both API (`HTTP 403`) and PostgreSQL RLS.
   - Every update appends a new immutable version linking `supersedes_id` (`FR-ACC-08`) and records `verified_at`, `verifier_id`, `source_reference`, and `change_reason`.
3. **Community Access-Change Alert Escalation (`FR-ACC-06`):**
   - `L1+` users can submit an `"Access Status Changed / Outdated"` alert with observation date and note. This creates a `pending` item in `notice_verification_queue` for `L4` review while leaving the active `access_notices` status intact (surfacing at most a `"Re-verification requested"` / `disputed` indicator if configured).
4. **Provider Statements Scoped to Accommodation (`FR-AVL-07`):**
   - `L3` verified providers may only submit `provider` availability updates for accommodations linked in `provider_accommodations`. Provider statements carry `locally_confirmed` trust for lodging capacity only — never trail/destination legal access status.
5. **Voting Integrity & Freeze (`FR-VOT-05`, `FR-VOT-09`, `G-06`):**
   - `L0` public voting uses opaque client-persisted `anonymous_voting_id` (zero raw IP storage on vote rows), enforces per-identity/session/target rate limits (`HTTP 429` + abuse telemetry per `FR-VOT-08`), and is strictly **disabled/frozen** on any item not in `published` state (`under_review`, `flagged`, `restricted`, `hidden`, `removed`, `archived`).
6. **Contributor Access (`L1+`) vs Admin-Approved Elevated Tiers (`L3`, `L4`):**
   - **Zero-Friction `L1+` Contributor Access (Including Route Proposals):** Per locked Gate G1 decision, authenticated `L1+` accounts hold contributor access for ordinary community posts, `visitor` availability logs, post flags, access-change alerts, `geo_suggestions`, and **`route_proposals`** (`FR-ROUTE-05` — replacing any prior `L2+` requirement). All `geo_suggestions` and `route_proposals` enter moderation review before canonical publication and never imply legal entry permission (`G-03`).
   - **Strictly Admin-Approved `L3` & `L4` Tiers (`FR-VER-06`, `FR-VER-07`):** Elevated trust roles **`L3` (verified accommodation/service provider)** and **`L4` (authorised official notice verifier)** remain **strictly admin-approved** with immutable `verification_audit_logs`. Single-admin `L4` bootstrap is permitted at launch (dual-admin separation recommended once `> 1` admin exists).

---

## 7. Dual-Source Availability Conflict Rules (`FR-AVL-02` – `FR-AVL-08`, `G-05`)

1. **Strict Source Separation:**
   - Accommodation availability (`available`, `limited`, `full`, `closed`, `unknown`) is logged in append-only `availability_logs` (`UPDATE` and `DELETE` blocked via DB/RLS) with `source_type` ∈ `{provider, visitor}`.
   - UI always renders **two separate labelled panels**: `"Provider Update"` (`L3`, `locally_confirmed`) and `"Visitor Report"` (`L1+`, `recent_visitor_report` or `community_corroborated`).
2. **Conflict Display & Resolution Rules (`FR-AVL-08`):**
   - **Never Blend or Average:** When latest `provider` status and latest `visitor` status disagree (e.g., Provider = `available` at `T1`, Visitor = `full` at `T2`), the system **MUST NOT** compute a synthetic merged status or hide either report.
   - **Side-by-Side Discrepancy Indicator:** Both panels render simultaneously with their independent `observed_at` timestamps, tier badges (`L3` vs `L1`/`L2`), and freshness states, accompanied by a neutral bilingual discrepancy notice (`disputed` indicator):
     - `en`: _"Provider and recent visitor reports differ. Compare observation dates and confirm directly before travel."_
     - `bn`: _"প্রোভাইডার ও সাম্প্রতিক ভ্রমণকারীর তথ্যে পার্থক্য রয়েছে। তারিখ যাচাই করুন এবং যাত্রার আগে সরাসরি নিশ্চিত হোন।"_ (placeholder for A14 review)
   - **Chronology Over Authority Bias:** Neither source auto-deletes the other. If one source is `stale` (`outdated`) and the other is `fresh`, both remain visible with clear freshness badges so trekkers understand which observation is more recent.
   - **Abuse/Inaccuracy Handling:** Genuine disputes stay visible side-by-side; only spam, abuse, or false impersonation is hidden via standard post-publication moderation (`hidden`/`removed`) with audit trail.

---

## 8. Offline Cached Notice & Snapshot Rules (`FR-ACC-10`, `FR-OFF-05`, `FR-AVL-09`, `G-08`)

When a user saves a destination pack for offline use (`FR-OFF-02`), or views cached notices/availability while `navigator.onLine === false` or from IndexedDB:

1. **Dual Mandatory Timestamps (`FR-ACC-10`):**
   - Every offline cached official notice **MUST** display **both**:
     - `verified_at` (when the `L4` verifier verified the notice), AND
     - `last_synced_at` (when the device last synced the snapshot from the server).
   - Cached dual-source availability and community posts **MUST** similarly display `observed_at` AND `last_synced_at`.
2. **Mandatory Offline Warning Banner (`FR-ACC-10`, `FR-OFF-05`):**
   - Offline-served views MUST display an unmistakable bilingual banner:
     - `en`: _"Cached Offline Notice — Not Live. Verify local rules & access status before travel."_
     - `bn`: _"অফলাইন সংরক্ষিত বিজ্ঞপ্তি — এটি লাইভ তথ্য নয়। ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন।"_ (placeholder for A14 review)
3. **Strict Ban on "Live" Wording (`FR-01.08`, `FR-OFF-05`):**
   - Never use the word `"live"` (or Bangla equivalent `"লাইভ"` implying real-time stream) on cached or online notice/availability badges.
4. **Offline Expiry & Staleness Evaluation:**
   - The offline client evaluates `effective_until` and Section 3 freshness windows against the device's current clock so an offline notice whose `effective_until` has passed still warns `"Expired / Needs L4 Re-verification"` alongside `"Cached Offline"`.
5. **Offline Sync Replay Safety (`FR-OFF-08`):**
   - Queued posts (`idempotency_key`) created offline are evaluated by the Section 5 sensitivity classifier upon reconnect; sensitive drafts enter `under_review` (`withheld_review`) on the server and display a non-leaking `"Held for safety review"` status in the Offline Queue drawer.

---

## 9. Gate G1 Approved Decisions & Remaining Legal/Policy Items

The operational policy parameters below were locked at **Gate G1 (`2026-11-27`)** for Release 1 MVP. Statutory legal wording and localisation sign-offs remain tracked prior to public launch:

1. **Open Decision #5 — Freshness Windows (Section 3) [GATE G1 APPROVED]:**
   - **Approved for Release 1 MVP:** `48h` fresh / `>96h` stale for `water_weather` and `provider`/`visitor` availability; `7d` fresh / `>14d` stale for `trail_condition` and open-ended `access_notices`; `7d`/`>21d` for `transport`; `30d`/`>90d` for `general_note`; immediate expiry at `effective_until`.
   - Seasonal monsoon tightening (e.g., June–September) remains optional post-MVP.
2. **Contributor Access (`L1+`) & Elevated Tier Governance (`L3`/`L4`) [GATE G1 APPROVED]:**
   - **Contributor Actions (`L1+`):** `L1+` contributor access covers community posts, `visitor` availability, flags, access alerts, `geo_suggestions`, and **`route_proposals`** (replacing prior `L2+` gating).
   - **Admin-Approved Elevated Tiers:** **`L3` (provider)** and **`L4` (official notice verifier)** remain **strictly admin-approved** (`FR-VER-06`, `FR-VER-07`). Single-admin `L4` bootstrap is approved for launch (dual-admin separation recommended once `> 1` admin exists).
3. **Section 7.4 `withheld_review` (`under_review`) Retention & Queue Access [GATE G1 APPROVED]:**
   - **30-Day Auto-Purge:** Permanently rejected (`removed`) Section 7.4 `withheld_review` (`under_review`) tactical text and quarantined attachments are **auto-purged after 30 days**, keeping only the sanitized audit log record.
   - **Dual Queue Review:** **Both `admin` and `L4`** authorised notice verifiers may review the `withheld_review` (`under_review`) moderation queue.
4. **Statutory Disclaimers & Liability Wording (Bangladesh / CHT Context) [LEGAL REVIEW TRACKED]:**
   - Have qualified legal counsel review and approve final English and Bangla wording prior to public launch for:
     - `"A route is not permission"` (`FR-05.06`, `FR-ROUTE-06`)
     - `"Official Notice ≠ guarantee of legal entry or physical safety"`
     - `"Cached Offline Notice — Verify Locally Before Travel"` (`FR-ACC-10`)
     - Platform Terms of Service / limitation of liability under applicable Bangladeshi law and Bandarban/Chittagong Hill Tracts administrative permit rules.
5. **Corroboration Threshold for `community_corroborated` [GATE G1 APPROVED]:**
   - **Approved for Release 1 MVP:** `community_corroborated` requires **`>= 2` independent `L1+` trekkers** reporting consistent observations within the active freshness window. `L0` anonymous `confirm` votes never upgrade trust labels without `L1+` corroboration.
6. **Provider vs Visitor Dispute Escalation & Takedown Policy [OPERATIONAL FOLLOW-UP]:**
   - Conflicting `provider` (`L3`) and `visitor` (`L1+`) reports render side-by-side (`FR-AVL-08`); formal notice-and-takedown / defamation appeal SLAs remain subject to operator SOP review.
7. **Privacy & Anti-Abuse Telemetry Retention (`FR-VOT-08`, `NFR-04`) [GATE G1 ALIGNED]:**
   - Ephemeral hashed `vote_anomaly_events` / rate-limit telemetry signals (with zero raw IP storage on vote rows) follow a **30-day TTL**.
8. **Bilingual Bangla (`bn`) Terminology Sign-Off [A14 / LAUNCH CHECK]:**
   - Native-speaker final polish on Bangla (`bn`) UI labels for all 7 verification labels, 6 official access statuses, and safety banners in `A14` (`T-110`).
