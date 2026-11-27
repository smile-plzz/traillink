# Getting Started — TrailLink Developer Guide

Welcome to the TrailLink repository. TrailLink is a web-first, bilingual (Bangla & English), offline-capable PWA for trekking intelligence in Bandarban, Bangladesh.

## Prerequisites

- **Node.js:** `>= 22.0.0` (LTS)
- **npm:** `>= 10.0.0`
- **Git:** `>= 2.40`
- **Supabase CLI / Docker:** Required from Wave 2 onward when running local PostgreSQL + PostGIS migrations in `/db`.

Verify your local toolchain:

```bash
node -v
npm -v
git --version
```

## Initial Setup

1. Install root tooling dependencies:

   ```bash
   npm ci
   ```

2. Create your local environment file from the template:

   ```bash
   cp .env.example .env.local
   ```

   Fill in local placeholder or local-emulator values in `.env.local`. **Never commit `.env.local` or real credentials.** See [infra/README.md](../../infra/README.md) for the full secrets policy.

3. Verify the repository baseline passes locally:

   ```bash
   npm run format:check
   npm run lint
   npm run typecheck
   npm test
   npm run contracts:validate
   ```

## Root Scripts Reference

| Script                       | Purpose                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run format:check`       | Check Prettier formatting across repo code and owned docs                                  |
| `npm run format`             | Auto-format files with Prettier                                                            |
| `npm run lint`               | Run ESLint (strict TypeScript + JS rules, Prettier-compatible)                             |
| `npm run typecheck`          | Validate `tsconfig.base.json` (`strict: true`) and run `tsc --noEmit` on workspace configs |
| `npm test`                   | Run test suites under `/tests/unit` (passes cleanly as a Wave 0/1 placeholder)             |
| `npm run contracts:validate` | Validate contract artifacts in `/contracts`                                                |

## Repository Conventions

### Directory Ownership

Each specialist agent owns specific directories as defined in [docs/plan/branch-rules.md](../plan/branch-rules.md). Do not edit files outside your owned directory without an approved ADR (for contracts) or review from the owning agent.

### TypeScript & Code Style

- **Strict TypeScript everywhere:** All new `tsconfig.json` files (such as `apps/web/tsconfig.json`) must extend `../../tsconfig.base.json` and preserve `"strict": true`.
- **Encoding & line endings:** UTF-8 (required for Bangla `bn` strings) and LF (`\n`) line endings enforced via `.editorconfig` and `.prettierrc`.

### Branching, Commits & Pull Requests

- **Branch naming:** `task/<TASK-ID>-<short-slug>` (e.g., `task/T-003-repo-scaffold`).
- **Commit messages:** Reference the Task ID and FR IDs (e.g., `chore(infra): scaffold repo tooling and CI (T-003)`).
- **CI checks:** Pull requests targeting `main` automatically run `.github/workflows/ci.yml` (`format:check`, `lint`, `typecheck`, `test`, and `contracts:validate`).
- **Contract Freeze (Gate G1):** After Wave 1, `/contracts` and `/db` freeze. Changes require an ADR in `/docs/architecture` approved by **A2**.
- **Task Handoffs:** Every completed task must record a handoff note at `/docs/handoffs/<TASK-ID>.md` following `/docs/handoffs/TEMPLATE.md`.

### Core Product Guardrails

Keep these non-negotiable rules in mind across every module:

- **Official beats popular:** Community votes and provider statements never alter official access notices (`L4` verifiers only).
- **No security operations data:** Never store or expose troop movements, patrol schedules, or tactical checkpoint details.
- **Offline-first & Bilingual:** Every UI flow and cache contract must support `bn` and `en`, and clearly stamp offline cached notices with `last_synced_at`.
