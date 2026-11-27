# Gate G1 — Contracts Approval Packet

- **Prepared by:** `A0 (Orchestrator)`
- **Date:** `2026-11-27`
- **Status:** `Awaiting HUMAN Owner Sign-Off`
- **Blocking Next Phase:** Wave 2 (`T-201`–`T-209`: CI/CD, DB migrations, RLS, Auth, API skeleton, UI tokens, i18n, Map abstraction, Test harness)

---

## 1. Wave 0 & Wave 1 Deliverables Ready for Sign-Off

| Artifact | Task | Owner | Status |
| --- | --- | --- | --- |
| `docs/prd/fr-register.md`, `user-stories.md`, `mvp-guardrails-checklist.md` | `T-001` | A1 | Complete |
| `docs/plan/task-board.md`, `branch-rules.md`, `docs/handoffs/TEMPLATE.md` | `T-002` | A0 | Complete |
| `package.json`, `tsconfig.base.json`, `.github/workflows/ci.yml`, `infra/README.md` | `T-003` | A18 | Complete |
| `docs/architecture/overview.md`, `ADR-001-stack.md`, `ADR-002-offline-sync.md` | `T-101` | A2 | Complete |
| `db/schema-logical.sql`, `docs/architecture/erd.md` | `T-102` | A3 | Complete (post-review fixes applied) |
| `contracts/openapi.json`, `contracts/fr-endpoint-map.md` | `T-103` | A2 | Complete (`HTTP 428` aligned) |
| `apps/web/auth/permission-matrix.md` | `T-104` | A5 | Complete (A17 reviewed) |
| `docs/policy/trust-policy.md` | `T-105` | A12 | Complete (`flagged` voting aligned) |
| `design/user-flows.md`, `screen-specs.md`, `design-tokens.md` | `T-106` | A6 | Complete |
| `docs/security/threat-model.md`, `wave1-review.md` | `T-107` | A17 | Complete |
| `apps/web/offline/offline-sync-contract.md` | `T-108` | A13 | Complete |
| `apps/web/voting/voting-integrity-design.md` | `T-109` | A10 | Complete (A17 reviewed) |
| `apps/web/i18n/localisation-spec.md`, `glossary-core.json` | `T-110` | A14 | Complete |
| `docs/policy/wave1-trust-review.md` | Review | A12 | Complete |

---

## 2. Decisions & Confirmations Needed From the Human Owner at Gate G1

Per the Agent-Driven Development PRD, **A0** pauses at **Gate G1** to confirm the frozen contracts and key defaults before Wave 2 begins:

### Decision A — Contributor Posting Tier (`L1+` with 24h cap vs strict `L2`)
- **Context:** Original PRD v0.2 §4.2 / Agent-PRD §8 listed `L2` for creating posts, whereas Wave 1 contracts (`T-001`, `T-103`, `T-104`, `T-105`, `T-106`) converged on **`L1+` (email/phone verified, with 24-hour new-account quota caps)** for ordinary community posts, visitor availability reports, flags, access-change alerts, and geo suggestions — while keeping **GPX/GeoJSON route geometry proposals at `L2+`**.
- **Recommended Default:** Keep **`L1+` (with 24h rate caps)** for posts/suggestions/visitor-availability so trekkers verified by email/phone can report field conditions without an admin bottleneck, and keep **`L2+`** for route proposals.
- **Consequence:** Changing back to strict `L2` for all posts requires updating `T-103` (`x-min-tier`), `T-104`, `T-001`, and Wave 2 RLS (`T-203`), and adds admin approval delay before new trekkers can post.

### Decision B — Provisional Freshness Windows (Open Decision #5, `POL-TRUST-001` §3)
- **Recommended Defaults:**
  - `access_notices` (open-ended): fresh `0–7d`, aging `7–14d`, stale `>14d`
  - `water_weather` & `availability_logs` (`provider` / `visitor`): fresh `0–48h`, aging `48–96h`, stale `>96h`
  - `trail_condition`: fresh `0–7d`, aging `7–14d`, stale `>14d`
  - `transport`: fresh `0–7d`, aging `7–21d`, stale `>21d`
  - `general_note`: fresh `0–30d`, aging `30–90d`, stale `>90d`
- **Consequence:** Values govern UI aging/stale badges only; expired/stale access notices never auto-flip status.

### Decision C — Verification, Rate-Limiting & Challenge Providers (Open Decisions #1 & #2, `T-107`)
- **Recommended Defaults:**
  - **L1–L3 Identity (`#1`):** Email/phone OTP for `L1`; manual admin review for `L2`/`L3` with **zero government ID (NID/passport) collected or stored**.
  - **Anti-abuse & Challenge (`#2`):** `tl_anon_vid` HMAC-signed browser cookie (never IP-as-identity) + Upstash Redis / Vercel KV (or PostgreSQL atomic RPC fallback) for distributed rate limits + **Cloudflare Turnstile** for conditional `HTTP 428` challenges.
  - **Dual-admin `L4` appointment:** Recommended `actor_user_id <> target_user_id` once >1 admin exists, with single-operator bootstrap allowance during initial seed.
- **Consequence:** Wave 2 tasks `T-204` (Auth) and `T-205` (API rate limiter) depend on this confirmation.

### Decision D — Pre-Wave 2/3 Decisions You Can Confirm Now or Before Their Target Tasks
- **Open Decision #4 (before `T-402`):** OSM-derived map tile provider & explicit offline tile-caching licence approval (`MapTiler` / `Protomaps` self-hosted PMTiles / OSM tile policy).
- **Open Decisions #3, #6, #7, #8, #9, #10:** Defaults documented in Agent-PRD §12 (`admin`-curated Bandarban seed for Thanchi–Ruma–Tajingdong–Keokradong–Baklai–Boparding corridor, `geo_suggestions` non-public until approved, `L4` manual notice entry from cited public sources, opt-in provider consent, `<= 1.5 MB` / `5 MB` compressed media caps).
- **Non-blocking Wave 2 Alignment Cleanup (`A12` `M-01`/`L-01` & `A17` `T-104`/`T-102` naming):** Wave 2 (`T-203` RLS, `T-205` API) will standardize minor naming drift (`availability_updates` vs `availability_logs`, `/sync/packs/*` vs `/offline/packs/*`, `3` vs `4` photos, `20` vs `25` sync batch items, and `OR` middleware handling for `admin`/`L4` moderation routes).
