# TrailLink Infrastructure, Environments & Secrets Policy

Owner: **A18 (DevOps & Docs)**

This directory contains CI/CD helper scripts, environment definitions, and operational runbooks for TrailLink.

## Environments

| Environment | Purpose | Hosting / Data | Deployment Trigger | Approval Gate |
| --- | --- | --- | --- | --- |
| `local` | Developer workstation development and offline PWA testing | Local Next.js (`localhost:3000`), local Supabase / Docker PostgreSQL + PostGIS, placeholder `.env.local` | Manual (`npm run dev`) | None |
| `preview` | Ephemeral PR verification for UI, routing, i18n, and integration checks | Vercel Preview + non-production Supabase preview/branch project (synthetic seed data only) | Automatic on `pull_request` | CI checks passing |
| `staging` | Pre-release QA, security verification, load/offline sync testing (Wave 5) | Vercel Staging + dedicated staging Supabase project | Automatic on merge to `main` | CI + A16/A17 review |
| `production` | Live Bandarban Release 1 closed beta & public PWA | Vercel Production + production Supabase (PostgreSQL + PostGIS + Storage) | Manual promotion after Wave 5 | **Gate G2 (Human Owner Approval)** + T-507 Release Readiness Report |

### Production Promotion Rules (Gate G2)

- Production deployments **must never** run automatically on push.
- Promotion to `production` requires:
  1. All Wave 5 QA (`T-501`..`T-506`), security review, and CI checks green on `staging`.
  2. Completed Release Readiness Report (`T-507`).
  3. Explicit **Gate G2 human owner sign-off** recorded in `docs/plan/task-board.md` and `CHANGELOG.md`.

## Secrets & Credentials Policy

- **Zero secrets in Git:** Never commit `.env`, `.env.local`, service role keys, database passwords, HMAC salts/secrets, or signing certificates. Only `.env.example` (containing clearly marked placeholders) may be committed.
- **Server-only vs client-safe variables:**
  - Variables exposed to the browser must use the `NEXT_PUBLIC_` prefix and contain only public values (e.g., `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`).
  - Sensitive credentials (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `ANONYMOUS_VOTING_HMAC_SECRET`, `RATE_LIMIT_SALT`, `SENTRY_AUTH_TOKEN`) must **never** carry the `NEXT_PUBLIC_` prefix and must only be read in server-side modules.
- **Secret storage:** Store environment secrets exclusively in GitHub Actions Encrypted Secrets, Vercel Environment Variables (scoped separately to `Preview`, `Staging`, `Production`), and Supabase Project Secrets.
- **Key rotation:** Rotate `ANONYMOUS_VOTING_HMAC_SECRET` and service keys on a scheduled cadence or immediately upon suspected exposure.

## Tooling Scripts (`infra/scripts/`)

- `infra/scripts/typecheck.mjs` — Validates `tsconfig.base.json` (`strict: true`) and runs `tsc --noEmit` across workspace `tsconfig.json` files once present.
- `infra/scripts/run-tests.mjs` — Executes unit test suites under `tests/unit` (safe Wave 0/1 placeholder before test suites land).
- `infra/scripts/validate-contracts.mjs` — Validates `/contracts` artifact syntax/presence (placeholder until `T-103` creates the OpenAPI spec, to be extended with full OpenAPI schema linting post-G1).

## Monitoring & Observability (Wave 5 Target)

- Error tracking, synthetic uptime probes, and rate-limit telemetry will be wired in Wave 5.
- Telemetry and logs must **never** record sensitive tactical/security checkpoint details, raw IP addresses for anonymous voting, or unredacted PII.
