# Changelog

All notable changes to TrailLink will be documented in this file.

## [0.1.0-mvp] - 2026-11-29

### Added
- **Wave 0 & Wave 1 (Contracts & Governance):** Complete PRD v0.2 FR register (115 requirements), user stories, architecture & ADRs, PostgreSQL+PostGIS logical schema & ERD, OpenAPI 3.1.0 spec (62 paths, 106 schemas, 13 endpoint groups), `(Role x L0–L4)` permission matrix, `POL-TRUST-001` trust policy, UX specs & design tokens, threat model, offline/sync contract, anonymous voting integrity design, and `bn`/`en` localisation + transliteration spec.
- **Wave 2 (Foundations):** Next.js 15 + strict TypeScript + Tailwind PWA workspace, Supabase PostgreSQL+PostGIS migrations (`0001`–`0003`) with full RLS & `security_invoker` views, dual-mode persistence/auth layer, `/api/v1/*` handlers with `Idempotency-Key`, atomic rate limits, `sharp` EXIF GPS stripping, Section 7.4 bilingual sensitivity classifier, MapLibre+PMTiles abstraction, and Vitest + Playwright harness.
- **Wave 3 & Wave 4 (Features & Offline PWA):** Seeded 7 Bandarban upazilas & 21 canonical destinations, Explore & transliteration search, flagship Destination Detail Page (above-the-fold `L4` notice banner, dual-source `provider` vs `visitor` availability with discrepancy banner & append-only history, `L0` public voting, community reports), interactive Map & Route views, `L1+` Contribute hub, `L3` Provider portal, `Admin` & `L4` Governance console, Service Worker (`sw.js`), and IndexedDB (`traillink_offline_v1`) offline destination packs & sync queue.
- **Wave 5 (Verification & Readiness):** Unit tests, Must-Pass Scenario 1–6 integration tests, Playwright E2E suite, `db:verify` (12 checks), and Gate G2 release readiness report.

### Fixed
- Handled `Asia/Dhaka` local-to-UTC date conversion in `PostComposerModal` and `DestinationDetailClient` so selecting today's date in BST (`UTC+06:00`) submits `new Date().toISOString()` without triggering `FUTURE_OBSERVED_AT`.
