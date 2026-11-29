# TrailLink Project Context

**Last Updated:** 2026-11-27 (Gate G1 Approved via `/grill-me`)

## Goals

Build the **TrailLink Release 1 MVP**: a web-first, bilingual (Bangla & English) offline-capable PWA for trekking intelligence in Bandarban, Bangladesh, executed via an 18-agent contract-first workflow (Waves 0–5 complete build).

## Locked MVP & Gate G1 Decisions

- **Platform:** Web-first installable PWA (Next.js App Router + TypeScript strict mode, Tailwind CSS, Service Worker, IndexedDB)
- **Data & Auth Layer:** Supabase (Auth, Storage, PostgreSQL + PostGIS) with repository abstraction so full local dev, `next build`, unit/integration, and Playwright E2E run cleanly with zero external cloud credentials required, while switching seamlessly to live Supabase when env vars are set
- **Maps & Offline Tiles:** MapLibre GL JS + self-hosted Bandarban PMTiles / Protomaps (OSM-derived vector tiles hosted by TrailLink, legally permitting offline region caching)
- **Account Structure & Zero-Friction Onboarding:** Separate account types (`public`, `trekker`, `organiser`, `provider`, `admin`); `organiser` scoped to `trekker` capabilities in MVP (`v0.1 FR-09` expeditions excluded). Instant sign-up (`L1` via email/password or OAuth — no OTP/admin gate) immediately unlocks community posts, visitor availability, flags, alerts, geo suggestions, AND route creation/proposals (`L2` is non-blocking/optional badge only). Admin approval stays strictly enforced for **`L3` Providers** (para stays) and **`L4` Authorised Notice Verifiers**
- **L4 Governance & Section 7.4 Retention:** Single-admin `L4` bootstrap allowed at launch (dual-admin `actor != target` recommended when >1 admin exists); both `admin` and `L4` review `withheld_review` (`under_review`) posts; permanently rejected tactical text auto-purged after 30 days (retaining sanitized audit log)
- **Public Voting & Anti-Abuse:** Open to anonymous `L0` visitors via HMAC-signed `tl_anon_vid` cookie + IndexedDB continuity handle (never IP-as-identity); **PostgreSQL atomic rate-limit buckets** (zero Redis infra) + **Cloudflare Turnstile** on `HTTP 428` velocity spikes + **30-day** `vote_anomaly_events` TTL; votes never alter official access notices
- **Freshness & Corroboration (`POL-TRUST-001`):** `access_notices` (open-ended) `0–7d` fresh / `7–14d` aging / `>14d` stale; `water_weather` & `availability_logs` `0–48h` / `48–96h` / `>96h`; `trail_condition` `0–7d` / `7–14d` / `>14d`; `transport` `0–7d` / `7–21d` / `>21d`; `general_note` `0–30d` / `30–90d` / `>90d`; `>= 2` independent signed-in trekkers for `community_corroborated`
- **Availability:** Dual-source (`provider` `L3` and `visitor` `L1+`), shown separately with append-only history
- **Publishing:** Instant publishing for ordinary posts with post-publication moderation; safety exception (`7.4`) withholds tactical/security details (`withheld_review` / `under_review`)
- **Geography:** All 7 Bandarban upazilas + ~21 canonical destinations (the 16 in `glossary-core.json` + `Sherkor Para`, `Sunsowang Para`, `Darjeeling Para`, `Ruma Bazar`, `Thanchi Bazar`); `geo_suggestions` kept private until admin approval
- **Language:** Bangla (`bn`) and English (`en`) from day one, including transliteration search
- **Media & Offline Budget:** Max `3` compressed images/post (`<= 1.5 MB` upload, `<= 60 KB` offline thumb, `sharp` EXIF-stripped), `20` items/sync batch, `/sync/packs/*` canonical path, `50 MB` Android offline storage budget

## Explicit MVP Exclusions (Do Not Build in Release 1)

- Expedition planning / group management (`v0.1 FR-09`; `organiser` role exists with `trekker` capabilities only)
- GPS route recording, live user location tracking, turn-by-turn navigation
- Integrated bookings/payments, live chat, push notifications
- AI route recommendations, crowdsourced security/military activity tracking
