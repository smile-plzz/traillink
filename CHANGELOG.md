# Changelog

All notable changes to TrailLink will be documented in this file.

## [Unreleased]

### Added
- **Wave 0 (Setup):** Project governance (`README.md`, `context.md`, `dev-log.md`, `CHANGELOG.md`, `docs/plan/*`), 115-requirement FR register & user stories (`docs/prd/*`), and npm/TypeScript strict/ESLint/Prettier/GitHub Actions CI skeleton (`package.json`, `tsconfig.base.json`, `.github/workflows/ci.yml`, `infra/*`, `docs/dev/getting-started.md`).
- **Wave 1 (Contracts):** Architecture overview & ADRs (`docs/architecture/*`), PostgreSQL/PostGIS logical schema & ERD (`db/schema-logical.sql`, `docs/architecture/erd.md`), OpenAPI 3.1.0 specification & FR traceability map (`contracts/*`), `(Role x L0–L4)` permission matrix (`apps/web/auth/permission-matrix.md`), trust & safety policy (`docs/policy/trust-policy.md`), UX flows/screen specs/tokens (`design/*`), security threat model (`docs/security/threat-model.md`), offline/sync contract (`apps/web/offline/offline-sync-contract.md`), anonymous voting & abuse design (`apps/web/voting/voting-integrity-design.md`), and Bangla/English localisation & transliteration spec (`apps/web/i18n/*`).
- **Wave 1 Cross-Reviews:** Security/privacy review (`docs/security/wave1-review.md`) and trust/safety review (`docs/policy/wave1-trust-review.md`) completed with all Wave 1 schema and OpenAPI blockers resolved prior to Gate G1.
