# TrailLink Release 1 MVP — Gate G2 Release Readiness Report (`T-507`)

- **Prepared by:** `A0 (Orchestrator)`
- **Date:** `2026-11-29`
- **Target:** **Gate G2 (HUMAN)** — Release 1 MVP (Bandarban, Bangladesh)

## 1. Completed Waves Summary

- **Wave 0 (`T-001`–`T-003`):** Governance docs, 115-requirement FR register, user stories, guardrails checklist, strict TypeScript/ESLint/Prettier/CI skeleton.
- **Wave 1 (`T-101`–`T-110` + Reviews + Gate G1 `/grill-me` Lock-in):** Architecture & ADRs, PostgreSQL+PostGIS logical schema & ERD, OpenAPI 3.1.0 spec (62 paths, 106 schemas, 13 groups), permission matrix, `POL-TRUST-001` trust policy, UX flows/screen specs/tokens, threat model, offline/sync contract, anonymous voting design, and `bn`/`en` localisation + transliteration spec.
- **Wave 2 (`T-201`–`T-209`):** Next.js 15 App Router PWA workspace, Supabase SQL migrations (`0001_core_schema.sql`, `0002_rls_and_views.sql`, `0003_rate_limits_and_retention.sql`), `db/verify-schema.mjs`, Auth/RBAC, `/api/v1/*` handlers, design tokens & shared UI primitives, i18n dictionaries & transliteration engine, MapLibre + PMTiles abstraction, Vitest + Playwright harness.
- **Wave 3 & Wave 4 (`T-301`–`T-318`, `T-401`–`T-407`):** Bandarban 7-upazila + 21-destination seed corpus, Explore & Search, flagship Destination Detail Page, Map view, Route Detail & `L1+` Proposal flow, Post Composer + EXIF stripping + Section 7.4 classifier + Flagging, `L0` Public Voting, `L3` Provider Portal & Dual-Source Availability, Admin & `L4` Governance Console, Service Worker (`sw.js`) & IndexedDB (`traillink_offline_v1`) offline packs & sync queue.
- **Wave 5 (`T-501`–`T-507`):** Unit tests (11), API guardrail & Must-Pass Scenario integration tests (7), Playwright browser E2E tests (2 multi-step journeys), schema verification (12 checks), static format/lint/typecheck/contract validation, and optimized Next.js production build (~103–137 kB First Load JS).

## 2. Known Open Items Before Live Production Deployment (Gate G2 / Wave 6 Beta)

1. **Hosted Environment Provisioning:** Configure live Supabase project (apply `db/migrations/0001`–`0003` + `db/seed/0001_bandarban_seed.sql` + Supabase Auth/Storage adapters), Vercel environment secrets (`VOTING_TOKEN_SIGNING_SECRET`, `VOTING_HMAC_SECRET`, `ROTATING_SUBNET_SALT_1H`, `SESSION_SIGNING_SECRET`, `TURNSTILE_SECRET_KEY`), and host `/tiles/bandarban.pmtiles` on CDN/storage.
2. **Coordinate & Legal Sign-Off (`T-601` Beta Prerequisite):** Human owner review of the 21 seeded Bandarban destination coordinates and final legal wording for public travel/restriction disclaimers in `docs/policy/trust-policy.md` §9.
3. **Scheduled Retention Cron:** Enable daily execution of `purge_expired_vote_anomalies()` and `purge_expired_rejected_withheld_posts()` on production PostgreSQL.
