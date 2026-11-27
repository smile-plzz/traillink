# Branch, Commit, and Directory Ownership Rules

## 1. Branch & PR Naming

- One branch per task: `task/<TASK-ID>-<short-slug>` (e.g. `task/T-305-post-pipeline`).
- Squash-merge after review by **A16 (QA)** plus required domain reviewers (**A12** for trust/notices/voting/publishing; **A17** for auth/uploads/RLS/location).
- Commit messages and PRs reference the Task ID and FR IDs (e.g. `feat(posts): instant publish pipeline (T-305, FR-POST-01..09)`).

## 2. Directory Ownership

Agents must only write to their owned directory; cross-area edits require an ADR (if affecting contracts) or PR review from the owning agent.

| Agent | Owns |
| --- | --- |
| A0 Orchestrator | `/docs/plan`, root project logs (`dev-log.md`, `CHANGELOG.md`, `context.md`, `README.md`), `/docs/handoffs/TEMPLATE.md` |
| A1 Product & Requirements | `/docs/prd` |
| A2 Architect | `/docs/architecture`, `/contracts` |
| A3 Data & Geo | `/db` |
| A4 Backend & API | `/apps/web/server` |
| A5 Identity & Roles | `/apps/web/auth` |
| A6 UX & Design | `/design` |
| A7 Public Explorer UI | `/apps/web/explore` |
| A8 Map & Routes | `/apps/web/map`, `/apps/web/routes` |
| A9 Community Content | `/apps/web/posts` |
| A10 Voting & Integrity | `/apps/web/voting` |
| A11 Provider & Availability | `/apps/web/providers` |
| A12 Access Notices & Trust | `/apps/web/notices`, `/docs/policy` |
| A13 Offline & PWA | `/apps/web/offline` |
| A14 Localisation | `/apps/web/i18n` |
| A15 Admin Portal | `/apps/web/admin` |
| A16 QA & Test | `/tests` |
| A17 Security & Privacy | `/docs/security` |
| A18 DevOps & Docs | `/infra`, `/.github`, `/docs/dev`, root repo tooling |

## 3. Contract Freeze Policy

- Contracts in `/contracts` and `/db` freeze at **Gate G1** (end of Wave 1).
- Post-G1 contract changes require an ADR in `/docs/architecture` approved by **A2**, after which **A0** notifies affected agents.
