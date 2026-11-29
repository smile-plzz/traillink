# TrailLink Development Log

## 2026-11-27 09:17 (+06:00) — Project Initialization & Wave 0 Kickoff (A0)

- **Action:** Initialized project documentation (`README.md`, `context.md`, `dev-log.md`, `CHANGELOG.md`) and A0 orchestration artifacts (`/docs/plan/task-board.md`, `/docs/plan/branch-rules.md`, `/docs/handoffs/TEMPLATE.md`).
- **Dispatched:** `T-001` (A1: FR Register & User Stories) and `T-003` (A18: Repo & CI Skeleton) in parallel.
- **Status:** In progress (Wave 0).

## 2026-11-27 09:22 (+06:00) — Wave 0 Complete & Wave 1 Batch A Dispatched (A0)

- **Wave 0 Done:**
  - `T-001` (A1): Created `docs/prd/fr-register.md` (115 requirements across 12 groups), `docs/prd/user-stories.md`, `docs/prd/mvp-guardrails-checklist.md`.
  - `T-002` (A0): Created governance docs, task board, branch rules, handoff template.
  - `T-003` (A18): Scaffolded npm/TypeScript strict tooling, ESLint, Prettier, `.github/workflows/ci.yml`, `infra/README.md`, `docs/dev/getting-started.md`. All local checks passed.
- **Wave 1 Batch A Dispatched (parallel):** `T-101` (A2), `T-102` (A3), `T-104` (A5), `T-105` (A12), `T-106` (A6), `T-110` (A14).

## 2026-11-27 09:44 (+06:00) — Wave 1 Contracts & Cross-Reviews Complete, Ready for Gate G1 (A0)

- **Wave 1 Completed (`T-101`–`T-110`):**
  - `T-101` (A2): `docs/architecture/overview.md`, `ADR-001-stack.md`, `ADR-002-offline-sync.md`.
  - `T-102` (A3): `db/schema-logical.sql` (27 logical tables + 7 `security_invoker` views), `docs/architecture/erd.md`.
  - `T-103` (A2): `contracts/openapi.json` (62 paths, 106 schemas, 13 endpoint groups + `HTTP 428` challenge support), `contracts/fr-endpoint-map.md` (103/103 MVP FRs mapped).
  - `T-104` (A5): `apps/web/auth/permission-matrix.md`.
  - `T-105` (A12): `docs/policy/trust-policy.md` (`POL-TRUST-001`).
  - `T-106` (A6): `design/user-flows.md`, `design/screen-specs.md`, `design/design-tokens.md`.
  - `T-107` (A17): `docs/security/threat-model.md` (`SEC-TM-001`).
  - `T-108` (A13): `apps/web/offline/offline-sync-contract.md`.
  - `T-109` (A10): `apps/web/voting/voting-integrity-design.md`.
  - `T-110` (A14): `apps/web/i18n/localisation-spec.md`, `apps/web/i18n/glossary-core.json`.
- **Cross-Contract Reviews & Blocker Remediation:**
  - `A17` (`docs/security/wave1-review.md`) and `A12` (`docs/policy/wave1-trust-review.md`) completed reviews.
  - `A2` added `HTTP 428 CHALLENGE_REQUIRED` to `contracts/openapi.json` (`POST /votes`, `POST /sync`).
  - `A12` aligned `flagged` voting freeze in `docs/policy/trust-policy.md` §4.1.
  - `A3` resolved all schema blockers (`B-01`–`B-03`, `G-01`–`G-02`, `H-01`, `M-02`, `M-04`) in `db/schema-logical.sql`.
- **Status:** Paused at **Gate G1 (HUMAN)** for owner approval before Wave 2 begins.

## 2026-11-27 11:08 (+06:00) — Gate G1 Approved & Wave 2 Batch A Dispatched (A0)

- **Gate G1 Approved:** Incorporated `/grill-me` decisions (`L1+` instant onboarding including routes, `L3`/`L4` admin-gated, single-admin `L4` bootstrap, 30d tactical purge, PG atomic rate limits + Turnstile, self-hosted Bandarban PMTiles, 21 seeded destinations, 3-photo/20-sync caps, dual-mode local+Supabase runtime).
- **Wave 1 Contract Updates:** `A1`, `A2`, `A5`, `A12`, `A14` updated and verified `fr-register.md`, `permission-matrix.md`, `openapi.json`, `ADR-001/002`, `trust-policy.md`, and `glossary-core.json`.
- **Wave 2 Batch A Dispatched (parallel):** `T-201` (A18), `T-202` + `T-203` (A3), `T-206` (A6), `T-207` (A14), `T-208` (A8).

## 2026-11-29 10:04 (+06:00) — Waves 2–5 Build, Hardening & Full Verification Complete (A0)

- **Built & Integrated:**
  - `db/migrations/0001`–`0003` + `db/seed/0001_bandarban_seed.sql` + `db/seed/bandarban-seed.json` (28 tables, RLS on all tables, 7 `security_invoker` views, PG atomic rate limits, 30d purge, 7 Bandarban upazilas, 21 canonical destinations).
  - `apps/web`: Next.js 15 PWA (`AppShell`, `Explore`, flagship `DestinationDetail`, `MapCanvas` + PMTiles abstraction, `RouteDetail`, `Contribute`, `Offline` IndexedDB + `sw.js`, `Provider` L3 portal, `Admin` + L4 Notice Verifier console, `Auth` L0–L4, `Voting`, `Posts` + EXIF stripping + Section 7.4 classifier, `en`/`bn` i18n + transliteration, and all `/api/v1/*` routes).
  - `tests/`: Unit (`11`), API Guardrail & Must-Pass Integration (`7`), and Playwright Chrome E2E (`2` full user-journey specs).
- **Fixed during E2E:** Corrected `Asia/Dhaka` (`UTC+06:00`) local date handling in `PostComposerModal` & `DestinationDetailClient` so today's date never triggers false `422 FUTURE_OBSERVED_AT`.
- **Gate G2 Readiness:** Documented in `docs/plan/gate-g2-readiness.md`.
