# TrailLink Master Task Board

**Status:** **Release 1 MVP Complete (Waves 0–5 Built & Verified) — Ready for Gate G2 & Field Beta (`T-601`)**

## Summary by Wave

| Wave | Scope | Status | Verification |
| --- | --- | --- | --- |
| Wave 0 | `T-001`–`T-003`: FR register, governance, repo/CI skeleton | **done** | `contracts:validate`, `lint`, `typecheck` |
| Wave 1 | `T-101`–`T-110` + A17/A12 reviews + Gate G1 `/grill-me` lock-in | **done** | Gate G1 approved (`2026-11-27`) |
| Wave 2 | `T-201`–`T-209`: Next.js PWA, SQL migrations + RLS, Auth/RBAC, `/api/v1/*`, UI tokens, i18n, Map, Test harness | **done** | `db:verify` (12/12), `typecheck`, `lint`, `build` |
| Wave 3 | `T-301`–`T-318`: Explore, Flagship Destination Detail, Map, Routes, Posts/7.4/Media, Voting, Dual-Source Availability, Provider & Admin/L4 Portals, 21-destination Bandarban Seed | **done** | `tests/integration/api-guardrails.test.ts` + E2E |
| Wave 4 | `T-401`–`T-407`: Service Worker (`sw.js`), IndexedDB `traillink_offline_v1`, offline packs + sync queue, `bn`/`en` parity | **done** | `tests/unit/core.test.ts` + E2E offline snapshot |
| Wave 5 | `T-501`–`T-507`: Unit, integration, Playwright E2E, production build, Gate G2 readiness report | **done** | `format:check`, `lint`, `typecheck`, `test`, `test:e2e`, `build` |
| Wave 6 | `T-601`–`T-603`: Closed Bandarban field beta (Human Owner) | **pending_human** | See `docs/plan/gate-g2-readiness.md` |
