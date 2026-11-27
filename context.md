# TrailLink Project Context

**Last Updated:** 2026-11-27

## Goals

Build the **TrailLink Release 1 MVP**: a web-first, bilingual (Bangla & English) offline-capable PWA for trekking intelligence in Bandarban, Bangladesh, executed via an 18-agent contract-first workflow (Waves 0–6).

## Locked MVP Decisions

- **Platform:** Web-first installable PWA (Next.js + TypeScript, Service Worker, IndexedDB)
- **Suggested Stack:** Next.js, Tailwind CSS, Supabase (Auth, Storage, PostgreSQL + PostGIS), MapLibre GL JS (OSM-derived tiles), Vercel
- **Account Structure:** Separate account types (`public`, `trekker`, `organiser`, `provider`, `admin`); role and verification level (`L0`–`L4`) are independent permissions
- **Verification:** Tiered `L0` (public) → `L1` (email/phone) → `L2` (verified contributor) → `L3` (verified provider/organiser) → `L4` (authorised notice verifier)
- **Public Voting:** Open to anonymous visitors (`anonymous_voting_id`, not IP-based); rate-limited; never alters official notice status
- **Availability:** Dual-source (`provider` and `visitor`), shown separately with append-only history
- **Publishing:** Instant publishing for ordinary posts with post-publication moderation; safety exception withholds sensitive tactical/security details
- **Geography:** Seeded by admins (canonical destination IDs), improved via separate community suggestions
- **Language:** Bangla (`bn`) and English (`en`) from day one, including transliteration search
- **Offline:** Core requirement — saved destinations, routes, map regions (licence-permitting), cached notices with sync timestamp, offline draft queue with idempotency keys

## Explicit MVP Exclusions (Do Not Build in Release 1)

- Expedition planning/group management (`v0.1 FR-09`, organiser role exists with trekker capabilities only)
- GPS route recording, live user tracking, turn-by-turn navigation
- Integrated bookings/payments, live chat, push notifications
- AI route recommendations, crowdsourced security/military activity tracking

## Constraints & Gates

- **Gate G1 (after Wave 1):** Human owner approves schema, OpenAPI contract, permission matrix, and trust policy before Wave 2 code begins.
- **Gate G2 (after Wave 5):** Human owner approves release readiness before Wave 6 closed Bandarban beta.
- **Strict Ownership:** Each agent writes only to its owned directories and records completion in `/docs/handoffs/<task-id>.md`.
